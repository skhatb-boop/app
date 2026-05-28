from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends
from fastapi.responses import StreamingResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import io
import logging
import uuid
import bcrypt
import httpx
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional
from datetime import datetime, timezone, timedelta

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI()
api_router = APIRouter(prefix="/api")


# ============ MODELS ============
class AdminLoginIn(BaseModel):
    email: str
    password: str


class UserCreateIn(BaseModel):
    email: str
    password: str
    name: Optional[str] = ""
    is_admin: Optional[bool] = False
    role: Optional[str] = None  # 'admin' | 'editor' | 'viewer'


def get_role(u):
    if not u: return "viewer"
    if u.get("role"): return u["role"]
    return "admin" if u.get("is_admin") else "viewer"


def require_editor(u):
    if get_role(u) == "viewer":
        raise HTTPException(403, "صلاحيات تحرير مطلوبة")


def require_admin(u):
    if get_role(u) != "admin":
        raise HTTPException(403, "صلاحيات مسؤول مطلوبة")


class ContributorCreate(BaseModel):
    name: str
    phone: Optional[str] = ""
    initial_amount: float
    notes: Optional[str] = ""
    join_date: Optional[str] = None  # ISO date string


class ContributorUpdate(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    notes: Optional[str] = None


class ContributionAdd(BaseModel):
    amount: float
    note: Optional[str] = ""
    date: Optional[str] = None


class ContributionEdit(BaseModel):
    amount: Optional[float] = None
    note: Optional[str] = None
    date: Optional[str] = None


class LoanCreate(BaseModel):
    borrower_name: str
    phone: Optional[str] = ""
    total_amount: Optional[float] = 0
    monthly_installment: Optional[float] = 0
    start_date: Optional[str] = None
    notes: Optional[str] = ""
    contributor_id: Optional[str] = None
    already_paid: Optional[float] = 0


class LoanUpdate(BaseModel):
    borrower_name: Optional[str] = None
    phone: Optional[str] = None
    total_amount: Optional[float] = None
    monthly_installment: Optional[float] = None
    start_date: Optional[str] = None
    notes: Optional[str] = None
    contributor_id: Optional[str] = None


class PaymentCreate(BaseModel):
    loan_id: str
    amount: float
    date: Optional[str] = None
    note: Optional[str] = ""


class PaymentEdit(BaseModel):
    amount: Optional[float] = None
    date: Optional[str] = None
    note: Optional[str] = None


# ============ HELPERS ============
def now_iso():
    return datetime.now(timezone.utc).isoformat()


async def audit(user, action, entity, entity_id, details=None):
    """Record an audit log entry."""
    try:
        await db.audit_logs.insert_one({
            "id": uuid.uuid4().hex,
            "user_email": (user or {}).get("email", "system"),
            "user_name": (user or {}).get("name", ""),
            "action": action,  # create|update|delete|payment_add|payment_edit|payment_delete|contribution_add|contribution_edit|contribution_delete
            "entity": entity,  # contributor|loan
            "entity_id": entity_id,
            "details": details or {},
            "timestamp": now_iso(),
        })
    except Exception:
        pass


def parse_iso(s):
    if not s:
        return None
    try:
        if isinstance(s, datetime):
            return s
        return datetime.fromisoformat(s.replace('Z', '+00:00'))
    except Exception:
        return None


async def get_current_user(request: Request):
    """Auth dependency: checks cookie session_token then Authorization header."""
    token = request.cookies.get("session_token")
    if not token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")

    session = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=401, detail="Invalid session")

    expires_at = session.get("expires_at")
    if isinstance(expires_at, str):
        expires_at = datetime.fromisoformat(expires_at)
    if expires_at and expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at and expires_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=401, detail="Session expired")

    user = await db.users.find_one({"user_id": session["user_id"]}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


async def ensure_admin_user():
    """Seed admin user from env."""
    admin_email = os.environ.get('ADMIN_EMAIL', 'admin@fund.com').lower()
    admin_password = os.environ.get('ADMIN_PASSWORD', 'Admin@123')
    existing = await db.users.find_one({"email": admin_email}, {"_id": 0})
    if not existing:
        pwd_hash = bcrypt.hashpw(admin_password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')
        await db.users.insert_one({
            "user_id": f"user_{uuid.uuid4().hex[:12]}",
            "email": admin_email,
            "name": "مدير الصندوق",
            "picture": "",
            "password_hash": pwd_hash,
            "is_admin": True,
            "created_at": now_iso(),
        })


@app.on_event("startup")
async def startup_event():
    await ensure_admin_user()


# ============ AUTH ============
@api_router.post("/auth/admin-login")
async def admin_login(payload: AdminLoginIn, response: Response):
    user = await db.users.find_one({"email": payload.email.lower()}, {"_id": 0})
    if not user or not user.get("password_hash"):
        raise HTTPException(status_code=401, detail="بيانات الدخول غير صحيحة")
    if not bcrypt.checkpw(payload.password.encode('utf-8'), user["password_hash"].encode('utf-8')):
        raise HTTPException(status_code=401, detail="بيانات الدخول غير صحيحة")

    session_token = f"sess_{uuid.uuid4().hex}"
    expires_at = datetime.now(timezone.utc) + timedelta(days=7)
    await db.user_sessions.insert_one({
        "user_id": user["user_id"],
        "session_token": session_token,
        "expires_at": expires_at.isoformat(),
        "created_at": now_iso(),
    })
    response.set_cookie(
        key="session_token", value=session_token,
        httponly=True, secure=True, samesite="none", path="/",
        max_age=7 * 24 * 60 * 60,
    )
    return {"user": {k: user[k] for k in ("user_id", "email", "name", "picture", "is_admin") if k in user}, "session_token": session_token}


@api_router.post("/auth/google-session")
async def google_session(request: Request, response: Response):
    body = await request.json()
    session_id = body.get("session_id")
    if not session_id:
        raise HTTPException(status_code=400, detail="session_id required")

    async with httpx.AsyncClient(timeout=15) as http:
        r = await http.get(
            "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
            headers={"X-Session-ID": session_id},
        )
        if r.status_code != 200:
            raise HTTPException(status_code=401, detail="فشل التحقق من جوجل")
        data = r.json()

    email = (data.get("email") or "").lower()
    name = data.get("name") or email
    picture = data.get("picture") or ""
    session_token = data.get("session_token")

    user = await db.users.find_one({"email": email}, {"_id": 0})
    if not user:
        # Only allow Google login for users pre-created by admin (except the bootstrap admin email)
        admin_email = os.environ.get('ADMIN_EMAIL', '').lower()
        if email != admin_email:
            raise HTTPException(status_code=403, detail="هذا الحساب غير مصرّح له. يرجى التواصل مع المسؤول لإضافتك أولاً.")
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        await db.users.insert_one({
            "user_id": user_id,
            "email": email,
            "name": name,
            "picture": picture,
            "is_admin": True,
            "role": "admin",
            "created_at": now_iso(),
        })
        user = await db.users.find_one({"email": email}, {"_id": 0})
    else:
        await db.users.update_one({"email": email}, {"$set": {"name": name, "picture": picture}})

    expires_at = datetime.now(timezone.utc) + timedelta(days=7)
    await db.user_sessions.insert_one({
        "user_id": user["user_id"],
        "session_token": session_token,
        "expires_at": expires_at.isoformat(),
        "created_at": now_iso(),
    })
    response.set_cookie(
        key="session_token", value=session_token,
        httponly=True, secure=True, samesite="none", path="/",
        max_age=7 * 24 * 60 * 60,
    )
    return {"user": {k: user[k] for k in ("user_id", "email", "name", "picture", "is_admin") if k in user}, "session_token": session_token}


@api_router.get("/auth/me")
async def get_me(user=Depends(get_current_user)):
    return {k: user[k] for k in ("user_id", "email", "name", "picture", "is_admin") if k in user}


@api_router.post("/auth/logout")
async def logout(request: Request, response: Response):
    token = request.cookies.get("session_token")
    if token:
        await db.user_sessions.delete_one({"session_token": token})
    response.delete_cookie("session_token", path="/")
    return {"ok": True}


# ============ CONTRIBUTORS ============
@api_router.post("/contributors")
async def create_contributor(payload: ContributorCreate, user=Depends(get_current_user)):
    require_editor(user)
    cid = f"ctr_{uuid.uuid4().hex[:12]}"
    join_date = payload.join_date or now_iso()
    doc = {
        "contributor_id": cid,
        "name": payload.name,
        "phone": payload.phone or "",
        "notes": payload.notes or "",
        "join_date": join_date,
        "contributions": [{
            "id": uuid.uuid4().hex[:10],
            "amount": float(payload.initial_amount),
            "date": join_date,
            "note": "مبلغ الانضمام الأولي",
        }],
        "created_at": now_iso(),
    }
    await db.contributors.insert_one(doc)
    doc.pop("_id", None)
    await audit(user, "create", "contributor", cid, {"name": payload.name, "initial_amount": payload.initial_amount})
    return doc


@api_router.get("/contributors")
async def list_contributors(user=Depends(get_current_user)):
    items = await db.contributors.find({}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    for it in items:
        it["total_contributed"] = sum(c.get("amount", 0) for c in it.get("contributions", []))
    return items


@api_router.get("/contributors/{cid}")
async def get_contributor(cid: str, user=Depends(get_current_user)):
    it = await db.contributors.find_one({"contributor_id": cid}, {"_id": 0})
    if not it:
        raise HTTPException(404, "غير موجود")
    it["total_contributed"] = sum(c.get("amount", 0) for c in it.get("contributions", []))
    return it


@api_router.patch("/contributors/{cid}")
async def update_contributor(cid: str, payload: ContributorUpdate, user=Depends(get_current_user)):
    require_editor(user)
    update = {k: v for k, v in payload.model_dump().items() if v is not None}
    if not update:
        raise HTTPException(400, "لا يوجد تغيير")
    res = await db.contributors.update_one({"contributor_id": cid}, {"$set": update})
    if res.matched_count == 0:
        raise HTTPException(404, "غير موجود")
    return {"ok": True}


@api_router.delete("/contributors/{cid}")
async def delete_contributor(cid: str, user=Depends(get_current_user)):
    require_editor(user)
    res = await db.contributors.delete_one({"contributor_id": cid})
    if res.deleted_count == 0:
        raise HTTPException(404, "غير موجود")
    return {"ok": True}


@api_router.post("/contributors/{cid}/contributions")
async def add_contribution(cid: str, payload: ContributionAdd, user=Depends(get_current_user)):
    require_editor(user)
    entry = {
        "id": uuid.uuid4().hex[:10],
        "amount": float(payload.amount),
        "date": payload.date or now_iso(),
        "note": payload.note or "",
    }
    res = await db.contributors.update_one(
        {"contributor_id": cid}, {"$push": {"contributions": entry}}
    )
    if res.matched_count == 0:
        raise HTTPException(404, "غير موجود")
    await audit(user, "contribution_add", "contributor", cid, {"entry_id": entry["id"], "amount": entry["amount"]})
    return entry


@api_router.patch("/contributors/{cid}/contributions/{entry_id}")
async def edit_contribution(cid: str, entry_id: str, payload: ContributionEdit, user=Depends(get_current_user)):
    require_editor(user)
    update_fields = {}
    if payload.amount is not None:
        update_fields["contributions.$.amount"] = float(payload.amount)
    if payload.note is not None:
        update_fields["contributions.$.note"] = payload.note
    if payload.date is not None:
        update_fields["contributions.$.date"] = payload.date
    if not update_fields:
        raise HTTPException(400, "لا يوجد تغيير")
    res = await db.contributors.update_one(
        {"contributor_id": cid, "contributions.id": entry_id},
        {"$set": update_fields},
    )
    if res.matched_count == 0:
        raise HTTPException(404, "غير موجود")
    await audit(user, "contribution_edit", "contributor", cid, {"entry_id": entry_id, **{k.split('.')[-1]: v for k, v in update_fields.items()}})
    return {"ok": True}


@api_router.delete("/contributors/{cid}/contributions/{entry_id}")
async def remove_contribution(cid: str, entry_id: str, user=Depends(get_current_user)):
    require_editor(user)
    res = await db.contributors.update_one(
        {"contributor_id": cid}, {"$pull": {"contributions": {"id": entry_id}}}
    )
    if res.matched_count == 0:
        raise HTTPException(404, "غير موجود")
    await audit(user, "contribution_delete", "contributor", cid, {"entry_id": entry_id})
    return {"ok": True}


# ============ LOANS ============
@api_router.post("/loans")
async def create_loan(payload: LoanCreate, user=Depends(get_current_user)):
    require_editor(user)
    lid = f"loan_{uuid.uuid4().hex[:12]}"
    doc = {
        "loan_id": lid,
        "borrower_name": payload.borrower_name,
        "phone": payload.phone or "",
        "total_amount": float(payload.total_amount or 0),
        "monthly_installment": float(payload.monthly_installment or 0),
        "start_date": payload.start_date or now_iso(),
        "notes": payload.notes or "",
        "contributor_id": payload.contributor_id or None,
        "payments": ([{
            "id": uuid.uuid4().hex[:10],
            "amount": float(payload.already_paid),
            "date": payload.start_date,
            "note": "مدفوعات سابقة (قرض قديم)",
        }] if payload.already_paid and float(payload.already_paid) > 0 else []),
        "status": "active",
        "created_at": now_iso(),
    }
    await db.loans.insert_one(doc)
    doc.pop("_id", None)
    await audit(user, "create", "loan", lid, {"borrower_name": payload.borrower_name, "total_amount": payload.total_amount})
    return doc


def compute_loan_meta(loan: dict):
    total = float(loan.get("total_amount", 0))
    installment = float(loan.get("monthly_installment", 0))
    paid = sum(float(p.get("amount", 0)) for p in loan.get("payments", []))
    remaining = max(total - paid, 0)
    status = "closed" if remaining <= 0.0001 else "active"

    # Late = no payment recorded in the current month (only if loan active)
    today = datetime.now(timezone.utc)
    paid_this_month = 0.0
    for p in loan.get("payments", []):
        pd = parse_iso(p.get("date"))
        if pd:
            if pd.tzinfo is None: pd = pd.replace(tzinfo=timezone.utc)
            if pd.year == today.year and pd.month == today.month:
                paid_this_month += float(p.get("amount", 0))

    # Only consider late if loan started before current month
    start = parse_iso(loan.get("start_date"))
    started_before_now = True
    if start:
        if start.tzinfo is None: start = start.replace(tzinfo=timezone.utc)
        started_before_now = (start.year, start.month) <= (today.year, today.month)

    is_late = status == "active" and started_before_now and paid_this_month <= 0
    months_elapsed = 0
    if start:
        months_elapsed = max((today.year - start.year) * 12 + (today.month - start.month), 0)

    return {
        "paid_amount": round(paid, 2),
        "remaining_amount": round(remaining, 2),
        "total_months": max(int((total + max(installment,1) - 0.0001) // max(installment,1)), 1) if installment > 0 else 0,
        "months_elapsed": months_elapsed,
        "months_paid_equiv": round(paid / installment, 2) if installment > 0 else 0,
        "expected_paid": round(min(months_elapsed * installment, total), 2) if installment > 0 else 0,
        "late_amount": round(installment, 2) if is_late and installment > 0 else (round(remaining, 2) if is_late else 0),
        "paid_this_month": round(paid_this_month, 2),
        "is_late": is_late,
        "status": status,
    }


@api_router.get("/loans")
async def list_loans(user=Depends(get_current_user)):
    items = await db.loans.find({}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    # Build contributor name map for linked loans
    cids = [it.get("contributor_id") for it in items if it.get("contributor_id")]
    name_map = {}
    if cids:
        cursor = db.contributors.find({"contributor_id": {"$in": cids}}, {"_id": 0, "contributor_id": 1, "name": 1})
        async for c in cursor:
            name_map[c["contributor_id"]] = c["name"]
    for it in items:
        meta = compute_loan_meta(it)
        it.update(meta)
        it["contributor_name"] = name_map.get(it.get("contributor_id"))
    return items


@api_router.get("/loans/{lid}")
async def get_loan(lid: str, user=Depends(get_current_user)):
    it = await db.loans.find_one({"loan_id": lid}, {"_id": 0})
    if not it:
        raise HTTPException(404, "غير موجود")
    it.update(compute_loan_meta(it))
    return it


@api_router.patch("/loans/{lid}")
async def update_loan(lid: str, payload: LoanUpdate, user=Depends(get_current_user)):
    require_editor(user)
    update = {k: v for k, v in payload.model_dump().items() if v is not None}
    if not update:
        raise HTTPException(400, "لا يوجد تغيير")
    res = await db.loans.update_one({"loan_id": lid}, {"$set": update})
    if res.matched_count == 0:
        raise HTTPException(404, "غير موجود")
    await audit(user, "update", "loan", lid, update)
    return {"ok": True}


@api_router.delete("/loans/{lid}")
async def delete_loan(lid: str, user=Depends(get_current_user)):
    require_editor(user)
    res = await db.loans.delete_one({"loan_id": lid})
    if res.deleted_count == 0:
        raise HTTPException(404, "غير موجود")
    await audit(user, "delete", "loan", lid, {})
    return {"ok": True}


@api_router.post("/loans/{lid}/payments")
async def add_payment(lid: str, payload: PaymentCreate, user=Depends(get_current_user)):
    require_editor(user)
    loan = await db.loans.find_one({"loan_id": lid}, {"_id": 0})
    if not loan:
        raise HTTPException(404, "القرض غير موجود")
    entry = {
        "id": uuid.uuid4().hex[:10],
        "amount": float(payload.amount),
        "date": payload.date or now_iso(),
        "note": payload.note or "",
    }
    await db.loans.update_one({"loan_id": lid}, {"$push": {"payments": entry}})
    loan = await db.loans.find_one({"loan_id": lid}, {"_id": 0})
    meta = compute_loan_meta(loan)
    await db.loans.update_one({"loan_id": lid}, {"$set": {"status": meta["status"]}})
    await audit(user, "payment_add", "loan", lid, {"entry_id": entry["id"], "amount": entry["amount"]})
    return {"payment": entry, **meta}


@api_router.patch("/loans/{lid}/payments/{pid}")
async def edit_payment(lid: str, pid: str, payload: PaymentEdit, user=Depends(get_current_user)):
    require_editor(user)
    update_fields = {}
    if payload.amount is not None:
        update_fields["payments.$.amount"] = float(payload.amount)
    if payload.note is not None:
        update_fields["payments.$.note"] = payload.note
    if payload.date is not None:
        update_fields["payments.$.date"] = payload.date
    if not update_fields:
        raise HTTPException(400, "لا يوجد تغيير")
    res = await db.loans.update_one(
        {"loan_id": lid, "payments.id": pid},
        {"$set": update_fields},
    )
    if res.matched_count == 0:
        raise HTTPException(404, "غير موجود")
    loan = await db.loans.find_one({"loan_id": lid}, {"_id": 0})
    meta = compute_loan_meta(loan)
    await db.loans.update_one({"loan_id": lid}, {"$set": {"status": meta["status"]}})
    await audit(user, "payment_edit", "loan", lid, {"entry_id": pid, **{k.split('.')[-1]: v for k, v in update_fields.items()}})
    return {"ok": True}


@api_router.delete("/loans/{lid}/payments/{pid}")
async def delete_payment(lid: str, pid: str, user=Depends(get_current_user)):
    require_editor(user)
    res = await db.loans.update_one(
        {"loan_id": lid}, {"$pull": {"payments": {"id": pid}}}
    )
    if res.matched_count == 0:
        raise HTTPException(404, "غير موجود")
    loan = await db.loans.find_one({"loan_id": lid}, {"_id": 0})
    meta = compute_loan_meta(loan)
    await db.loans.update_one({"loan_id": lid}, {"$set": {"status": meta["status"]}})
    await audit(user, "payment_delete", "loan", lid, {"entry_id": pid})
    return {"ok": True}


# ============ REPORTS ============
@api_router.get("/reports/summary")
async def reports_summary(user=Depends(get_current_user)):
    contributors = await db.contributors.find({}, {"_id": 0}).to_list(2000)
    loans = await db.loans.find({}, {"_id": 0}).to_list(2000)

    total_contributions = 0.0
    for c in contributors:
        total_contributions += sum(float(x.get("amount", 0)) for x in c.get("contributions", []))

    total_loaned = 0.0
    total_repaid = 0.0
    active = 0
    closed = 0
    late_count = 0
    late_total = 0.0
    for ln in loans:
        meta = compute_loan_meta(ln)
        total_loaned += float(ln.get("total_amount", 0))
        total_repaid += meta["paid_amount"]
        if meta["status"] == "closed":
            closed += 1
        else:
            active += 1
        if meta["is_late"]:
            late_count += 1
            late_total += meta["late_amount"]

    outstanding = total_loaned - total_repaid
    available_balance = total_contributions - outstanding

    return {
        "total_contributions": round(total_contributions, 2),
        "total_loaned": round(total_loaned, 2),
        "total_repaid": round(total_repaid, 2),
        "outstanding": round(outstanding, 2),
        "available_balance": round(available_balance, 2),
        "loans_total": len(loans),
        "loans_active": active,
        "loans_closed": closed,
        "contributors_count": len(contributors),
        "late_count": late_count,
        "late_total": round(late_total, 2),
    }


@api_router.get("/reports/late")
async def late_payers(user=Depends(get_current_user)):
    loans = await db.loans.find({}, {"_id": 0}).to_list(2000)
    out = []
    for ln in loans:
        meta = compute_loan_meta(ln)
        if meta["is_late"]:
            out.append({
                "loan_id": ln["loan_id"],
                "borrower_name": ln["borrower_name"],
                "phone": ln.get("phone", ""),
                "monthly_installment": ln["monthly_installment"],
                "late_amount": meta["late_amount"],
                "remaining_amount": meta["remaining_amount"],
                "months_elapsed": meta["months_elapsed"],
                "expected_paid": meta["expected_paid"],
                "paid_amount": meta["paid_amount"],
            })
    return out


@api_router.get("/reports/export/excel")
async def export_excel(user=Depends(get_current_user)):
    import xlsxwriter
    contributors = await db.contributors.find({}, {"_id": 0}).to_list(2000)
    loans = await db.loans.find({}, {"_id": 0}).to_list(2000)

    output = io.BytesIO()
    wb = xlsxwriter.Workbook(output, {'in_memory': True})
    bold = wb.add_format({'bold': True, 'bg_color': '#E6EDE9'})

    ws1 = wb.add_worksheet('Contributors')
    ws1.write_row(0, 0, ['Name', 'Phone', 'Join Date', 'Total Contributed (USD)', 'Notes'], bold)
    for i, c in enumerate(contributors, start=1):
        total = sum(float(x.get("amount", 0)) for x in c.get("contributions", []))
        ws1.write_row(i, 0, [c.get('name', ''), c.get('phone', ''), c.get('join_date', ''), total, c.get('notes', '')])

    ws2 = wb.add_worksheet('Loans')
    ws2.write_row(0, 0, ['Borrower', 'Phone', 'Total (USD)', 'Monthly (USD)', 'Paid', 'Remaining', 'Status', 'Start Date'], bold)
    for i, ln in enumerate(loans, start=1):
        meta = compute_loan_meta(ln)
        ws2.write_row(i, 0, [
            ln.get('borrower_name', ''), ln.get('phone', ''),
            float(ln.get('total_amount', 0)), float(ln.get('monthly_installment', 0)),
            meta['paid_amount'], meta['remaining_amount'], meta['status'], ln.get('start_date', '')
        ])
    wb.close()
    output.seek(0)
    return StreamingResponse(
        output,
        media_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        headers={'Content-Disposition': 'attachment; filename="fund-report.xlsx"'}
    )


@api_router.get("/")
async def root():
    return {"message": "Loan Fund API"}


@api_router.get("/audit")
async def get_audit(limit: int = 200, user=Depends(get_current_user)):
    items = await db.audit_logs.find({}, {"_id": 0}).sort("timestamp", -1).to_list(limit)
    return items


@api_router.get("/audit/export/excel")
async def audit_export_excel(user=Depends(get_current_user)):
    import xlsxwriter
    items = await db.audit_logs.find({}, {"_id": 0}).sort("timestamp", -1).to_list(5000)
    output = io.BytesIO()
    wb = xlsxwriter.Workbook(output, {'in_memory': True})
    bold = wb.add_format({'bold': True, 'bg_color': '#E1EBE5'})
    ws = wb.add_worksheet('Audit Log')
    ws.write_row(0, 0, ['Timestamp', 'User Email', 'User Name', 'Action', 'Entity', 'Entity ID', 'Details'], bold)
    for i, a in enumerate(items, 1):
        ws.write_row(i, 0, [
            a.get('timestamp',''), a.get('user_email',''), a.get('user_name',''),
            a.get('action',''), a.get('entity',''), a.get('entity_id',''),
            str(a.get('details', {})),
        ])
    wb.close(); output.seek(0)
    return StreamingResponse(output, media_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        headers={'Content-Disposition': 'attachment; filename="audit-log.xlsx"'})


@api_router.post("/import/contributors")
async def import_contributors(request: Request, user=Depends(get_current_user)):
    require_editor(user)
    body = await request.json()
    rows = body.get("rows", [])
    created = 0; errors = []
    for r in rows:
        try:
            name = (r.get("name") or r.get("الاسم") or "").strip()
            if not name: continue
            amount = float(r.get("amount") or r.get("المبلغ") or r.get("initial_amount") or 0)
            cid = f"ctr_{uuid.uuid4().hex[:12]}"
            doc = {
                "contributor_id": cid, "name": name,
                "phone": str(r.get("phone") or r.get("الهاتف") or ""),
                "notes": str(r.get("notes") or r.get("ملاحظات") or ""),
                "join_date": str(r.get("join_date") or r.get("تاريخ الانضمام") or now_iso()),
                "contributions": [{"id": uuid.uuid4().hex[:10], "amount": amount,
                                   "date": str(r.get("date") or r.get("التاريخ") or now_iso()),
                                   "note": "استيراد من Excel"}] if amount > 0 else [],
                "created_at": now_iso(),
            }
            await db.contributors.insert_one(doc)
            created += 1
        except Exception as e: errors.append(str(e))
    await audit(user, "create", "contributor", "import", {"imported": created, "errors": len(errors)})
    return {"imported": created, "errors": errors}


@api_router.post("/import/loans")
async def import_loans(request: Request, user=Depends(get_current_user)):
    require_editor(user)
    body = await request.json()
    rows = body.get("rows", [])
    created = 0; errors = []
    for r in rows:
        try:
            # Accept multiple column name variants
            name = (r.get("borrower_name") or r.get("المقترض") or r.get("الاسم")
                    or r.get("اسم المقترض") or r.get("name") or "").strip()
            if not name: continue
            total = float(r.get("total_amount") or r.get("المبلغ") or r.get("مبلغ القرض")
                          or r.get("القرض") or r.get("total") or 0)
            remaining_in = r.get("المتبقي") or r.get("الباقي") or r.get("remaining")
            already_paid = 0
            if remaining_in not in (None, ""):
                try: already_paid = max(total - float(remaining_in), 0)
                except: already_paid = 0
            status_in = str(r.get("الحالة") or r.get("status") or "").strip()
            is_closed = status_in in ("منتهي", "منتهى", "مسدد", "مغلق", "closed", "done")
            start_date = str(r.get("التاريخ") or r.get("تاريخ البدء") or r.get("start_date") or now_iso())
            payments = []
            if is_closed and total > 0:
                payments = [{"id": uuid.uuid4().hex[:10], "amount": total, "date": start_date, "note": "قرض منتهي (مستورد)"}]
            elif already_paid > 0:
                payments = [{"id": uuid.uuid4().hex[:10], "amount": already_paid, "date": start_date, "note": "مدفوعات سابقة (مستورد)"}]
            lid = f"loan_{uuid.uuid4().hex[:12]}"
            doc = {
                "loan_id": lid, "borrower_name": name,
                "phone": str(r.get("phone") or r.get("الهاتف") or ""),
                "total_amount": total, "monthly_installment": float(r.get("القسط") or r.get("monthly_installment") or 0),
                "start_date": start_date,
                "notes": str(r.get("notes") or r.get("ملاحظات") or ""),
                "contributor_id": None, "payments": payments,
                "status": "closed" if is_closed else "active",
                "created_at": now_iso(),
            }
            await db.loans.insert_one(doc)
            created += 1
        except Exception as e: errors.append(str(e))
    await audit(user, "create", "loan", "import", {"imported": created, "errors": len(errors)})
    return {"imported": created, "errors": errors}


@api_router.get("/public/summary")
async def public_summary():
    """Public read-only dashboard - no auth."""
    return await reports_summary.__wrapped__(user={"is_admin": False, "role": "viewer"}) if False else await _public_summary_impl()


async def _public_summary_impl():
    contributors = await db.contributors.find({}, {"_id": 0}).to_list(2000)
    loans = await db.loans.find({}, {"_id": 0}).to_list(2000)
    total_contributions = sum(sum(float(x.get("amount", 0)) for x in c.get("contributions", [])) for c in contributors)
    total_loaned = 0.0; total_repaid = 0.0; active = 0; closed = 0; late_count = 0
    for ln in loans:
        meta = compute_loan_meta(ln)
        total_loaned += float(ln.get("total_amount", 0))
        total_repaid += meta["paid_amount"]
        if meta["status"] == "closed": closed += 1
        else: active += 1
        if meta["is_late"]: late_count += 1
    return {
        "fund_name": "صندوق الخطيب للقروض المستردة",
        "established": 2024,
        "total_contributions": round(total_contributions, 2),
        "total_loaned": round(total_loaned, 2),
        "total_repaid": round(total_repaid, 2),
        "available_balance": round(total_contributions - (total_loaned - total_repaid), 2),
        "outstanding": round(total_loaned - total_repaid, 2),
        "loans_total": len(loans), "loans_active": active, "loans_closed": closed,
        "contributors_count": len(contributors), "late_count": late_count,
    }


@api_router.get("/users")
async def list_users(user=Depends(get_current_user)):
    if not user.get("is_admin"):
        raise HTTPException(403, "صلاحيات مسؤول مطلوبة")
    items = await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(200)
    return items


@api_router.post("/users")
async def create_user(payload: UserCreateIn, user=Depends(get_current_user)):
    if not user.get("is_admin"):
        raise HTTPException(403, "صلاحيات مسؤول مطلوبة")
    email = payload.email.lower().strip()
    existing = await db.users.find_one({"email": email}, {"_id": 0})
    if existing:
        raise HTTPException(400, "البريد الإلكتروني مستخدم")
    pwd_hash = bcrypt.hashpw(payload.password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')
    user_id = f"user_{uuid.uuid4().hex[:12]}"
    role = payload.role if payload.role in ("admin","editor","viewer") else ("admin" if payload.is_admin else "viewer")
    await db.users.insert_one({
        "user_id": user_id, "email": email, "name": payload.name or email,
        "picture": "", "password_hash": pwd_hash,
        "is_admin": role == "admin", "role": role,
        "created_at": now_iso(),
    })
    await audit(user, "create", "user", user_id, {"email": email, "role": role})
    return {"user_id": user_id, "email": email, "name": payload.name, "role": role, "is_admin": role == "admin"}


@api_router.delete("/users/{uid}")
async def delete_user(uid: str, user=Depends(get_current_user)):
    if not user.get("is_admin"):
        raise HTTPException(403, "صلاحيات مسؤول مطلوبة")
    if uid == user.get("user_id"):
        raise HTTPException(400, "لا يمكن حذف حسابك الحالي")
    res = await db.users.delete_one({"user_id": uid})
    if res.deleted_count == 0:
        raise HTTPException(404, "غير موجود")
    await db.user_sessions.delete_many({"user_id": uid})
    await audit(user, "delete", "user", uid, {})
    return {"ok": True}


@api_router.get("/backup")
async def backup_db(user=Depends(get_current_user)):
    """Download full database as JSON for backup."""
    if not user.get("is_admin"):
        raise HTTPException(403, "صلاحيات مسؤول مطلوبة")
    contributors = await db.contributors.find({}, {"_id": 0}).to_list(5000)
    loans = await db.loans.find({}, {"_id": 0}).to_list(5000)
    audits = await db.audit_logs.find({}, {"_id": 0}).to_list(5000)
    return {
        "fund_name": "صندوق الخطيب للقروض المستردة",
        "backup_date": now_iso(),
        "contributors": contributors,
        "loans": loans,
        "audit_logs": audits,
    }


@api_router.get("/reports/yearly")
async def yearly_report(year: int, user=Depends(get_current_user)):
    """Return monthly aggregates for the given year."""
    contribs = [0.0] * 12
    loans_out = [0.0] * 12
    payments_in = [0.0] * 12

    contributors = await db.contributors.find({}, {"_id": 0}).to_list(2000)
    for c in contributors:
        for entry in c.get("contributions", []):
            d = parse_iso(entry.get("date"))
            if d and d.year == year:
                contribs[d.month - 1] += float(entry.get("amount", 0))

    loans = await db.loans.find({}, {"_id": 0}).to_list(2000)
    for ln in loans:
        d = parse_iso(ln.get("start_date"))
        if d and d.year == year:
            loans_out[d.month - 1] += float(ln.get("total_amount", 0))
        for p in ln.get("payments", []):
            pd = parse_iso(p.get("date"))
            if pd and pd.year == year:
                payments_in[pd.month - 1] += float(p.get("amount", 0))

    months = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"]
    data = [
        {"month": months[i], "contributions": round(contribs[i], 2), "loans": round(loans_out[i], 2), "payments": round(payments_in[i], 2)}
        for i in range(12)
    ]
    return {
        "year": year,
        "data": data,
        "totals": {
            "contributions": round(sum(contribs), 2),
            "loans": round(sum(loans_out), 2),
            "payments": round(sum(payments_in), 2),
        }
    }


# Include router
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
