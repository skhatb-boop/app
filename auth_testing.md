# Auth-Gated App Testing Playbook

## Backend: Loan Fund Manager
- DB: test_database (Mongo)
- Collections: users, user_sessions, contributors, loans
- API base: ${REACT_APP_BACKEND_URL}/api

## Admin (seeded on startup)
- Email: skhatb@hotmail.com
- Password: Admin@123
- Login: POST /api/auth/admin-login { email, password }
- Sets httpOnly cookie `session_token`. Also returns token in body.

## Google OAuth (Emergent)
- Frontend redirects to `https://auth.emergentagent.com/?redirect=<origin>/dashboard`
- Callback URL contains `#session_id=...`
- Frontend POSTs `/api/auth/google-session` with `{ session_id }`
- Backend calls Emergent's `/auth/v1/env/oauth/session-data` and creates session.

## Testing
### Step 1: Login as admin via API
```bash
curl -X POST "${API}/api/auth/admin-login" \
  -H "Content-Type: application/json" \
  -d '{"email":"skhatb@hotmail.com","password":"Admin@123"}'
```
Use returned `session_token` as Bearer token or cookie for subsequent calls.

### Step 2: Test endpoints
- GET /api/auth/me
- POST /api/contributors { name, initial_amount, phone, notes }
- GET /api/contributors
- PATCH /api/contributors/{id}
- POST /api/contributors/{id}/contributions { amount, note }
- DELETE /api/contributors/{id}
- POST /api/loans { borrower_name, total_amount, monthly_installment, start_date }
- GET /api/loans
- PATCH /api/loans/{id}
- POST /api/loans/{id}/payments { loan_id, amount, note }
- GET /api/reports/summary
- GET /api/reports/late
- GET /api/reports/export/excel

### Browser
```python
await page.context.add_cookies([{
    "name": "session_token", "value": "<TOKEN>",
    "domain": "<host>", "path": "/",
    "httpOnly": True, "secure": True, "sameSite": "None"
}])
```
Or use admin login form on /login page.

## Success Indicators
- /api/auth/me returns user JSON
- Dashboard loads with KPIs
- CRUD works for contributors/loans/payments
