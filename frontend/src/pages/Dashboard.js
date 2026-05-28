import { useEffect, useState } from "react";
import { api, fmtUSD } from "@/lib/api";
import { Wallet, TrendingUp, HandCoins, CheckCircle2, Clock, AlertTriangle, Users, BadgeDollarSign } from "lucide-react";

const KPI = ({ icon: Icon, label, value, tone = "primary", testid }) => (
  <div className="kpi-card" data-testid={testid}>
    <div className="flex items-start justify-between mb-3">
      <span className="text-sm uppercase tracking-wide font-medium text-muted-foreground">{label}</span>
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
        tone === "accent" ? "bg-[hsl(15_60%_50%)]/10 text-[hsl(15_60%_45%)]" :
        tone === "warn" ? "bg-[hsl(40_80%_50%)]/10 text-[hsl(40_70%_40%)]" :
        tone === "danger" ? "bg-destructive/10 text-destructive" :
        tone === "success" ? "bg-[hsl(140_50%_40%)]/10 text-[hsl(140_50%_30%)]" :
        "bg-primary/10 text-primary"
      }`}>
        <Icon className="w-5 h-5" />
      </div>
    </div>
    <div className="text-3xl font-bold font-heading tracking-tight">{value}</div>
  </div>
);

export default function Dashboard() {
  const [s, setS] = useState(null);

  useEffect(() => {
    api.get("/reports/summary").then((r) => setS(r.data)).catch(() => {});
  }, []);

  return (
    <div className="p-8 lg:p-10 space-y-8" data-testid="dashboard-page">
      <header>
        <h1 className="text-4xl font-bold font-heading tracking-tight mb-2">صندوق الخطيب للقروض المستردة</h1>
        <p className="text-muted-foreground">نظرة شاملة على الصندوق والقروض النشطة • تأسس عام 2024</p>
      </header>

      {!s ? (
        <div className="text-muted-foreground">جاري التحميل...</div>
      ) : (
        <>
          <section className="bg-gradient-to-l from-[hsl(160_30%_25%)] to-[hsl(160_40%_35%)] text-white rounded-2xl p-8 lg:p-10 shadow-lg" data-testid="hero-balance">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div>
                <div className="text-sm uppercase tracking-widest text-white/70 mb-2">الرصيد المتوفر في الصندوق</div>
                <div className="text-5xl lg:text-6xl font-bold font-heading">{fmtUSD(s.available_balance)}</div>
                <div className="text-sm text-white/80 mt-3">
                  من إجمالي مساهمات {fmtUSD(s.total_contributions)} • قروض غير مسددة {fmtUSD(s.outstanding)}
                </div>
              </div>
              <div className="w-20 h-20 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center">
                <Wallet className="w-10 h-10" />
              </div>
            </div>
          </section>

          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <KPI icon={Wallet} label="الرصيد المتاح" value={fmtUSD(s.available_balance)} tone="success" testid="kpi-balance" />
            <KPI icon={BadgeDollarSign} label="إجمالي المساهمات" value={fmtUSD(s.total_contributions)} testid="kpi-contributions" />
            <KPI icon={HandCoins} label="إجمالي القروض" value={fmtUSD(s.total_loaned)} tone="accent" testid="kpi-loaned" />
            <KPI icon={TrendingUp} label="إجمالي المسدد" value={fmtUSD(s.total_repaid)} testid="kpi-repaid" />
          </section>

          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <KPI icon={Users} label="عدد المساهمين" value={s.contributors_count} testid="kpi-contributors-count" />
            <KPI icon={Clock} label="القروض النشطة" value={s.loans_active} tone="warn" testid="kpi-loans-active" />
            <KPI icon={CheckCircle2} label="القروض المنتهية" value={s.loans_closed} tone="success" testid="kpi-loans-closed" />
            <KPI icon={AlertTriangle} label="متأخرون عن السداد" value={s.late_count} tone="danger" testid="kpi-late-count" />
          </section>

          <section className="bg-card border border-border rounded-xl p-6 lg:p-8">
            <h2 className="text-xl font-semibold font-heading mb-4">ملخص مالي</h2>
            <div className="grid md:grid-cols-3 gap-6">
              <div>
                <div className="text-sm text-muted-foreground mb-1">قروض غير مسددة بعد</div>
                <div className="text-2xl font-bold font-heading">{fmtUSD(s.outstanding)}</div>
              </div>
              <div>
                <div className="text-sm text-muted-foreground mb-1">إجمالي المتأخرات الشهرية</div>
                <div className="text-2xl font-bold font-heading text-destructive">{fmtUSD(s.late_total)}</div>
              </div>
              <div>
                <div className="text-sm text-muted-foreground mb-1">إجمالي عدد القروض</div>
                <div className="text-2xl font-bold font-heading">{s.loans_total}</div>
              </div>
            </div>
          </section>
        </>
      )}

      <footer className="pt-8 text-center text-sm text-muted-foreground border-t border-border mt-8">
        تصميم وتطوير: <span className="font-bold text-primary">سليمان خطيب</span> • صندوق الخطيب للقروض المستردة © 2024
      </footer>
    </div>
  );
}
