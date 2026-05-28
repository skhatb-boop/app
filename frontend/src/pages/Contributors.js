import { useEffect, useState } from "react";
import { api, fmtUSD, fmtDate } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, PlusCircle, X, FileDown, Upload } from "lucide-react";
import * as XLSX from "xlsx";
import { exportContributorStatement } from "@/lib/statement";

export default function Contributors() {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [topupOpen, setTopupOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const [form, setForm] = useState({ name: "", phone: "", initial_amount: "", notes: "" });
  const [editForm, setEditForm] = useState({ name: "", phone: "", notes: "" });
  const [topup, setTopup] = useState({ amount: "", note: "" });
  const [entryEditOpen, setEntryEditOpen] = useState(false);
  const [editEntry, setEditEntry] = useState(null);

  const saveEntry = async (e) => {
    e.preventDefault();
    try {
      await api.patch(`/contributors/${selected.contributor_id}/contributions/${editEntry.id}`, {
        amount: parseFloat(editEntry.amount),
        note: editEntry.note,
        date: editEntry.date,
      });
      toast.success("تم تعديل المساهمة");
      setEntryEditOpen(false);
      const r = await api.get(`/contributors/${selected.contributor_id}`);
      setSelected(r.data);
      load();
    } catch (err) { toast.error(err.response?.data?.detail || "خطأ"); }
  };

  const load = async () => {
    const r = await api.get("/contributors");
    setItems(r.data);
  };
  useEffect(() => { load(); }, []);

  const [search, setSearch] = useState("");
  const filteredItems = items.filter((c) =>
    !search ||
    c.name?.toLowerCase().includes(search.toLowerCase()) ||
    (c.phone || "").includes(search)
  );

  const createContributor = async (e) => {
    e.preventDefault();
    if (!form.name || !form.initial_amount) return toast.error("الاسم والمبلغ مطلوبان");
    try {
      await api.post("/contributors", { ...form, initial_amount: parseFloat(form.initial_amount) });
      toast.success("تمت إضافة المساهم");
      setForm({ name: "", phone: "", initial_amount: "", notes: "" });
      setOpen(false);
      load();
    } catch (err) { toast.error(err.response?.data?.detail || "خطأ"); }
  };

  const updateContributor = async (e) => {
    e.preventDefault();
    try {
      await api.patch(`/contributors/${selected.contributor_id}`, editForm);
      toast.success("تم التحديث");
      setEditOpen(false);
      load();
    } catch (err) { toast.error(err.response?.data?.detail || "خطأ"); }
  };

  const addTopup = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/contributors/${selected.contributor_id}/contributions`, {
        amount: parseFloat(topup.amount), note: topup.note,
      });
      toast.success("تمت إضافة المساهمة");
      setTopup({ amount: "", note: "" });
      setTopupOpen(false);
      const r = await api.get(`/contributors/${selected.contributor_id}`);
      setSelected(r.data);
      load();
    } catch (err) { toast.error(err.response?.data?.detail || "خطأ"); }
  };

  const deleteContributor = async (cid) => {
    if (!window.confirm("حذف المساهم وكل مساهماته؟")) return;
    await api.delete(`/contributors/${cid}`);
    toast.success("تم الحذف");
    load();
  };

  const removeEntry = async (entryId) => {
    if (!window.confirm("حذف هذه المساهمة؟")) return;
    await api.delete(`/contributors/${selected.contributor_id}/contributions/${entryId}`);
    const r = await api.get(`/contributors/${selected.contributor_id}`);
    setSelected(r.data);
    load();
  };

  return (
    <div className="p-8 lg:p-10 space-y-6" data-testid="contributors-page">
      <header className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-4xl font-bold font-heading tracking-tight mb-2">المساهمون</h1>
          <p className="text-muted-foreground">إدارة المساهمين وإضافة المبالغ الجديدة</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button data-testid="btn-add-contributor"><Plus className="w-4 h-4 ms-2" />إضافة مساهم</Button>
          </DialogTrigger>          <DialogContent>
            <DialogHeader><DialogTitle>إضافة مساهم جديد</DialogTitle></DialogHeader>
            <form onSubmit={createContributor} className="space-y-4">
              <div>
                <Label>الاسم</Label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required data-testid="input-contributor-name" />
              </div>
              <div>
                <Label>الهاتف</Label>
                <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} data-testid="input-contributor-phone" />
              </div>
              <div>
                <Label>مبلغ المساهمة الأولي ($)</Label>
                <Input type="number" step="0.01" value={form.initial_amount}
                  onChange={(e) => setForm({ ...form, initial_amount: e.target.value })} required
                  data-testid="input-contributor-amount" />
              </div>
              <div>
                <Label>ملاحظات</Label>
                <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </div>
              <DialogFooter>
                <Button type="submit" data-testid="btn-submit-contributor">حفظ</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </header>

      <div className="flex gap-3 items-center">
        <Input placeholder="بحث بالاسم أو الهاتف..." value={search} onChange={(e)=>setSearch(e.target.value)} className="max-w-sm" data-testid="input-search-contributors" />
        <span className="text-sm text-muted-foreground">{filteredItems.length} / {items.length}</span>
        <label className="me-auto inline-flex items-center gap-2 px-4 py-2 border border-border rounded-md cursor-pointer hover:bg-secondary text-sm" data-testid="btn-import-contribs">
          <Upload className="w-4 h-4" /> استيراد من Excel
          <input type="file" accept=".xlsx,.xls,.xlsm,.csv" className="hidden" onChange={async (e) => {
            const file = e.target.files?.[0]; if (!file) return;
            const buf = await file.arrayBuffer();
            const wb = XLSX.read(buf, { type: "array" });
            const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
            try { const res = await api.post("/import/contributors", { rows }); toast.success(`تم استيراد ${res.data.imported} مساهم`); load(); }
            catch (err) { toast.error("فشل الاستيراد"); }
            e.target.value = "";
          }} />
        </label>
      </div>

      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-secondary/50">
              <TableHead className="text-start">الاسم</TableHead>
              <TableHead className="text-start">الهاتف</TableHead>
              <TableHead className="text-start">إجمالي المساهمات</TableHead>
              <TableHead className="text-start">عدد العمليات</TableHead>
              <TableHead className="text-start">تاريخ الانضمام</TableHead>
              <TableHead className="text-start">إجراءات</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredItems.length === 0 ? (
              <TableRow><TableCell colSpan={6} className="text-center py-12 text-muted-foreground">لا توجد نتائج</TableCell></TableRow>
            ) : filteredItems.map((c) => (
              <TableRow key={c.contributor_id} className="cursor-pointer hover:bg-secondary/30"
                onClick={() => { setSelected(c); setDetailOpen(true); }}
                data-testid={`row-contributor-${c.contributor_id}`}>
                <TableCell className="font-medium">{c.name}</TableCell>
                <TableCell>{c.phone || "-"}</TableCell>
                <TableCell className="font-semibold text-primary">{fmtUSD(c.total_contributed)}</TableCell>
                <TableCell>{c.contributions?.length || 0}</TableCell>
                <TableCell>{fmtDate(c.join_date)}</TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  <div className="flex gap-2">
                    <Button size="sm" variant="ghost" onClick={() => { setSelected(c); setEditForm({ name: c.name, phone: c.phone || "", notes: c.notes || "" }); setEditOpen(true); }} data-testid={`btn-edit-${c.contributor_id}`}>
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => { setSelected(c); setTopupOpen(true); }} data-testid={`btn-topup-${c.contributor_id}`}>
                      <PlusCircle className="w-4 h-4" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => deleteContributor(c.contributor_id)} className="text-destructive" data-testid={`btn-delete-${c.contributor_id}`}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Edit dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>تعديل بيانات المساهم</DialogTitle></DialogHeader>
          <form onSubmit={updateContributor} className="space-y-4">
            <div><Label>الاسم</Label><Input value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} /></div>
            <div><Label>الهاتف</Label><Input value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} /></div>
            <div><Label>ملاحظات</Label><Textarea value={editForm.notes} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} /></div>
            <DialogFooter><Button type="submit" data-testid="btn-save-edit-contributor">حفظ التعديل</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Topup */}
      <Dialog open={topupOpen} onOpenChange={setTopupOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>إضافة مبلغ جديد - {selected?.name}</DialogTitle></DialogHeader>
          <form onSubmit={addTopup} className="space-y-4">
            <div><Label>المبلغ ($)</Label><Input type="number" step="0.01" required value={topup.amount} onChange={(e) => setTopup({ ...topup, amount: e.target.value })} data-testid="input-topup-amount" /></div>
            <div><Label>ملاحظة</Label><Input value={topup.note} onChange={(e) => setTopup({ ...topup, note: e.target.value })} /></div>
            <DialogFooter><Button type="submit" data-testid="btn-submit-topup">إضافة</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Detail */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>تفاصيل المساهم - {selected?.name}</DialogTitle></DialogHeader>
          {selected && (
            <div className="space-y-3">
              <div className="flex justify-end">
                <Button variant="outline" size="sm" onClick={() => exportContributorStatement(selected)} data-testid="btn-export-contrib-statement">
                  <FileDown className="w-4 h-4 ms-2" /> تصدير كشف حساب
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div><span className="text-muted-foreground">الهاتف:</span> {selected.phone || "-"}</div>
                <div><span className="text-muted-foreground">تاريخ الانضمام:</span> {fmtDate(selected.join_date)}</div>
                <div className="col-span-2"><span className="text-muted-foreground">ملاحظات:</span> {selected.notes || "-"}</div>
              </div>
              <div className="border rounded-lg overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-secondary/50">
                      <TableHead className="text-start">التاريخ</TableHead>
                      <TableHead className="text-start">المبلغ</TableHead>
                      <TableHead className="text-start">الملاحظة</TableHead>
                      <TableHead></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {selected.contributions?.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell>{fmtDate(c.date)}</TableCell>
                        <TableCell className="font-medium">{fmtUSD(c.amount)}</TableCell>
                        <TableCell>{c.note || "-"}</TableCell>
                        <TableCell>
                          <div className="flex gap-1">
                            <Button size="sm" variant="ghost" onClick={() => { setEditEntry({ id: c.id, amount: c.amount, note: c.note || "", date: (c.date || "").slice(0, 10) }); setEntryEditOpen(true); }} data-testid={`btn-edit-entry-${c.id}`}>
                              <Pencil className="w-4 h-4" />
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => removeEntry(c.id)} className="text-destructive">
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
          )}
        </DialogContent>
      </Dialog>
      {/* Edit single contribution entry */}
      <Dialog open={entryEditOpen} onOpenChange={setEntryEditOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>تعديل المساهمة</DialogTitle></DialogHeader>
          {editEntry && (
            <form onSubmit={saveEntry} className="space-y-4">
              <div><Label>المبلغ ($)</Label>
                <Input type="number" step="0.01" required value={editEntry.amount}
                  onChange={(e) => setEditEntry({ ...editEntry, amount: e.target.value })}
                  data-testid="input-edit-entry-amount" />
              </div>
              <div><Label>التاريخ</Label>
                <Input type="date" value={editEntry.date}
                  onChange={(e) => setEditEntry({ ...editEntry, date: e.target.value })} />
              </div>
              <div><Label>ملاحظة</Label>
                <Input value={editEntry.note}
                  onChange={(e) => setEditEntry({ ...editEntry, note: e.target.value })} />
              </div>
              <DialogFooter><Button type="submit" data-testid="btn-save-entry">حفظ</Button></DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
