import { useEffect, useState } from "react";
import { api, fmtUSD, fmtDate } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { Printer, FileSpreadsheet, FileText, BarChart3 } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid } from "recharts";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export default function Reports() {
  const [summary, setSummary] = useState(null);
  const [loans, setLoans] = useState([]);
  const [contributors, setContributors] = useState([]);
  const [late, setLate] = useState([]);
  const [year, setYear] = useState(new Date().getFullYear());
  const [yearly, setYearly] = useState(null);

  useEffect(() => {
    api.get(`/reports/yearly?year=${year}`).then((r) => setYearly(r.data)).catch(() => {});
  }, [year]);

  useEffect(() => {
    (async () => {
      const [s, l, c, lt] = await Promise.all([
        api.get("/reports/summary"),
        api.get("/loans"),
        api.get("/contributors"),
        api.get("/reports/late"),
      ]);
      setSummary(s.data); setLoans(l.data); setContributors(c.data); setLate(lt.data);
    })();
  }, []);

  const downloadExcel = async () => {
    const res = await api.get("/reports/export/excel", { responseType: "blob" });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const a = document.createElement("a");
    a.href = url; a.download = "fund-report.xlsx"; a.click();
    window.URL.revokeObjectURL(url);
  };

  const downloadPDF = () => {
    const rowsLoans = loans.map((l) => `<tr><td>${l.borrower_name}</td><td>${fmtUSD(l.total_amount)}</td><td>${fmtUSD(l.monthly_installment)}</td><td>${fmtUSD(l.paid_amount)}</td><td>${fmtUSD(l.remaining_amount)}</td><td>${l.status === "closed" ? "منتهي" : (l.is_late ? "متأخر" : "نشط")}</td><td>${fmtDate(l.start_date)}</td></tr>`).join("");
    const rowsContribs = contributors.map((c) => `<tr><td>${c.name}</td><td>${c.phone||"-"}</td><td>${fmtUSD(c.total_contributed)}</td><td>${c.contributions?.length||0}</td><td>${fmtDate(c.join_date)}</td></tr>`).join("");
    const rowsLate = late.map((x) => `<tr><td>${x.borrower_name}</td><td>${fmtUSD(x.late_amount)}</td><td>${fmtUSD(x.paid_amount)}</td><td>${fmtUSD(x.remaining_amount)}</td></tr>`).join("");
    const w = window.open("", "_blank", "width=900,height=1100");
    if (!w) return;
    const css = `<style>@page{size:A4;margin:15mm;}body{font-family:'Tajawal','IBM Plex Sans Arabic',Arial,sans-serif;color:#1f2d28;direction:rtl;}h1{color:#2d4a3e;margin:0;}h2{color:#2d4a3e;margin-top:24px;font-size:18px;border-bottom:2px solid #2d4a3e;padding-bottom:6px;}.head{display:flex;justify-content:space-between;align-items:end;border-bottom:3px solid #2d4a3e;padding-bottom:12px;margin-bottom:18px;}.summary{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:14px 0;}.box{background:#f4ede4;padding:10px;border-radius:6px;}.box .l{font-size:11px;color:#6b7280;}.box .v{font-weight:bold;color:#2d4a3e;font-size:15px;margin-top:3px;}table{width:100%;border-collapse:collapse;font-size:12px;margin-top:8px;}th{background:#e1ebe5;color:#2d4a3e;text-align:right;padding:8px;}td{padding:7px 8px;text-align:right;border-bottom:1px solid #e6ddd2;}.btn{position:fixed;top:10px;left:10px;background:#2d4a3e;color:#fff;border:0;padding:9px 20px;border-radius:6px;cursor:pointer;font-family:inherit;}@media print{.btn{display:none;}}</style><link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;600;700&family=Tajawal:wght@400;700;800&display=swap" rel="stylesheet"/>`;
    w.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"/><title>تقرير الصندوق</title>${css}</head><body>
      <button class="btn" onclick="window.print()">طباعة / حفظ PDF</button>
      <div class="head"><div><h1>صندوق الخطيب للقروض المستردة</h1><div style="color:#6b7280;font-size:12px;">تأسس عام 2024 • التقرير الشامل</div></div><div style="text-align:left;font-size:12px;color:#6b7280;">${new Date().toLocaleString("ar-EG")}</div></div>
      ${summary ? `<h2>الملخص العام</h2><div class="summary">
        <div class="box"><div class="l">الرصيد المتاح</div><div class="v">${fmtUSD(summary.available_balance)}</div></div>
        <div class="box"><div class="l">إجمالي المساهمات</div><div class="v">${fmtUSD(summary.total_contributions)}</div></div>
        <div class="box"><div class="l">إجمالي القروض</div><div class="v">${fmtUSD(summary.total_loaned)}</div></div>
        <div class="box"><div class="l">إجمالي المسدد</div><div class="v">${fmtUSD(summary.total_repaid)}</div></div>
        <div class="box"><div class="l">قروض نشطة</div><div class="v">${summary.loans_active}</div></div>
        <div class="box"><div class="l">قروض منتهية</div><div class="v">${summary.loans_closed}</div></div>
        <div class="box"><div class="l">متأخرون</div><div class="v">${summary.late_count}</div></div>
        <div class="box"><div class="l">مساهمون</div><div class="v">${summary.contributors_count}</div></div>
      </div>` : ""}
      <h2>تقرير القروض</h2>
      <table><thead><tr><th>المقترض</th><th>المبلغ</th><th>القسط</th><th>المسدد</th><th>المتبقي</th><th>الحالة</th><th>بدء القرض</th></tr></thead><tbody>${rowsLoans||'<tr><td colspan="7" style="text-align:center;color:#888;padding:16px;">لا يوجد</td></tr>'}</tbody></table>
      <h2>تقرير المساهمين</h2>
      <table><thead><tr><th>الاسم</th><th>الهاتف</th><th>الإجمالي</th><th>عدد العمليات</th><th>الانضمام</th></tr></thead><tbody>${rowsContribs||'<tr><td colspan="5" style="text-align:center;color:#888;padding:16px;">لا يوجد</td></tr>'}</tbody></table>
      ${late.length ? `<h2 style="color:#b91c1c;border-color:#b91c1c;">المتأخرون</h2><table><thead><tr><th>المقترض</th><th>المتأخر</th><th>المسدد</th><th>المتبقي</th></tr></thead><tbody>${rowsLate}</tbody></table>` : ""}
      <div style="margin-top:30px;text-align:center;font-size:11px;color:#94918b;border-top:1px solid #e6ddd2;padding-top:10px;">صندوق الخطيب للقروض المستردة • تصميم: سليمان خطيب © 2024</div>
    </body></html>`);
    w.document.close();
  };

  return (
    <div className="p-8 lg:p-10 space-y-6" data-testid="reports-page">
      <header className="flex items-center justify-between flex-wrap gap-4 no-print">
        <div>
          <h1 className="text-4xl font-bold font-heading tracking-tight mb-2">التقارير</h1>
          <p className="text-muted-foreground">عرض وتصدير التقارير المالية</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => window.print()} data-testid="btn-print"><Printer className="w-4 h-4 ms-2" />طباعة</Button>
          <Button variant="outline" onClick={downloadPDF} data-testid="btn-pdf"><FileText className="w-4 h-4 ms-2" />PDF</Button>
          <Button onClick={downloadExcel} data-testid="btn-excel"><FileSpreadsheet className="w-4 h-4 ms-2" />Excel</Button>
        </div>
      </header>

      {yearly && (
        <section className="bg-card border border-border rounded-xl p-6">
          <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
            <h2 className="text-2xl font-semibold font-heading flex items-center gap-2">
              <BarChart3 className="w-6 h-6 text-primary" /> التقرير السنوي
            </h2>
            <div className="flex gap-2 items-center no-print">
              <label className="text-sm text-muted-foreground">السنة:</label>
              <select value={year} onChange={(e) => setYear(parseInt(e.target.value))}
                className="border border-border rounded-md px-3 py-1.5 bg-background"
                data-testid="select-year">
                {[2024, 2025, 2026, 2027].map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3 mb-6">
            <div className="bg-secondary/40 p-3 rounded">
              <div className="text-xs text-muted-foreground">إجمالي المساهمات في {yearly.year}</div>
              <div className="text-xl font-bold text-primary">{fmtUSD(yearly.totals.contributions)}</div>
            </div>
            <div className="bg-secondary/40 p-3 rounded">
              <div className="text-xs text-muted-foreground">إجمالي القروض الممنوحة</div>
              <div className="text-xl font-bold text-[hsl(15_60%_45%)]">{fmtUSD(yearly.totals.loans)}</div>
            </div>
            <div className="bg-secondary/40 p-3 rounded">
              <div className="text-xs text-muted-foreground">إجمالي المسدد</div>
              <div className="text-xl font-bold text-[hsl(140_50%_30%)]">{fmtUSD(yearly.totals.payments)}</div>
            </div>
          </div>
          <div style={{ width: "100%", height: 340 }}>
            <ResponsiveContainer>
              <BarChart data={yearly.data} margin={{ top: 10, right: 20, bottom: 0, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e6ddd2" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} reversed />
                <YAxis tick={{ fontSize: 12 }} orientation="right" />
                <Tooltip />
                <Legend />
                <Bar dataKey="contributions" name="المساهمات" fill="hsl(160, 30%, 25%)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="loans" name="القروض" fill="hsl(15, 60%, 50%)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="payments" name="التسديدات" fill="hsl(140, 50%, 40%)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {summary && (
        <section className="bg-card border border-border rounded-xl p-6">
          <h2 className="text-2xl font-semibold font-heading mb-4">الملخص العام</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              ["إجمالي المساهمات", fmtUSD(summary.total_contributions)],
              ["إجمالي القروض", fmtUSD(summary.total_loaned)],
              ["إجمالي المسدد", fmtUSD(summary.total_repaid)],
              ["الرصيد المتاح", fmtUSD(summary.available_balance)],
              ["قروض غير مسددة", fmtUSD(summary.outstanding)],
              ["قروض نشطة", summary.loans_active],
              ["قروض منتهية", summary.loans_closed],
              ["متأخرون", summary.late_count],
            ].map(([k, v]) => (
              <div key={k} className="bg-secondary/40 p-4 rounded-lg">
                <div className="text-xs text-muted-foreground mb-1 uppercase tracking-wide">{k}</div>
                <div className="text-xl font-bold font-heading">{v}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="bg-card border border-border rounded-xl overflow-hidden">
        <h2 className="text-xl font-semibold font-heading p-6 pb-3">تقرير القروض</h2>
        <Table>
          <TableHeader><TableRow className="bg-secondary/50">
            <TableHead className="text-start">المقترض</TableHead>
            <TableHead className="text-start">المبلغ</TableHead>
            <TableHead className="text-start">القسط</TableHead>
            <TableHead className="text-start">المسدد</TableHead>
            <TableHead className="text-start">المتبقي</TableHead>
            <TableHead className="text-start">الحالة</TableHead>
            <TableHead className="text-start">بدء القرض</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {loans.map((l) => (
              <TableRow key={l.loan_id}>
                <TableCell className="font-medium">{l.borrower_name}</TableCell>
                <TableCell>{fmtUSD(l.total_amount)}</TableCell>
                <TableCell>{fmtUSD(l.monthly_installment)}</TableCell>
                <TableCell>{fmtUSD(l.paid_amount)}</TableCell>
                <TableCell>{fmtUSD(l.remaining_amount)}</TableCell>
                <TableCell>{l.status === "closed" ? "منتهي" : (l.is_late ? "متأخر" : "نشط")}</TableCell>
                <TableCell>{fmtDate(l.start_date)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>

      <section className="bg-card border border-border rounded-xl overflow-hidden">
        <h2 className="text-xl font-semibold font-heading p-6 pb-3">تقرير المساهمين</h2>
        <Table>
          <TableHeader><TableRow className="bg-secondary/50">
            <TableHead className="text-start">الاسم</TableHead>
            <TableHead className="text-start">الهاتف</TableHead>
            <TableHead className="text-start">إجمالي المساهمات</TableHead>
            <TableHead className="text-start">عدد العمليات</TableHead>
            <TableHead className="text-start">تاريخ الانضمام</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {contributors.map((c) => (
              <TableRow key={c.contributor_id}>
                <TableCell className="font-medium">{c.name}</TableCell>
                <TableCell>{c.phone || "-"}</TableCell>
                <TableCell>{fmtUSD(c.total_contributed)}</TableCell>
                <TableCell>{c.contributions?.length || 0}</TableCell>
                <TableCell>{fmtDate(c.join_date)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>

      {late.length > 0 && (
        <section className="bg-card border border-border rounded-xl overflow-hidden">
          <h2 className="text-xl font-semibold font-heading p-6 pb-3 text-destructive">المتأخرون</h2>
          <Table>
            <TableHeader><TableRow className="bg-secondary/50">
              <TableHead className="text-start">المقترض</TableHead>
              <TableHead className="text-start">المتأخر</TableHead>
              <TableHead className="text-start">المسدد</TableHead>
              <TableHead className="text-start">المتبقي</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {late.map((x) => (
                <TableRow key={x.loan_id}>
                  <TableCell className="font-medium">{x.borrower_name}</TableCell>
                  <TableCell className="font-bold text-destructive">{fmtUSD(x.late_amount)}</TableCell>
                  <TableCell>{fmtUSD(x.paid_amount)}</TableCell>
                  <TableCell>{fmtUSD(x.remaining_amount)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      )}
    </div>
  );
}
