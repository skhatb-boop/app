import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Wallet, LogIn } from "lucide-react";
import { api, setToken } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

export default function Login() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api.post("/auth/admin-login", { email, password });
      if (res.data.session_token) setToken(res.data.session_token);
      login(res.data.user);
      toast.success("تم تسجيل الدخول بنجاح");
      navigate("/dashboard", { replace: true });
    } catch (err) {
      toast.error(err.response?.data?.detail || "فشل تسجيل الدخول");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = () => {
    // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
    const redirectUrl = window.location.origin + "/dashboard";
    window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2" data-testid="login-page">
      {/* Left visual */}
      <div className="relative hidden lg:block">
        <img
          src="https://images.pexels.com/photos/889996/pexels-photo-889996.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=900&w=940"
          alt="Office"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-l from-[hsl(160_30%_15%)]/85 to-[hsl(160_30%_25%)]/70" />
        <div className="relative h-full flex flex-col justify-end p-12 text-white">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-12 h-12 rounded-xl bg-white/15 backdrop-blur flex items-center justify-center">
              <Wallet className="w-6 h-6" />
            </div>
            <span className="text-xl font-bold font-heading">صندوق الخطيب</span>
          </div>
          <h1 className="text-4xl lg:text-5xl font-bold font-heading leading-tight mb-4">
            صندوق الخطيب للقروض المستردة
          </h1>
          <p className="text-base text-white/80 max-w-md leading-relaxed">
            تأسس عام 2024 • قروض بدون فوائد لخدمة الأعضاء. أدر المساهمين والقروض والتسديدات في مكان واحد.
          </p>
        </div>
      </div>

      {/* Form */}
      <div className="flex items-center justify-center p-6 lg:p-12 bg-background">
        <Card className="w-full max-w-md p-8 border-black/5">
          <div className="mb-8">
            <div className="lg:hidden flex items-center gap-2 mb-6 text-primary">
              <Wallet className="w-7 h-7" />
              <span className="text-xl font-bold font-heading">صندوق الخطيب</span>
            </div>
            <h2 className="text-2xl font-bold font-heading mb-1">أهلاً بعودتك</h2>
            <p className="text-sm text-muted-foreground">سجّل الدخول لإدارة صندوق الخطيب للقروض المستردة</p>
          </div>

          <Tabs defaultValue="admin" className="w-full">
            <TabsList className="grid w-full grid-cols-2 mb-6">
              <TabsTrigger value="admin" data-testid="tab-admin-login">بيانات المسؤول</TabsTrigger>
              <TabsTrigger value="google" data-testid="tab-google-login">تسجيل بجوجل</TabsTrigger>
            </TabsList>

            <TabsContent value="admin">
              <form onSubmit={handleAdminLogin} className="space-y-4">
                <div>
                  <Label htmlFor="email">البريد الإلكتروني</Label>
                  <Input
                    id="email" type="email" required value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@fund.com" className="mt-1.5"
                    data-testid="input-email"
                  />
                </div>
                <div>
                  <Label htmlFor="password">كلمة المرور</Label>
                  <Input
                    id="password" type="password" required value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••" className="mt-1.5"
                    data-testid="input-password"
                  />
                </div>
                <Button type="submit" className="w-full" disabled={loading} data-testid="btn-admin-login">
                  <LogIn className="w-4 h-4 ms-2" />
                  {loading ? "جاري الدخول..." : "تسجيل الدخول"}
                </Button>
              </form>
            </TabsContent>

            <TabsContent value="google">
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground leading-relaxed">
                  استخدم حساب جوجل المسجّل لدى مسؤول الصندوق للدخول السريع والآمن.
                </p>
                <Button onClick={handleGoogleLogin} variant="outline" className="w-full border-2" data-testid="btn-google-login">
                  <svg className="w-5 h-5 ms-2" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                    <path fill="#FBBC05" d="M5.84 14.1c-.22-.66-.35-1.36-.35-2.1s.13-1.44.35-2.1V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.83z"/>
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.83C6.71 7.31 9.14 5.38 12 5.38z"/>
                  </svg>
                  المتابعة عبر جوجل
                </Button>
              </div>
            </TabsContent>
          </Tabs>
        </Card>
      </div>
    </div>
  );
}
