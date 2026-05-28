import { useEffect, useState } from "react";
import { api, fmtUSD } from "@/lib/api";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle } from "lucide-react";

export default function LatePayers() {
  const [items, setItems] = useState([]);

  useEffect(() => {
    api.get("/reports/late").then((r) => setItems(r.data)).catch(() => {});
  }, []);

  const totalLate = items.reduce((s, x) => s + (x.late_amount || 0), 0);

  return (
    <div className="p-8 lg:p-10 space-y-6" data-testid="late-page">
      <header>
        <h1 className="text-4xl font-bold font-heading tracking-tight mb-2 flex items-center gap-3">
          <AlertTriangle className="w-9 h-9 text-destructive" />
          المتأخرون عن السداد
        </h1>
        <p className="text-muted-foreground">قائمة بالمقترضين الذين عليهم متأخرات حالياً</p>
      </header>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="kpi-card"><div className="text-sm text-muted-foreground mb-1">عدد المتأخرين</div><div className="text-3xl font-bold font-heading text-destructive">{items.length}</div></div>
        <div className="kpi-card"><div className="text-sm text-muted-foreground mb-1">إجمالي المتأخرات</div><div className="text-3xl font-bold font-heading text-destructive">{fmtUSD(totalLate)}</div></div>
      </div>

      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-secondary/50">
              <TableHead className="text-start">المقترض</TableHead>
              <TableHead className="text-start">الهاتف</TableHead>
              <TableHead className="text-start">القسط الشهري</TableHead>
              <TableHead className="text-start">المتوقع تسديده</TableHead>
              <TableHead className="text-start">المسدد فعلياً</TableHead>
              <TableHead className="text-start">المتأخر</TableHead>
              <TableHead className="text-start">الحالة</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 ? (
              <TableRow><TableCell colSpan={7} className="text-center py-12 text-muted-foreground">لا يوجد متأخرون - أحسنت!</TableCell></TableRow>
            ) : items.map((x) => (
              <TableRow key={x.loan_id} data-testid={`row-late-${x.loan_id}`}>
                <TableCell className="font-medium">{x.borrower_name}</TableCell>
                <TableCell>{x.phone || "-"}</TableCell>
                <TableCell>{fmtUSD(x.monthly_installment)}</TableCell>
                <TableCell>{fmtUSD(x.expected_paid)}</TableCell>
                <TableCell>{fmtUSD(x.paid_amount)}</TableCell>
                <TableCell className="font-bold text-destructive">{fmtUSD(x.late_amount)}</TableCell>
                <TableCell><Badge variant="destructive">متأخر</Badge></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
