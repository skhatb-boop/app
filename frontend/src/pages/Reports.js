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
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text("Loan Fund Report", 14, 18);
    doc.setFontSize(10);
    doc.text(new Date().toLocaleString("en-US"), 14, 25);

    if (summary) {
      autoTable(doc, {
        startY: 32,
        head: [["Metric", "Value (USD)"]],
        body: [
          ["Total Contributions", summary.total_contributions.toFixed(2)],
          ["Total Loaned", summary.total_loaned.toFixed(2)],
          ["Total Repaid", summary.total_repaid.toFixed(2)],
          ["Outstanding", summary.outstanding.toFixed(2)],
          ["Available Balance", summary.available_balance.toFixed(2)],
          ["Active Loans", String(summary.loans_active)],
          ["Closed Loans", String(summary.loans_closed)],
          ["Late Payers", String(summary.late_count)],
        ],
      });
    }

    autoTable(doc, {
      head: [["Borrower", "Total", "Paid", "Remaining", "Status"]],
      body: loans.map((l) => [
        l.borrower_name,
        l.total_amount.toFixed(2),
        l.paid_amount.toFixed(2),
        l.remaining_amount.toFixed(2),
        l.status,
      ]),
    });

    doc.save("fund-report.pdf");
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
