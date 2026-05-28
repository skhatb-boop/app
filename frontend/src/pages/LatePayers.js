import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle } from "lucide-react";

export default function LatePayers() {
  const [items, setItems] = useState([]);

  useEffect(() => {
    api.get("/reports/late").then((r) => setItems(r.data)).catch(() => {});
  }, []);

  return (
    <div className="p-8 lg:p-10 space-y-6" data-testid="late-page">
      <header>
        <h1 className="text-4xl font-bold font-heading tracking-tight mb-2 flex items-center gap-3">
          <AlertTriangle className="w-9 h-9 text-destructive" />
          المتأخرون عن السداد
        </h1>
        <p className="text-muted-foreground">المقترضون الذين لم يسجلوا أي دفعة هذا الشهر</p>
      </header>

      <div className="kpi-card max-w-sm">
        <div className="text-sm text-muted-foreground mb-1">عدد المتأخرين</div>
        <div className="text-4xl font-bold font-heading text-destructive">{items.length}</div>
      </div>

      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-secondary/50">
              <TableHead className="text-start">#</TableHead>
              <TableHead className="text-start">الاسم</TableHead>
              <TableHead className="text-start">الهاتف</TableHead>
              <TableHead className="text-start">الحالة</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 ? (
              <TableRow><TableCell colSpan={4} className="text-center py-12 text-muted-foreground">لا يوجد متأخرون - أحسنت!</TableCell></TableRow>
            ) : items.map((x, i) => (
              <TableRow key={x.loan_id} data-testid={`row-late-${x.loan_id}`}>
                <TableCell className="text-muted-foreground">{i + 1}</TableCell>
                <TableCell className="font-medium text-lg">{x.borrower_name}</TableCell>
                <TableCell>{x.phone || "-"}</TableCell>
                <TableCell><Badge variant="destructive">متأخر</Badge></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
