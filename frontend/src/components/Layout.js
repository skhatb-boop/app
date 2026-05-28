import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { LayoutDashboard, Users, HandCoins, AlertTriangle, FileBarChart2, LogOut, Wallet, History, ShieldCheck } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";

const items = [
  { to: "/dashboard", label: "اللوحة الرئيسية", icon: LayoutDashboard, tid: "nav-dashboard" },
  { to: "/contributors", label: "المساهمون", icon: Users, tid: "nav-contributors" },
  { to: "/loans", label: "القروض", icon: HandCoins, tid: "nav-loans" },
  { to: "/late", label: "المتأخرون", icon: AlertTriangle, tid: "nav-late" },
  { to: "/reports", label: "التقارير", icon: FileBarChart2, tid: "nav-reports" },
  { to: "/audit", label: "سجل التعديلات", icon: History, tid: "nav-audit" },
  { to: "/users", label: "المستخدمون", icon: ShieldCheck, tid: "nav-users" },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Sidebar on RIGHT for RTL */}
      <aside className="fixed top-0 right-0 h-screen w-64 border-s border-border bg-card flex flex-col z-30 no-print">
        <div className="p-6 border-b border-border">
          <div className="flex items-center gap-2 text-primary">
            <div className="w-10 h-10 rounded-lg bg-primary text-primary-foreground flex items-center justify-center">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold font-heading text-base">صندوق الخطيب</div>
              <div className="text-xs text-muted-foreground">للقروض المستردة • 2024</div>
            </div>
          </div>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {items.map((it) => (
            <NavLink
              key={it.to} to={it.to}
              className={({ isActive }) => "nav-link" + (isActive ? " active" : "")}
              data-testid={it.tid}
            >
              <it.icon className="w-5 h-5" />
              <span>{it.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="p-4 border-t border-border">
          <div className="flex items-center gap-3 mb-3">
            {user?.picture ? (
              <img src={user.picture} alt="" className="w-9 h-9 rounded-full object-cover" />
            ) : (
              <div className="w-9 h-9 rounded-full bg-secondary text-primary font-bold flex items-center justify-center">
                {(user?.name || "?").charAt(0)}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium truncate">{user?.name}</div>
              <div className="text-xs text-muted-foreground truncate">{user?.email}</div>
            </div>
          </div>
          <Button onClick={handleLogout} variant="outline" className="w-full" size="sm" data-testid="btn-logout">
            <LogOut className="w-4 h-4 ms-2" />
            تسجيل الخروج
          </Button>
        </div>
      </aside>

      {/* Main content - margin-right for RTL sidebar */}
      <main className="ms-64 min-h-screen">
        <Outlet />
      </main>
    </div>
  );
}
