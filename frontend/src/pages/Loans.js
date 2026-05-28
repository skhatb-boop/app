import { useEffect, useState } from "react";
import { api, fmtUSD, fmtDate } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, DollarSign, X, FileDown, Upload } from "lucide-react";
import * as XLSX from "xlsx";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { exportLoanStatement } from "@/lib/statement";

export default function Loans() {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [selected, setSelected] = useState(null);

  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({ borrower_name: "", phone: "", total_amount: "", monthly_installment: "", start_date: today, notes: "", contributor_id: "", already_paid: "" });
  const [contributors, setContributors] = useState([]);
  const [editForm, setEditForm] = useState({});
  const [payment, setPayment] = useState({ amount: "", note: "" });
  const [payEditOpen, setPayEditOpen] = useState(false);
  const [editPay, setEditPay] = useState(null);

  const saveEditPay = async (e) => {
    e.preventDefault();
    try {
      await api.patch(`/loans/${selected.loan_id}/payments/${editPay.id}`, {
        amount: parseFloat(editPay.amount),
        note: editPay.note,
        date: editPay.date,
      });
      toast.success("تم تعديل الدفعة");
      setPayEditOpen(false);
      const r = await api.get(`/loans/${selected.loan_id}`);
      setSelected(r.data);
      load();
    } catch (err) { toast.error(err.response?.data?.detail || "خطأ"); }
  };

  const load = async () => {
    const r = await api.get("/loans");
    setItems(r.data);
  };
  useEffect(() => {
    load();
    api.get("/contributors").then((r) => setContributors(r.data)).catch(() => {});
  }, []);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const filteredLoans = items.filter((l) => {
    const q = search.toLowerCase();
    const matchQ = !q || l.borrower_name?.toLowerCase().includes(q) || (l.phone||"").includes(search) || (l.contributor_name||"").toLowerCase().includes(q);
    const matchS = statusFilter === "all" || (statusFilter === "late" ? l.is_late : statusFilter === "closed" ? l.status === "closed" : (l.status === "active" && !l.is_late));
    return matchQ && matchS;
  });

  const create = async (e) => {
    e.preventDefault();
    if (!form.borrower_name || !form.total_amount || !form.monthly_installment) return toast.error("املأ الحقول المطلوبة");
    try {
      await api.post("/loans", {
        ...form,
        total_amount: parseFloat(form.total_amount),
        monthly_installment: parseFloat(form.monthly_installment),
        already_paid: parseFloat(form.already_paid || 0),
        contributor_id: form.contributor_id || null,
      });
      toast.success("تمت إضافة القرض");
      setForm({ borrower_name: "", phone: "", total_amount: "", monthly_installment: "", start_date: today, notes: "", contributor_id: "", already_paid: "" });
      setOpen(false);
      load();
    } catch (err) { toast.error(err.response?.data?.detail || "خطأ"); }
  };

  const update = async (e) => {
    e.preventDefault();
    const payload = { ...editForm };
    if (payload.total_amount !== undefined) payload.total_amount = parseFloat(payload.total_amount);
    if (payload.monthly_installment !== undefined) payload.monthly_installment = parseFloat(payload.monthly_installment);
    await api.patch(`/loans/${selected.loan_id}`, payload);
    toast.success("تم التحديث");
    setEditOpen(false);
    load();
  };

  const pay = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/loans/${selected.loan_id}/payments`, {
        loan_id: selected.loan_id,
        amount: parseFloat(payment.amount),
        note: payment.note,
      });
      toast.success("تم تسجيل الدفعة");
      setPayment({ amount: "", note: "" });
      setPayOpen(false);
      const r = await api.get(`/loans/${selected.loan_id}`);
      setSelected(r.data);
      load();
    } catch (err) { toast.error(err.response?.data?.detail || "خطأ"); }
  };

  const remove = async (id) => {
    if (!window.confirm("حذف هذا القرض؟")) return;
    await api.delete(`/loans/${id}`);
    toast.success("تم الحذف");
    load();
  };

  const removePay = async (pid) => {
    if (!window.confirm("حذف هذه الدفعة؟")) return;
    await api.delete(`/loans/${selected.loan_id}/payments/${pid}`);
    const r = await api.get(`/loans/${selected.loan_id}`);
    setSelected(r.data);
    load();
  };

  return (
    <div className="p-8 lg:p-10 space-y-6" data-testid="loans-page">
      <header className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-4xl font-bold font-heading tracking-tight mb-2">القروض</h1>
          <p className="text-muted-foreground">إدارة القروض وتسجيل التسديدات الشهرية</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button data-testid="btn-add-loan"><Plus className="w-4 h-4 ms-2" />قرض جديد</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>إضافة قرض جديد</DialogTitle></DialogHeader>
            <form onSubmit={create} className="space-y-4">
              <div><Label>اسم المقترض</Label>
                <Input value={form.borrower_name} onChange={(e) => setForm({ ...form, borrower_name: e.target.value })} required data-testid="input-loan-borrower" />
              </div>
              <div><Label>ربط بمساهم (اختياري)</Label>
                <Select value={form.contributor_id || "none"} onValueChange={(v) => {
                  if (v === "none") return setForm({ ...form, contributor_id: "" });
                  const c = contributors.find((x) => x.contributor_id === v);
                  setForm({ ...form, contributor_id: v, borrower_name: c?.name || form.borrower_name, phone: c?.phone || form.phone });
                }}>
                  <SelectTrigger data-testid="select-contributor"><SelectValue placeholder="غير مرتبط بمساهم" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">غير مرتبط</SelectItem>
                    {contributors.map((c) => (<SelectItem key={c.contributor_id} value={c.contributor_id}>{c.name}</SelectItem>))}
                  </SelectContent>
                </Select>
              </div>
              <div><Label>الهاتف</Label>
                <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>المبلغ الكلي ($) - اختياري</Label>
                  <Input type="number" step="0.01" value={form.total_amount} onChange={(e) => setForm({ ...form, total_amount: e.target.value })} data-testid="input-loan-total" />
                </div>
                <div><Label>القسط الشهري ($) - اختياري</Label>
                  <Input type="number" step="0.01" value={form.monthly_installment} onChange={(e) => setForm({ ...form, monthly_installment: e.target.value })} placeholder="اتركه فارغاً للسداد المرن" data-testid="input-loan-installment" />
                </div>
              </div>
              <div><Label>تاريخ بدء القرض - اختياري</Label>
                <Input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} data-testid="input-loan-startdate" />
              </div>
              <div><Label>المسدد سابقاً ($) - للقروض القديمة فقط</Label>
                <Input type="number" step="0.01" value={form.already_paid} onChange={(e) => setForm({ ...form, already_paid: e.target.value })} placeholder="اتركه فارغاً للقروض الجديدة" data-testid="input-loan-already-paid" />
                {form.total_amount && form.already_paid && (
                  <div className="text-xs text-muted-foreground mt-1">المتبقي: <span className="font-bold text-primary">{(parseFloat(form.total_amount) - parseFloat(form.already_paid || 0)).toFixed(2)} $</span></div>
                )}
              </div>
              <div><Label>ملاحظات</Label>
                <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </div>
              <DialogFooter><Button type="submit" data-testid="btn-submit-loan">حفظ القرض</Button></DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </header>

      <div className="flex flex-wrap gap-3 items-center">
        <Input placeholder="بحث بالاسم أو الهاتف..." value={search} onChange={(e)=>setSearch(e.target.value)} className="max-w-sm" data-testid="input-search-loans" />
        <div className="flex gap-1">
          {[["all","الكل"],["active","نشط"],["late","متأخر"],["closed","منتهي"]].map(([v,l])=>(
            <button key={v} onClick={()=>setStatusFilter(v)} className={`px-3 py-1.5 rounded-md text-sm border ${statusFilter===v?"bg-primary text-primary-foreground border-primary":"border-border hover:bg-secondary"}`} data-testid={`filter-loan-${v}`}>{l}</button>
          ))}
        </div>
        <span className="text-sm text-muted-foreground">{filteredLoans.length} / {items.length}</span>
        <label className="me-auto inline-flex items-center gap-2 px-4 py-2 border border-border rounded-md cursor-pointer hover:bg-secondary text-sm" data-testid="btn-import-loans">
          <Upload className="w-4 h-4" /> استيراد من Excel
          <input type="file" accept=".xlsx,.xls,.xlsm,.csv" className="hidden" onChange={async (e) => {
            const file = e.target.files?.[0]; if (!file) return;
            const buf = await file.arrayBuffer();
            const wb = XLSX.read(buf, { type: "array" });
            const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
            try { const res = await api.post("/import/loans", { rows }); toast.success(`تم استيراد ${res.data.imported} قرض`); load(); }
            catch (err) { toast.error("فشل الاستيراد"); }
            e.target.value = "";
          }} />
        </label>
      </div>

      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-secondary/50">
              <TableHead className="text-start">المقترض</TableHead>
              <TableHead className="text-start">المبلغ الكلي</TableHead>
              <TableHead className="text-start">القسط</TableHead>
              <TableHead className="text-start">المسدد</TableHead>
              <TableHead className="text-start">المتبقي</TableHead>
              <TableHead className="text-start">التقدم</TableHead>
              <TableHead className="text-start">الحالة</TableHead>
              <TableHead className="text-start">إجراءات</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 ? (
              <TableRow><TableCell colSpan={8} className="text-center py-12 text-muted-foreground">لا توجد قروض بعد</TableCell></TableRow>
            ) : filteredLoans.length === 0 ? (
              <TableRow><TableCell colSpan={8} className="text-center py-12 text-muted-foreground">لا توجد نتائج مطابقة</TableCell></TableRow>
            ) : filteredLoans.map((l) => {
              const pct = l.total_amount > 0 ? (l.paid_amount / l.total_amount) * 100 : 0;
              return (
                <TableRow key={l.loan_id} className="cursor-pointer hover:bg-secondary/30"
                  onClick={() => { setSelected(l); setDetailOpen(true); }}
                  data-testid={`row-loan-${l.loan_id}`}>
                  <TableCell className="font-medium">
                    {l.borrower_name}
                    {l.contributor_name && <div className="text-xs text-muted-foreground">مساهم: {l.contributor_name}</div>}
                  </TableCell>
                  <TableCell>{fmtUSD(l.total_amount)}</TableCell>
                  <TableCell>{fmtUSD(l.monthly_installment)}</TableCell>
                  <TableCell className="text-[hsl(140_50%_30%)]">{fmtUSD(l.paid_amount)}</TableCell>
                  <TableCell className="font-semibold">{fmtUSD(l.remaining_amount)}</TableCell>
                  <TableCell className="w-32"><Progress value={pct} className="h-2" /></TableCell>
                  <TableCell>
                    {l.status === "closed" ? (
                      <Badge className="bg-[hsl(140_50%_40%)] text-white">منتهي</Badge>
                    ) : l.is_late ? (
                      <Badge variant="destructive">متأخر</Badge>
                    ) : (
                      <Badge variant="secondary">نشط</Badge>
                    )}
                  </TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <div className="flex gap-1">
                      <Button size="sm" variant="ghost" onClick={() => { setSelected(l); setPayOpen(true); }} data-testid={`btn-pay-${l.loan_id}`}>
                        <DollarSign className="w-4 h-4" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => { setSelected(l); setEditForm({ borrower_name: l.borrower_name, phone: l.phone, total_amount: l.total_amount, monthly_installment: l.monthly_installment, start_date: (l.start_date || "").slice(0, 10), notes: l.notes }); setEditOpen(true); }} data-testid={`btn-edit-loan-${l.loan_id}`}>
                        <Pencil className="w-4 h-4" />
                      </Button>
                      <Button size="sm" variant="ghost" className="text-destructive" onClick={() => remove(l.loan_id)} data-testid={`btn-del-loan-${l.loan_id}`}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* Edit dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>تعديل القرض</DialogTitle></DialogHeader>
          <form onSubmit={update} className="space-y-4">
            <div><Label>اسم المقترض</Label><Input value={editForm.borrower_name || ""} onChange={(e) => setEditForm({ ...editForm, borrower_name: e.target.value })} /></div>
            <div><Label>الهاتف</Label><Input value={editForm.phone || ""} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>المبلغ الكلي</Label><Input type="number" step="0.01" value={editForm.total_amount || ""} onChange={(e) => setEditForm({ ...editForm, total_amount: e.target.value })} /></div>
              <div><Label>القسط الشهري</Label><Input type="number" step="0.01" value={editForm.monthly_installment || ""} onChange={(e) => setEditForm({ ...editForm, monthly_installment: e.target.value })} /></div>
            </div>
            <div><Label>تاريخ البدء</Label><Input type="date" value={editForm.start_date || ""} onChange={(e) => setEditForm({ ...editForm, start_date: e.target.value })} /></div>
            <div><Label>ملاحظات</Label><Textarea value={editForm.notes || ""} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} /></div>
            <DialogFooter><Button type="submit" data-testid="btn-save-edit-loan">حفظ التعديل</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Payment dialog */}
      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>تسجيل دفعة - {selected?.borrower_name}</DialogTitle></DialogHeader>
          <form onSubmit={pay} className="space-y-4">
            <div className="text-sm text-muted-foreground bg-secondary/50 p-3 rounded-md">
              القسط الشهري: <span className="font-semibold text-primary">{fmtUSD(selected?.monthly_installment)}</span>
              {" • "}
              المتبقي: <span className="font-semibold">{fmtUSD(selected?.remaining_amount)}</span>
            </div>
            <div><Label>المبلغ ($)</Label>
              <Input type="number" step="0.01" required value={payment.amount} onChange={(e) => setPayment({ ...payment, amount: e.target.value })} data-testid="input-payment-amount" />
            </div>
            <div><Label>ملاحظة</Label>
              <Input value={payment.note} onChange={(e) => setPayment({ ...payment, note: e.target.value })} />
            </div>
            <DialogFooter><Button type="submit" data-testid="btn-submit-payment">تسجيل الدفعة</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Detail */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>تفاصيل القرض - {selected?.borrower_name}</DialogTitle></DialogHeader>
          {selected && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <Button variant="outline" size="sm" onClick={() => exportLoanStatement(selected)} data-testid="btn-export-loan-statement">
                  <FileDown className="w-4 h-4 ms-2" /> تصدير كشف حساب القرض
                </Button>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
                <div className="bg-secondary/40 p-3 rounded"><div className="text-muted-foreground text-xs">المبلغ الكلي</div><div className="font-bold">{fmtUSD(selected.total_amount)}</div></div>
                <div className="bg-secondary/40 p-3 rounded"><div className="text-muted-foreground text-xs">المسدد</div><div className="font-bold text-[hsl(140_50%_30%)]">{fmtUSD(selected.paid_amount)}</div></div>
                <div className="bg-secondary/40 p-3 rounded"><div className="text-muted-foreground text-xs">المتبقي</div><div className="font-bold">{fmtUSD(selected.remaining_amount)}</div></div>
                <div className="bg-secondary/40 p-3 rounded"><div className="text-muted-foreground text-xs">القسط الشهري</div><div className="font-bold">{fmtUSD(selected.monthly_installment)}</div></div>
                <div className="bg-secondary/40 p-3 rounded"><div className="text-muted-foreground text-xs">عدد الأقساط</div><div className="font-bold">{selected.total_months}</div></div>
                <div className="bg-secondary/40 p-3 rounded"><div className="text-muted-foreground text-xs">أشهر منذ البدء</div><div className="font-bold">{selected.months_elapsed}</div></div>
              </div>
              <div>
                <h3 className="font-semibold mb-2">سجل الدفعات</h3>
                <div className="border rounded-lg overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-secondary/50">
                        <TableHead className="text-start">التاريخ</TableHead>
                        <TableHead className="text-start">المبلغ</TableHead>
                        <TableHead className="text-start">ملاحظة</TableHead>
                        <TableHead></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(selected.payments || []).length === 0 ? (
                        <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-6">لا دفعات</TableCell></TableRow>
                      ) : selected.payments.map((p) => (
                        <TableRow key={p.id}>
                          <TableCell>{fmtDate(p.date)}</TableCell>
                          <TableCell className="font-medium">{fmtUSD(p.amount)}</TableCell>
                          <TableCell>{p.note || "-"}</TableCell>
                          <TableCell>
                            <div className="flex gap-1">
                              <Button size="sm" variant="ghost" onClick={() => { setEditPay({ id: p.id, amount: p.amount, note: p.note || "", date: (p.date || "").slice(0, 10) }); setPayEditOpen(true); }} data-testid={`btn-edit-pay-${p.id}`}>
                                <Pencil className="w-4 h-4" />
                              </Button>
                              <Button size="sm" variant="ghost" className="text-destructive" onClick={() => removePay(p.id)}>
                                <X className="w-4 h-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      {/* Edit payment entry */}
      <Dialog open={payEditOpen} onOpenChange={setPayEditOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>تعديل الدفعة</DialogTitle></DialogHeader>
          {editPay && (
            <form onSubmit={saveEditPay} className="space-y-4">
              <div><Label>المبلغ ($)</Label>
                <Input type="number" step="0.01" required value={editPay.amount}
                  onChange={(e) => setEditPay({ ...editPay, amount: e.target.value })}
                  data-testid="input-edit-pay-amount" />
              </div>
              <div><Label>التاريخ</Label>
                <Input type="date" value={editPay.date}
                  onChange={(e) => setEditPay({ ...editPay, date: e.target.value })} />
              </div>
              <div><Label>ملاحظة</Label>
                <Input value={editPay.note}
                  onChange={(e) => setEditPay({ ...editPay, note: e.target.value })} />
              </div>
              <DialogFooter><Button type="submit" data-testid="btn-save-edit-pay">حفظ</Button></DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
