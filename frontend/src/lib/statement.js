import { fmtUSD, fmtDate } from "@/lib/api";

const FUND_NAME = "صندوق الخطيب للقروض المستردة";
const FUND_SUB = "تأسس عام 2024";

const baseStyle = `
  <style>
    @page { size: A4; margin: 18mm; }
    * { box-sizing: border-box; }
    body { font-family: 'Tajawal', 'IBM Plex Sans Arabic', Arial, sans-serif; color: #1f2d28; direction: rtl; padding: 0; margin: 0; }
    .header { border-bottom: 3px solid #2d4a3e; padding-bottom: 14px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: flex-end; }
    .brand h1 { margin: 0; color: #2d4a3e; font-size: 22px; }
    .brand p { margin: 4px 0 0; color: #6b7280; font-size: 12px; }
    .meta { text-align: left; font-size: 12px; color: #6b7280; }
    h2.title { color: #2d4a3e; font-size: 18px; margin: 0 0 12px; }
    .info { background: #f4ede4; border-radius: 8px; padding: 14px 18px; margin-bottom: 18px; display: grid; grid-template-columns: 1fr 1fr; gap: 10px 24px; font-size: 13px; }
    .info b { color: #2d4a3e; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 12.5px; }
    thead { background: #e1ebe5; color: #2d4a3e; }
    th, td { padding: 9px 10px; text-align: right; border-bottom: 1px solid #e6ddd2; }
    tfoot td { font-weight: bold; background: #f4ede4; color: #2d4a3e; }
    .totals { margin-top: 18px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
    .totals .card { background: #fff; border: 1px solid #e6ddd2; border-radius: 8px; padding: 14px; }
    .totals .label { font-size: 11px; color: #6b7280; text-transform: uppercase; }
    .totals .value { font-size: 18px; font-weight: bold; color: #2d4a3e; margin-top: 4px; }
    .footer { margin-top: 30px; text-align: center; font-size: 11px; color: #94918b; border-top: 1px solid #e6ddd2; padding-top: 10px; }
    @media print { .no-print { display: none; } }
    .print-btn { position: fixed; top: 12px; left: 12px; background: #2d4a3e; color: #fff; border: 0; padding: 10px 22px; border-radius: 6px; cursor: pointer; font-family: inherit; font-size: 14px; }
  </style>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Tajawal:wght@400;500;700;800&display=swap" rel="stylesheet" />
`;

function openPrint(title, body) {
  const w = window.open("", "_blank", "width=900,height=1100");
  if (!w) return;
  w.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"/><title>${title}</title>${baseStyle}</head><body>
    <button class="print-btn no-print" onclick="window.print()">طباعة / حفظ PDF</button>
    ${body}
    <div class="footer">${FUND_NAME} • ${FUND_SUB} • تم الإصدار في ${new Date().toLocaleString("ar-EG")}</div>
  </body></html>`);
  w.document.close();
}

export function exportContributorStatement(c) {
  const total = (c.contributions || []).reduce((s, x) => s + Number(x.amount || 0), 0);
  const rows = (c.contributions || [])
    .map((x, i) => `<tr><td>${i + 1}</td><td>${fmtDate(x.date)}</td><td>${fmtUSD(x.amount)}</td><td>${x.note || "-"}</td></tr>`)
    .join("");
  const body = `
    <div class="header">
      <div class="brand"><h1>${FUND_NAME}</h1><p>${FUND_SUB}</p></div>
      <div class="meta">رقم الكشف: ${c.contributor_id}<br/>التاريخ: ${new Date().toLocaleDateString("ar-EG")}</div>
    </div>
    <h2 class="title">كشف حساب مساهم</h2>
    <div class="info">
      <div><b>الاسم:</b> ${c.name}</div>
      <div><b>الهاتف:</b> ${c.phone || "-"}</div>
      <div><b>تاريخ الانضمام:</b> ${fmtDate(c.join_date)}</div>
      <div><b>عدد العمليات:</b> ${c.contributions?.length || 0}</div>
      <div style="grid-column: 1 / -1;"><b>ملاحظات:</b> ${c.notes || "-"}</div>
    </div>
    <table>
      <thead><tr><th>#</th><th>التاريخ</th><th>المبلغ</th><th>الملاحظة</th></tr></thead>
      <tbody>${rows || `<tr><td colspan="4" style="text-align:center;padding:18px;color:#888;">لا توجد عمليات</td></tr>`}</tbody>
      <tfoot><tr><td colspan="2">الإجمالي</td><td colspan="2">${fmtUSD(total)}</td></tr></tfoot>
    </table>
  `;
  openPrint(`كشف حساب - ${c.name}`, body);
}

export function exportLoanStatement(l) {
  const paid = (l.payments || []).reduce((s, x) => s + Number(x.amount || 0), 0);
  const remaining = Number(l.total_amount || 0) - paid;
  const rows = (l.payments || [])
    .map((x, i) => `<tr><td>${i + 1}</td><td>${fmtDate(x.date)}</td><td>${fmtUSD(x.amount)}</td><td>${x.note || "-"}</td></tr>`)
    .join("");
  const statusAr = l.status === "closed" ? "منتهي" : (l.is_late ? "متأخر" : "نشط");
  const body = `
    <div class="header">
      <div class="brand"><h1>${FUND_NAME}</h1><p>${FUND_SUB}</p></div>
      <div class="meta">رقم القرض: ${l.loan_id}<br/>التاريخ: ${new Date().toLocaleDateString("ar-EG")}</div>
    </div>
    <h2 class="title">كشف حساب قرض</h2>
    <div class="info">
      <div><b>اسم المقترض:</b> ${l.borrower_name}</div>
      <div><b>الهاتف:</b> ${l.phone || "-"}</div>
      <div><b>تاريخ بدء القرض:</b> ${fmtDate(l.start_date)}</div>
      <div><b>الحالة:</b> ${statusAr}</div>
      <div style="grid-column: 1 / -1;"><b>ملاحظات:</b> ${l.notes || "-"}</div>
    </div>
    <div class="totals">
      <div class="card"><div class="label">المبلغ الكلي</div><div class="value">${fmtUSD(l.total_amount)}</div></div>
      <div class="card"><div class="label">القسط الشهري</div><div class="value">${fmtUSD(l.monthly_installment)}</div></div>
      <div class="card"><div class="label">المسدد</div><div class="value">${fmtUSD(paid)}</div></div>
    </div>
    <h2 class="title" style="margin-top: 24px;">سجل الدفعات</h2>
    <table>
      <thead><tr><th>#</th><th>التاريخ</th><th>المبلغ</th><th>الملاحظة</th></tr></thead>
      <tbody>${rows || `<tr><td colspan="4" style="text-align:center;padding:18px;color:#888;">لا توجد دفعات</td></tr>`}</tbody>
      <tfoot>
        <tr><td colspan="2">إجمالي المسدد</td><td colspan="2">${fmtUSD(paid)}</td></tr>
        <tr><td colspan="2">المتبقي</td><td colspan="2">${fmtUSD(remaining)}</td></tr>
      </tfoot>
    </table>
  `;
  openPrint(`كشف قرض - ${l.borrower_name}`, body);
}
