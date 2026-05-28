"""Backend API tests for Loan Fund Manager."""
import os
import pytest
import requests
from datetime import datetime, timezone, timedelta

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', 'https://loan-fund-manager.preview.emergentagent.com').rstrip('/')
API = f"{BASE_URL}/api"
ADMIN_EMAIL = "skhatb@hotmail.com"
ADMIN_PASS = "Admin@123"


@pytest.fixture(scope="module")
def token():
    r = requests.post(f"{API}/auth/admin-login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASS})
    assert r.status_code == 200, r.text
    data = r.json()
    assert "session_token" in data and data["user"]["email"] == ADMIN_EMAIL
    assert data["user"].get("is_admin") is True
    return data["session_token"]


@pytest.fixture(scope="module")
def auth_headers(token):
    return {"Authorization": f"Bearer {token}"}


# ============ AUTH ============
class TestAuth:
    def test_admin_login_bad(self):
        r = requests.post(f"{API}/auth/admin-login", json={"email": ADMIN_EMAIL, "password": "wrong"})
        assert r.status_code == 401

    def test_me(self, auth_headers):
        r = requests.get(f"{API}/auth/me", headers=auth_headers)
        assert r.status_code == 200
        assert r.json()["email"] == ADMIN_EMAIL

    def test_protected_no_auth(self):
        r = requests.get(f"{API}/contributors")
        assert r.status_code == 401

    def test_google_session_invalid_input(self):
        r = requests.post(f"{API}/auth/google-session", json={})
        assert r.status_code == 400


# ============ CONTRIBUTORS ============
class TestContributors:
    cid = None

    def test_create(self, auth_headers):
        r = requests.post(f"{API}/contributors", headers=auth_headers, json={
            "name": "TEST_Ahmed", "phone": "+96550000001", "initial_amount": 500.0, "notes": "test"
        })
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["name"] == "TEST_Ahmed"
        assert len(d["contributions"]) == 1
        assert d["contributions"][0]["amount"] == 500.0
        TestContributors.cid = d["contributor_id"]

    def test_list_has_total(self, auth_headers):
        r = requests.get(f"{API}/contributors", headers=auth_headers)
        assert r.status_code == 200
        items = r.json()
        found = next((x for x in items if x["contributor_id"] == TestContributors.cid), None)
        assert found is not None
        assert found["total_contributed"] == 500.0

    def test_patch(self, auth_headers):
        r = requests.patch(f"{API}/contributors/{TestContributors.cid}", headers=auth_headers,
                           json={"name": "TEST_Ahmed2", "notes": "updated"})
        assert r.status_code == 200
        g = requests.get(f"{API}/contributors/{TestContributors.cid}", headers=auth_headers).json()
        assert g["name"] == "TEST_Ahmed2"
        assert g["notes"] == "updated"

    def test_topup(self, auth_headers):
        r = requests.post(f"{API}/contributors/{TestContributors.cid}/contributions",
                          headers=auth_headers, json={"amount": 250.0, "note": "topup"})
        assert r.status_code == 200
        g = requests.get(f"{API}/contributors/{TestContributors.cid}", headers=auth_headers).json()
        assert g["total_contributed"] == 750.0

    def test_delete(self, auth_headers):
        r = requests.delete(f"{API}/contributors/{TestContributors.cid}", headers=auth_headers)
        assert r.status_code == 200
        g = requests.get(f"{API}/contributors/{TestContributors.cid}", headers=auth_headers)
        assert g.status_code == 404


# ============ LOANS ============
class TestLoans:
    lid = None
    closed_lid = None

    def test_create(self, auth_headers):
        start = (datetime.now(timezone.utc) - timedelta(days=90)).date().isoformat()
        r = requests.post(f"{API}/loans", headers=auth_headers, json={
            "borrower_name": "TEST_Borrower", "phone": "+96550000002",
            "total_amount": 1200.0, "monthly_installment": 100.0,
            "start_date": start, "notes": "t"
        })
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["status"] == "active"
        TestLoans.lid = d["loan_id"]

    def test_list_has_meta(self, auth_headers):
        r = requests.get(f"{API}/loans", headers=auth_headers)
        assert r.status_code == 200
        ln = next((x for x in r.json() if x["loan_id"] == TestLoans.lid), None)
        assert ln is not None
        for k in ("paid_amount", "remaining_amount", "is_late", "status", "late_amount"):
            assert k in ln
        assert ln["remaining_amount"] == 1200.0
        assert ln["is_late"] is True  # 3 months elapsed, none paid

    def test_patch(self, auth_headers):
        r = requests.patch(f"{API}/loans/{TestLoans.lid}", headers=auth_headers,
                           json={"notes": "updated note"})
        assert r.status_code == 200
        g = requests.get(f"{API}/loans/{TestLoans.lid}", headers=auth_headers).json()
        assert g["notes"] == "updated note"

    def test_payment_partial(self, auth_headers):
        r = requests.post(f"{API}/loans/{TestLoans.lid}/payments", headers=auth_headers,
                          json={"loan_id": TestLoans.lid, "amount": 300.0, "note": "p1"})
        assert r.status_code == 200
        d = r.json()
        assert d["paid_amount"] == 300.0
        assert d["remaining_amount"] == 900.0
        assert d["status"] == "active"

    def test_payment_close(self, auth_headers):
        # pay rest to close
        r = requests.post(f"{API}/loans/{TestLoans.lid}/payments", headers=auth_headers,
                          json={"loan_id": TestLoans.lid, "amount": 900.0, "note": "final"})
        assert r.status_code == 200
        d = r.json()
        assert d["status"] == "closed"
        assert d["remaining_amount"] == 0
        TestLoans.closed_lid = TestLoans.lid

    def test_delete(self, auth_headers):
        r = requests.delete(f"{API}/loans/{TestLoans.lid}", headers=auth_headers)
        assert r.status_code == 200


# ============ REPORTS ============
class TestReports:
    cid = None
    lid = None

    @classmethod
    def setup_class(cls):
        r = requests.post(f"{API}/auth/admin-login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASS})
        cls.headers = {"Authorization": f"Bearer {r.json()['session_token']}"}
        # seed
        c = requests.post(f"{API}/contributors", headers=cls.headers,
                         json={"name": "TEST_RepC", "initial_amount": 2000.0}).json()
        cls.cid = c["contributor_id"]
        start = (datetime.now(timezone.utc) - timedelta(days=120)).date().isoformat()
        ln = requests.post(f"{API}/loans", headers=cls.headers, json={
            "borrower_name": "TEST_RepL", "total_amount": 500.0,
            "monthly_installment": 100.0, "start_date": start
        }).json()
        cls.lid = ln["loan_id"]

    @classmethod
    def teardown_class(cls):
        requests.delete(f"{API}/contributors/{cls.cid}", headers=cls.headers)
        requests.delete(f"{API}/loans/{cls.lid}", headers=cls.headers)

    def test_summary(self):
        r = requests.get(f"{API}/reports/summary", headers=self.headers)
        assert r.status_code == 200
        d = r.json()
        for k in ("total_contributions", "total_loaned", "total_repaid", "outstanding",
                  "available_balance", "loans_total", "loans_active", "loans_closed", "late_count"):
            assert k in d
        assert d["total_contributions"] >= 2000.0
        assert d["total_loaned"] >= 500.0

    def test_late(self):
        r = requests.get(f"{API}/reports/late", headers=self.headers)
        assert r.status_code == 200
        items = r.json()
        # our seeded loan should be late
        match = next((x for x in items if x["loan_id"] == self.lid), None)
        assert match is not None
        assert match["late_amount"] > 0

    def test_excel(self):
        r = requests.get(f"{API}/reports/export/excel", headers=self.headers)
        assert r.status_code == 200
        assert "spreadsheet" in r.headers.get("content-type", "")
        assert len(r.content) > 100
        # xlsx files start with PK (zip)
        assert r.content[:2] == b"PK"
