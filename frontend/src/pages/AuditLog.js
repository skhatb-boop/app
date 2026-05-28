import { useEffect, useState } from "react";
import { api, fmtDate } from "@/lib/api";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { History, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";

const ACTION_LABEL = {
  create: "إنشاء",
  update: "تعديل",
  delete: "حذف",
  contribution_add: "إضافة مساهمة",
  contribution_edit: "تعديل مساهمة",
  contribution_delete: "حذف مساهمة",
  payment_add: "إضافة دفعة",
  payment_edit: "تعديل دفعة",
  payment_delete: "حذف دفعة",
};

const ACTION_COLOR = {
  create: "bg-[hsl(140_50%_40%)] text-white",
  update: "bg-[hsl(40_70%_50%)] text-white",
  delete: "bg-destructive text-destructive-foreground",
};

export default function AuditLog() {
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    api.get("/audit?limit=500").then((r) => setItems(r.data)).catch(() => {});
  }, []);

  const filtered = filter === "all" ? items : items.filter((x) => x.entity === filter);

  return (
    <div className="p-8 lg:p-10 space-y-6" data-testid="audit-page">
      <header>
        <h1 className="text-4xl font-bold font-heading tracking-tight mb-2 flex items-center gap-3">
          <History className="w-9 h-9 text-primary" /> سجل التعديلات
        </h1>
        <p className="text-muted-foreground">سجل كامل لكل العمليات: من قام بها ومتى وعلى ماذا</p>
      </header>

      <div className="flex gap-2 items-center flex-wrap">
        {["all", "contributor", "loan"].map((f) => (
          <button key={f} onClick={() => setFilter(f)}
            className={`px-4 py-1.5 rounded-md text-sm border transition ${filter === f ? "bg-primary text-primary-foreground border-primary" : "border-border hover:bg-secondary"}`}
            data-testid={`filter-${f}`}>
            {f === "all" ? "الكل" : f === "contributor" ? "المساهمون" : "القروض"}
          </button>
        ))}
        <Button variant="outline" size="sm" className="me-auto" onClick={async()=>{
          const res = await api.get("/audit/export/excel", { responseType: "blob" });
          const u = URL.createObjectURL(new Blob([res.data]));
          const a = document.createElement("a"); a.href=u; a.download="audit-log.xlsx"; a.click(); URL.revokeObjectURL(u);
        }} data-testid="btn-audit-excel">
          <FileSpreadsheet className="w-4 h-4 ms-2" /> تصدير Excel
        </Button>
      </div>

      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-secondary/50">
              <TableHead className="text-start">التاريخ والوقت</TableHead>
              <TableHead className="text-start">المستخدم</TableHead>
              <TableHead className="text-start">النوع</TableHead>
              <TableHead className="text-start">الكيان</TableHead>
              <TableHead className="text-start">المعرّف</TableHead>
              <TableHead className="text-start">التفاصيل</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow><TableCell colSpan={6} className="text-center py-12 text-muted-foreground">لا توجد عمليات مسجلة</TableCell></TableRow>
            ) : filtered.map((x) => (
              <TableRow key={x.id} data-testid={`audit-row-${x.id}`}>
                <TableCell className="whitespace-nowrap">{new Date(x.timestamp).toLocaleString("ar-EG")}</TableCell>
                <TableCell className="font-medium">{x.user_name || x.user_email}</TableCell>
                <TableCell>
                  <Badge className={ACTION_COLOR[x.action] || "bg-secondary text-secondary-foreground"}>
                    {ACTION_LABEL[x.action] || x.action}
                  </Badge>
                </TableCell>
                <TableCell>{x.entity === "contributor" ? "مساهم" : "قرض"}</TableCell>
                <TableCell className="text-xs text-muted-foreground">{x.entity_id}</TableCell>
                <TableCell className="text-xs text-muted-foreground max-w-md truncate">
                  {Object.entries(x.details || {}).map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`).join(" • ") || "-"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
