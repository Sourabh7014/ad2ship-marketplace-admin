"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { useForm } from "react-hook-form";
import { Input } from "@/components/ui/input";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { cookieService } from "@/lib/cookie";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { ADMIN_AUTH_NOTICE_KEY } from "@/lib/axios";
import { parseAdminApiError } from "@/lib/admin-api";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Phone, ArrowRight, ShieldCheck, Users, ShoppingBag, MessageSquare, AlertCircle,
  Package, BarChart3, Globe, Shield, Activity, Users2, ShieldAlert,
} from "lucide-react";
import authService from "../api.service";
import {
  classifyAuthError,
  LEGACY_PENDING_COOKIES,
  parseLoginMobile,
  PENDING_LOGIN_KEY,
  pendingLoginAfterSend,
  serializePendingLogin,
  type AuthErrorKind,
} from "../auth-rules";
import Image from "next/image";

type LoginFormData = { mobile: string };

/**
 * Admin sign-in, step 1: the registered mobile number. The code goes only by SMS; the identifier
 * sent is the normalised 10-digit number (backend contract `{ identifier }`).
 */
export function LoginForm() {
  const t = useTranslations("auth");
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [isBlockedModalOpen, setIsBlockedModalOpen] = useState(false);
  const [errorKind, setErrorKind] = useState<AuthErrorKind | null>(null);

  const loginSchema = useMemo(
    () =>
      z.object({
        mobile: z.string().superRefine((value, ctx) => {
          const parsed = parseLoginMobile(value);
          if (parsed.ok) return;
          ctx.addIssue({
            code: "custom",
            message:
              parsed.problem === "empty"
                ? t("login.errors.empty")
                : parsed.problem === "email_not_supported"
                  ? t("login.errors.emailNotSupported")
                  : t("login.errors.invalid"),
          });
        }),
      }),
    [t]
  );

  const form = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: { mobile: "" },
  });

  // Set by lib/axios when the API answered 401 SESSION_EXPIRED. Also clears the old cookies
  // that used to carry the identifier between the two screens.
  useEffect(() => {
    for (const name of LEGACY_PENDING_COOKIES) cookieService.deleteCookie(name);
    try {
      const notice = sessionStorage.getItem(ADMIN_AUTH_NOTICE_KEY);
      if (notice) {
        sessionStorage.removeItem(ADMIN_AUTH_NOTICE_KEY);
        toast.info(notice);
      }
    } catch {}
  }, []);

  const onSubmit = async (values: LoginFormData) => {
    const parsed = parseLoginMobile(values.mobile);
    if (!parsed.ok) return;
    setLoading(true);
    setErrorKind(null);
    try {
      const sent = await authService.sendOTP({ identifier: parsed.mobile });
      try {
        sessionStorage.setItem(
          PENDING_LOGIN_KEY,
          serializePendingLogin(pendingLoginAfterSend(parsed.mobile, sent.expiresInSeconds))
        );
      } catch {
        setErrorKind("unknown");
        return;
      }
      router.push("/auth/verify-otp");
    } catch (error: unknown) {
      const err = parseAdminApiError(error);
      const kind = classifyAuthError(err.code, err.statusCode);
      if (kind === "inactive") setIsBlockedModalOpen(true);
      else setErrorKind(kind);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center overflow-x-hidden font-sans p-4 sm:p-6 lg:p-8 relative bg-gradient-to-br from-sky-50 via-background to-amber-50/40 dark:from-background dark:via-background dark:to-card transition-colors duration-300">
      {/* Soft background glow accents */}
      <div className="pointer-events-none absolute -top-[12%] -left-[8%] h-[45%] w-[45%] rounded-full bg-primary/15 blur-[120px]" />
      <div className="pointer-events-none absolute -top-[5%] right-[5%] h-[40%] w-[40%] rounded-full bg-amber-300/20 dark:bg-amber-500/10 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-[12%] left-[20%] h-[45%] w-[45%] rounded-full bg-sky-300/15 dark:bg-primary/10 blur-[120px]" />

      <div className="flex flex-col lg:flex-row items-center justify-center lg:justify-between gap-6 max-w-[1300px] w-full px-2 sm:px-6 xl:px-12 relative z-10">

        {/* LEFT — showcase panel (hidden on mobile, visible on desktop lg+) */}
        <div className="hidden lg:flex w-[560px] xl:w-[680px] relative flex-col justify-center py-8 shrink-0">

          {/* Soft light orbs */}
          <div className="absolute top-[-5%] left-[-5%] w-[45%] h-[45%] rounded-full bg-primary/15 blur-[100px] pointer-events-none" />
          <div className="absolute bottom-[15%] right-[5%] w-[35%] h-[35%] rounded-full bg-amber-200/30 dark:bg-amber-500/10 blur-[100px] pointer-events-none" />

          <div className="relative z-10 flex flex-col justify-between h-full">

            {/* Logo + headline */}
            <div className="mb-6">
              <Image src="/logo.png" alt="Ad2Ship Logo" width={130} height={36} className="object-contain mb-5" />
              <h1 className="text-[1.9rem] xl:text-[2.4rem] font-black leading-[1.1] tracking-tight text-foreground mb-3">
                <span>Manage Every Seller.</span><br />
                <span>Control Every Order.</span><br />
                <span>Power Your{" "}
                  <span className="bg-gradient-to-r from-primary to-sky-500 bg-clip-text text-transparent">
                    Marketplace.
                  </span>
                </span>
              </h1>
              <p className="text-muted-foreground text-[12px] xl:text-[13px] max-w-md font-medium leading-relaxed">
                Everything you need to run your eCommerce platform — sellers, products, orders, inventory, analytics and more.
              </p>
            </div>

            {/* Center floating stats area */}
            <div className="relative flex items-center justify-center my-4 min-h-[300px]">

              {/* Central mockup circle */}
              <div className="w-[280px] xl:w-[320px] aspect-square rounded-full border border-border bg-card/70 backdrop-blur-sm shadow-[0_0_60px_rgba(61,132,192,0.14)] flex items-center justify-center">
                <video autoPlay loop muted playsInline
                  className="w-full h-full rounded-full object-cover opacity-85">
                  <source src="/assets/videos/AD2SHIP.mp4" type="video/mp4" />
                </video>
              </div>

              {/* Left stats */}
              <div className="absolute left-0 top-[5%] flex flex-col gap-2.5 z-20">
                {[
                  { icon: ShoppingBag, color: "text-primary", bg: "bg-primary/10", label: "Orders Today", value: "12,458", trend: "↑ 18.2%" },
                  { icon: Users, color: "text-sky-600 dark:text-sky-400", bg: "bg-sky-500/10", label: "Active Sellers", value: "1,254", trend: "↑ 12.5%" },
                  { icon: Package, color: "text-cyan-600 dark:text-cyan-400", bg: "bg-cyan-500/10", label: "Products Live", value: "8,942", trend: "↑ 8.4%" },
                ].map((s) => (
                  <div key={s.label} className="bg-card/85 backdrop-blur-md border border-border/80 p-2.5 rounded-xl w-36 shadow-md flex items-center gap-2.5">
                    <div className={`w-7 h-7 rounded-lg ${s.bg} flex items-center justify-center shrink-0`}>
                      <s.icon className={`w-3.5 h-3.5 ${s.color}`} aria-hidden="true" />
                    </div>
                    <div>
                      <div className="text-[10px] text-muted-foreground font-medium">{s.label}</div>
                      <div className="text-sm font-bold text-foreground leading-tight tabular-nums">{s.value}</div>
                      <div className="text-[9px] text-emerald-600 dark:text-emerald-400 font-bold">{s.trend}</div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Right stats */}
              <div className="absolute right-0 top-[0%] flex flex-col gap-2.5 z-20">
                {[
                  { label: "Revenue Today", value: "₹ 2.4 Cr", sub: "↑ 16.7% vs yesterday", icon: BarChart3, color: "text-emerald-600 dark:text-emerald-400", bg: "bg-emerald-500/10" },
                  { label: "Platform Health", value: "98.7%", sub: "Excellent", icon: Activity, color: "text-primary", bg: "bg-primary/10" },
                  { label: "Total Users", value: "45,682", sub: "↑ 12.3%", icon: Users2, color: "text-sky-600 dark:text-sky-400", bg: "bg-sky-500/10" },
                ].map((s) => (
                  <div key={s.label} className="bg-card/85 backdrop-blur-md border border-border/80 p-2.5 rounded-xl w-32 shadow-md">
                    <div className={`w-6 h-6 rounded-lg ${s.bg} flex items-center justify-center mb-1.5`}>
                      <s.icon className={`w-3 h-3 ${s.color}`} aria-hidden="true" />
                    </div>
                    <div className="text-[10px] text-muted-foreground font-medium">{s.label}</div>
                    <div className="text-sm font-bold text-foreground leading-tight tabular-nums">{s.value}</div>
                    <div className="text-[9px] text-emerald-600 dark:text-emerald-400 font-bold">{s.sub}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Bottom feature strip */}
            <div className="flex justify-between items-start pt-5 border-t border-border/70 gap-3 mt-4">
              {[
                { icon: Shield, label: "Enterprise Security", sub: "Bank-grade protection" },
                { icon: BarChart3, label: "Real-time Analytics", sub: "Live data insights" },
                { icon: Activity, label: "AI Monitoring", sub: "Smart anomaly detection" },
                { icon: Globe, label: "Global Scale", sub: "Built to scale globally" },
              ].map((f) => (
                <div key={f.label} className="flex items-center gap-2 flex-1">
                  <div className="w-8 h-8 rounded-full border border-border bg-card/80 flex items-center justify-center shrink-0">
                    <f.icon className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="text-[11px] font-bold text-foreground">{f.label}</div>
                    <div className="text-[10px] text-muted-foreground">{f.sub}</div>
                  </div>
                </div>
              ))}
            </div>

          </div>
        </div>

        {/* Mobile Header Branding (Visible on mobile/tablet < lg) */}
        <div className="flex flex-col items-center gap-2 mb-2 lg:hidden z-10 w-full text-center">
          <Image
            src="/logo.png"
            alt="Ad2Ship Logo"
            width={140}
            height={40}
            priority
            style={{ width: "auto", height: "auto" }}
            className="object-contain"
          />
          <span className="text-[10px] font-bold uppercase tracking-wider bg-primary/10 text-primary px-3 py-1 rounded-full border border-primary/20">
            {t("login.badge")}
          </span>
        </div>

        {/* RIGHT — Login card */}
        <div className="w-full max-w-[420px] xl:max-w-[460px] flex items-center justify-center lg:justify-end z-20 shrink-0">
          <div className="w-full max-w-[420px] bg-card rounded-3xl shadow-2xl border border-border/80 overflow-hidden">

            {/* Top accent bar */}
            <div className="h-1.5 w-full bg-gradient-to-r from-primary via-sky-500 to-amber-400" />

            <div className="p-6 sm:p-8">
              <div className="hidden lg:flex justify-center mb-6">
                <Image src="/logo.png" alt="Logo" width={110} height={36} className="object-contain" />
              </div>

              <div className="text-center mb-7">
                <h2 className="text-[1.75rem] font-extrabold text-foreground tracking-tight">
                  {t("login.title")}
                </h2>
                <p className="text-muted-foreground mt-1.5 text-xs font-medium">
                  {t("login.subtitle")}
                </p>
              </div>

              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5" noValidate>
                  <FormField
                    control={form.control}
                    name="mobile"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-muted-foreground font-semibold text-[11px] uppercase tracking-wider">
                          {t("login.mobileLabel")}
                        </FormLabel>
                        <FormControl>
                          <div className="relative group/input">
                            <Phone
                              className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within/input:text-primary transition-colors pointer-events-none"
                              aria-hidden="true"
                            />
                            <span className="absolute left-10 top-1/2 -translate-y-1/2 text-[13px] font-semibold text-muted-foreground pointer-events-none">
                              +91
                            </span>
                            <Input
                              {...field}
                              type="tel"
                              inputMode="tel"
                              autoComplete="tel-national"
                              maxLength={16}
                              onChange={(e) => {
                                setErrorKind(null);
                                field.onChange(e.target.value);
                              }}
                              placeholder={t("login.mobilePlaceholder")}
                              className="h-12 pl-18 bg-muted/40 border-input rounded-xl text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-ring/20 text-[13px] tabular-nums"
                            />
                          </div>
                        </FormControl>
                        <FormMessage className="text-destructive text-xs" />
                      </FormItem>
                    )}
                  />

                  <div className="bg-primary/8 border border-primary/20 rounded-xl p-3.5 flex gap-3">
                    <MessageSquare
                      className="w-4 h-4 text-primary shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <p className="text-xs text-foreground/85 leading-relaxed font-medium">
                      {t("login.smsOnlyNote")}
                    </p>
                  </div>

                  {errorKind && (
                    <div
                      role="alert"
                      className="flex gap-2.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 p-3.5 text-left"
                    >
                      <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                      <p className="text-xs font-medium text-rose-900 dark:text-rose-200 leading-relaxed">
                        {t(`errors.${errorKind}`)}
                      </p>
                    </div>
                  )}

                  <Button
                    type="submit"
                    disabled={loading}
                    aria-busy={loading}
                    className="w-full h-12 rounded-xl font-bold text-sm bg-primary hover:bg-primary/90 text-primary-foreground shadow-lg shadow-primary/20 flex items-center justify-center gap-2"
                  >
                    {loading ? (
                      <>
                        <span className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" aria-hidden="true" />
                        {t("login.sending")}
                      </>
                    ) : (
                      <>
                        {t("login.submit")}
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </>
                    )}
                  </Button>
                </form>
              </Form>

              <div className="mt-6 flex items-center justify-center gap-1.5 text-xs font-medium text-muted-foreground">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                {t("login.secureFooter")}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Account Blocked Modal Pop-up */}
      <AlertDialog open={isBlockedModalOpen} onOpenChange={setIsBlockedModalOpen}>
        <AlertDialogContent className="max-w-md rounded-3xl border border-rose-200 dark:border-rose-900/60 bg-card p-6 shadow-2xl">
          <AlertDialogHeader className="flex flex-col items-center text-center">
            <div className="w-16 h-16 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 flex items-center justify-center text-rose-600 dark:text-rose-400 mb-2">
              <ShieldAlert className="w-8 h-8 animate-pulse motion-reduce:animate-none" aria-hidden="true" />
            </div>
            <AlertDialogTitle className="text-lg font-extrabold text-foreground">
              {t("blocked.title")}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs font-medium text-muted-foreground leading-relaxed mt-2">
              {t("errors.inactive")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-4 sm:justify-center">
            <AlertDialogAction
              onClick={() => setIsBlockedModalOpen(false)}
              className="w-full sm:w-auto h-10 px-6 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-lg shadow-rose-600/20"
            >
              {t("blocked.close")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
