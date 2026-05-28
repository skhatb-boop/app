import { useEffect, useState } from "react";
import axios from "axios";
import { Wallet, BadgeDollarSign, HandCoins, TrendingUp, Users, Clock, CheckCircle2, AlertTriangle } from "lucide-react";

const fmtUSD = (n) => `${Number(n||0).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})} $`;
const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const KPI = ({ icon: Icon, label, value }) => (
  <div className="bg-card border border-border rounded-xl p-6">
    <div className="flex items-start justify-between mb-3">
      <span className="text-sm text-muted-foreground uppercase tracking-wide font-medium">{label}</span>
      <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center"><Icon className="w-5 h-5" /></div>
    </div>
    <div className="text-3xl font-bold font-heading">{value}</div>
  </div>
);

export default function PublicDashboard() {
  const [s, setS] = useState(null);
  useEffect(() => { axios.get(`${API}/public/summary`).then((r)=>setS(r.data)); }, []);
  return (
    <div className="min-h-screen bg-background p-8 lg:p-12" dir="rtl">
      <header className="max-w-6xl mx-auto mb-8 text-center">
        <div className="inline-flex items-center gap-3 mb-4">
          <div className="w-14 h-14 rounded-xl bg-primary text-primary-foreground flex items-center justify-center"><Wallet className="w-7 h-7" /></div>
        </div>
        <h1 className="text-4xl lg:text-5xl font-bold font-heading text-primary mb-2">صندوق الخطيب للقروض المستردة</h1>
        <p className="text-muted-foreground">تأسس عام 2024 • قروض بدون فوائد لخدمة الأعضاء</p>
        <div className="mt-3 inline-block px-3 py-1 bg-secondary text-xs rounded-full text-muted-foreground">عرض عام • تحديث مباشر</div>
      </header>
      {!s ? <div className="text-center text-muted-foreground">جاري التحميل...</div> : (
        <div className="max-w-6xl mx-auto space-y-6">
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <KPI icon={Wallet} label="الرصيد المتاح" value={fmtUSD(s.available_balance)} />
            <KPI icon={BadgeDollarSign} label="إجمالي المساهمات" value={fmtUSD(s.total_contributions)} />
            <KPI icon={HandCoins} label="إجمالي القروض" value={fmtUSD(s.total_loaned)} />
            <KPI icon={TrendingUp} label="إجمالي المسدد" value={fmtUSD(s.total_repaid)} />
          </section>
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <KPI icon={Users} label="عدد المساهمين" value={s.contributors_count} />
            <KPI icon={Clock} label="قروض نشطة" value={s.loans_active} />
            <KPI icon={CheckCircle2} label="قروض منتهية" value={s.loans_closed} />
            <KPI icon={AlertTriangle} label="متأخرون" value={s.late_count} />
          </section>
        </div>
      )}
      <footer className="max-w-6xl mx-auto mt-10 text-center text-sm text-muted-foreground border-t border-border pt-6">
        تصميم وتطوير: <span className="font-bold text-primary">سليمان خطيب</span> © 2024
      </footer>
    </div>
  );
}
