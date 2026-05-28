# PRD - برنامج إدارة صندوق القروض المستردة

## Problem Statement
نظام ويب لإدارة صندوق قروض مستردة (بدون فوائد): تسجيل المساهمين والمبالغ التي يضيفونها بشكل دوري، تسجيل القروض الشهرية، تتبع التسديدات الشهرية، التقارير، والمتأخرين.

## Architecture
- Backend: FastAPI + Motor (MongoDB async). Auth via httpOnly cookie + Bearer fallback (localStorage).
- Frontend: React 19 + Tailwind + shadcn/ui, RTL Arabic (dir=rtl), Tajawal + IBM Plex Sans Arabic.
- Currency: USD.

## User Personas
- مدير الصندوق (Admin): مسؤول واحد يدير كل البيانات.

## Core Requirements (Static)
1. تسجيل المساهمين مع مبلغ أولي + إمكانية إضافة مبالغ لاحقاً.
2. تسجيل القروض (مبلغ كلي، قسط شهري، تاريخ بدء).
3. تسجيل التسديدات الشهرية لكل قرض.
4. لوحة معلومات: الرصيد المتاح، المتبقي، إجمالي/نشط/منتهي للقروض.
5. سجل المتأخرين لهذا الشهر.
6. تعديل المساهمات والقروض.
7. تصدير التقارير: PDF + Excel + طباعة.
8. مصادقة: Google OAuth (Emergent) + بيانات مسؤول.

## Implemented (2026-02)
- Auth: admin login (skhatb@hotmail.com/Admin@123, seeded) + Emergent Google OAuth with hash session_id callback.
- Contributors: CRUD + add/remove contribution entries.
- Loans: CRUD + payments add/remove + computed status (active/closed/late).
- Reports: summary KPIs, late payers, Excel export (xlsxwriter), PDF (jsPDF client), Print.
- RTL Arabic UI with sidebar on right, design per /app/design_guidelines.json.

## Backlog (P1)
- WhatsApp/SMS notifications for late payers (Twilio integration).
- إضافة سجل للنشاطات/تعديلات (audit log).
- ربط القرض بالمساهم (مقترض هل هو مساهم؟).
- Multi-user with roles.
- إشعارات داخل البرنامج.

## Backlog (P2)
- Rate limit + lockout on admin-login.
- Migrate startup to lifespan event.
- Tag colors for borrowers/contributors.
- Yearly reports + charts.
