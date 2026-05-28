import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card } from "@/components/ui/card";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { UserPlus, Trash2, Download, ShieldCheck } from "lucide-react";

export default function Users() {
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState({ email: "", password: "", name: "", is_admin: false });

  const load = () => api.get("/users").then((r) => setUsers(r.data)).catch(() => toast.error("صلاحيات مسؤول مطلوبة"));
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.post("/users", form);
      toast.success("تم إنشاء المستخدم");
      setForm({ email: "", password: "", name: "", is_admin: false });
      load();
    } catch (err) { toast.error(err.response?.data?.detail || "خطأ"); }
  };

  const remove = async (uid) => {
    if (!window.confirm("حذف هذا المستخدم؟")) return;
    try { await api.delete(`/users/${uid}`); toast.success("تم الحذف"); load(); }
    catch (err) { toast.error(err.response?.data?.detail || "خطأ"); }
  };

  const downloadBackup = async () => {
    try {
      const res = await api.get("/backup");
      const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = `khatib-fund-backup-${new Date().toISOString().slice(0,10)}.json`; a.click();
      URL.revokeObjectURL(url);
      toast.success("تم تنزيل النسخة الاحتياطية");
    } catch { toast.error("صلاحيات مسؤول مطلوبة"); }
  };

  return (
    <div className="p-8 lg:p-10 space-y-6" data-testid="users-page">
      <header className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-4xl font-bold font-heading tracking-tight mb-2 flex items-center gap-3">
            <ShieldCheck className="w-9 h-9 text-primary" /> المستخدمون والإعدادات
          </h1>
          <p className="text-muted-foreground">إدارة حسابات المستخدمين وتنزيل النسخ الاحتياطية</p>
        </div>
        <Button variant="outline" onClick={downloadBackup} data-testid="btn-backup">
          <Download className="w-4 h-4 ms-2" /> تنزيل نسخة احتياطية كاملة
        </Button>
      </header>

      <Card className="p-6 bg-secondary/30">
        <h2 className="text-lg font-semibold mb-2">رابط عرض عام للوحة الرئيسية</h2>
        <p className="text-sm text-muted-foreground mb-3">شارك هذا الرابط مع الأعضاء لعرض إحصائيات الصندوق بدون تسجيل دخول:</p>
        <div className="flex gap-2">
          <Input value={`${window.location.origin}/public`} readOnly className="font-mono text-sm" data-testid="public-link" />
          <Button onClick={()=>{navigator.clipboard.writeText(`${window.location.origin}/public`);toast.success("تم نسخ الرابط");}}>نسخ</Button>
          <Button variant="outline" onClick={()=>window.open(`${window.location.origin}/public`,"_blank")}>فتح</Button>
        </div>
      </Card>

      <Card className="p-6">
        <h2 className="text-xl font-semibold font-heading mb-4 flex items-center gap-2">
          <UserPlus className="w-5 h-5" /> إضافة مستخدم جديد
        </h2>
        <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div><Label>الاسم</Label><Input value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})} data-testid="input-user-name" /></div>
          <div><Label>البريد الإلكتروني</Label><Input type="email" required value={form.email} onChange={(e)=>setForm({...form,email:e.target.value})} data-testid="input-user-email" /></div>
          <div><Label>كلمة المرور</Label><Input type="password" required minLength={6} value={form.password} onChange={(e)=>setForm({...form,password:e.target.value})} data-testid="input-user-password" /></div>
          <div className="flex items-center gap-3 mt-6">
            <Label className="whitespace-nowrap">الصلاحية:</Label>
            <select value={form.role || (form.is_admin?"admin":"viewer")} onChange={(e)=>setForm({...form,role:e.target.value,is_admin:e.target.value==="admin"})} className="border border-border rounded-md px-3 py-2 bg-background flex-1" data-testid="select-role">
              <option value="viewer">مشاهد فقط</option>
              <option value="editor">محرر</option>
              <option value="admin">مسؤول</option>
            </select>
          </div>
          <div className="md:col-span-2"><Button type="submit" data-testid="btn-create-user">إنشاء المستخدم</Button></div>
        </form>
      </Card>

      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-secondary/50">
              <TableHead className="text-start">الاسم</TableHead>
              <TableHead className="text-start">البريد</TableHead>
              <TableHead className="text-start">الصلاحية</TableHead>
              <TableHead className="text-start">إجراءات</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u) => (
              <TableRow key={u.user_id}>
                <TableCell className="font-medium">{u.name}</TableCell>
                <TableCell>{u.email}</TableCell>
                <TableCell>{u.role === "admin" || u.is_admin ? <Badge className="bg-primary text-primary-foreground">مسؤول</Badge> : u.role === "editor" ? <Badge className="bg-[hsl(15_60%_50%)] text-white">محرر</Badge> : <Badge variant="secondary">مشاهد</Badge>}</TableCell>
                <TableCell>
                  <Button size="sm" variant="ghost" className="text-destructive" onClick={()=>remove(u.user_id)} data-testid={`btn-del-user-${u.user_id}`}>
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
