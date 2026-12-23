"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { cn } from "@/lib/utils";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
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
  Loader2, Lock, ArrowRight, Clock, ShieldCheck,
  ShoppingCart, Users, Pencil, Info, RefreshCw, AlertCircle, ShieldAlert,
} from "lucide-react";
import { cookieService } from "@/lib/cookie";
import { parseAdminApiError } from "@/lib/admin-api";
import { useUser } from "@/context/UserContext";
import authService from "../api.service";
import {
  classifyAuthError,
  formatCountdown,
  isCompleteOtp,
  LEGACY_PENDING_COOKIES,
  maskIndianMobile,
  OTP_LENGTH,
  PENDING_LOGIN_KEY,
  pendingLoginAfterSend,
  readPendingLogin,
  RESEND_COOLDOWN_SECONDS,
  secondsLeft,
  serializePendingLogin,
  type AuthErrorKind,
  type PendingLogin,
} from "../auth-rules";
import Image from "next/image";

type OTPFormData = { otp: string };

const emptySubscribe = () => () => {};

function readStoredLogin(): PendingLogin | null {
  try {
    return readPendingLogin(sessionStorage.getItem(PENDING_LOGIN_KEY), Date.now());
  } catch {
    return null;
  }
}

function clearStoredLogin() {
  try {
    sessionStorage.removeItem(PENDING_LOGIN_KEY);
  } catch {}
  for (const name of LEGACY_PENDING_COOKIES) cookieService.deleteCookie(name);
}

/**
 * Admin sign-in, step 2: the 6-digit code sent by SMS. The number comes from this tab's
 * sessionStorage (never the URL or a cookie) and is only shown masked; the code is never stored.
 */
export function OTPVerificationForm() {
  const t = useTranslations("auth");
  const router = useRouter();
  const { updateUser } = useUser();
  const [loading, setLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  // sessionStorage exists only in the browser: read it once there (no hydration mismatch).
  const isClient = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const stored = useMemo(() => (isClient ? readStoredLogin() : null), [isClient]);
  const [resent, setResent] = useState<PendingLogin | null>(null);
  const pending = resent ?? stored;
  const [now, setNow] = useState(() => Date.now());
  const [errorKind, setErrorKind] = useState<AuthErrorKind | null>(null);
  const [isBlocked, setIsBlocked] = useState(false);
  // After a successful verify the stored sign-in is cleared; this stops the "start over" guard.
  const [signedIn, setSignedIn] = useState(false);

  const otpSchema = z.object({
    otp: z.string().refine(isCompleteOtp, t("verify.enterAllDigits")),
  });

  useEffect(() => {
    if (!isClient || pending || signedIn) return;
    toast.error(t("verify.startOver"));
    router.push("/auth/login");
  }, [isClient, pending, signedIn, router, t]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const form = useForm<OTPFormData>({
    resolver: zodResolver(otpSchema),
    defaultValues: { otp: "" },
  });

  const expiresIn = pending ? secondsLeft(pending.expiresAt, now) : 0;
  const resendIn = pending ? secondsLeft(pending.sentAt + RESEND_COOLDOWN_SECONDS * 1000, now) : 0;
  const canResend = Boolean(pending) && resendIn <= 0;
  const masked = pending ? maskIndianMobile(pending.mobile) : "";

  const onSubmit = async (values: OTPFormData) => {
    if (!pending) {
      router.push("/auth/login");
      return;
    }
    setLoading(true);
    setErrorKind(null);
    try {
      const { admin, token } = await authService.verifyOTP({ identifier: pending.mobile, otp: values.otp });
      if (!admin || !token) {
        setErrorKind("unknown");
        return;
      }
      cookieService.setCookie("admin_token", token);
      cookieService.setCookie("authToken", token);
      cookieService.setCookie("admin_user", JSON.stringify(admin));
      cookieService.setCookie("user", JSON.stringify(admin));
      updateUser(admin);
      setSignedIn(true);
      clearStoredLogin();
      form.reset({ otp: "" });
      toast.success(t("verify.success"));
      const redirect = cookieService.getCookie("redirect");
      if (redirect) { cookieService.deleteCookie("redirect"); router.push(redirect); }
      else router.push("/admin/dashboard");
    } catch (error: unknown) {
      const err = parseAdminApiError(error);
      const kind = classifyAuthError(err.code, err.statusCode);
      form.setValue("otp", "");
      if (kind === "inactive") setIsBlocked(true);
      else setErrorKind(kind);
    } finally {
      setLoading(false);
    }
  };

  const handleResendOTP = async () => {
    if (!pending || !canResend) return;
    setResendLoading(true);
    setErrorKind(null);
    try {
      const res = await authService.resendOTP({ identifier: pending.mobile });
      const next = pendingLoginAfterSend(pending.mobile, res.expiresInSeconds);
      try {
        sessionStorage.setItem(PENDING_LOGIN_KEY, serializePendingLogin(next));
      } catch {}
      setResent(next);
      setNow(next.sentAt);
      form.setValue("otp", "");
      toast.success(t("verify.resent", { mobile: maskIndianMobile(pending.mobile) }));
    } catch (error: unknown) {
      const err = parseAdminApiError(error);
      const kind = classifyAuthError(err.code, err.statusCode);
      if (kind === "inactive") setIsBlocked(true);
      else setErrorKind(kind);
    } finally {
      setResendLoading(false);
    }
  };

  const changeNumber = () => {
    clearStoredLogin();
    router.push("/auth/login");
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center overflow-x-hidden font-sans p-4 sm:p-6 lg:p-8 relative bg-gradient-to-br from-sky-50 via-background to-amber-50/40 dark:from-background dark:via-background dark:to-card transition-colors duration-300">
      <div className="flex flex-col lg:flex-row items-center justify-center lg:justify-between gap-6 max-w-[1300px] w-full px-2 sm:px-6 xl:px-12 relative z-10">

        {/* LEFT — Info panel (desktop lg+) */}
        <div className="hidden lg:flex w-[520px] xl:w-[600px] relative flex-col justify-start py-6 shrink-0">

          {/* Soft orbs */}
          <div className="absolute top-[10%] left-[5%] w-[40%] h-[40%] rounded-full bg-primary/15 blur-[90px] pointer-events-none" />
          <div className="absolute bottom-[10%] right-[5%] w-[30%] h-[30%] rounded-full bg-amber-200/30 dark:bg-amber-500/10 blur-[90px] pointer-events-none" />

          <div className="relative z-10 h-full flex flex-col">

            {/* Logo */}
            <div className="mb-7">
              <Image src="/logo.png" alt="Logo" width={130} height={40} className="object-contain" />
            </div>

            <div className="flex-1 flex flex-col justify-center max-w-xl">
              <h1 className="text-[2rem] xl:text-[2.4rem] font-black leading-[1.1] tracking-tight text-foreground mb-3">
                Two-Step<br />
                <span className="bg-gradient-to-r from-primary to-sky-500 bg-clip-text text-transparent">
                  Authentication
                </span>
              </h1>
              <p className="text-muted-foreground text-[13px] mb-8 font-medium leading-relaxed">
                {t("verify.panelText")}
              </p>

              {/* OTP video */}
              <div className="relative mb-6 rounded-2xl overflow-hidden border border-border shadow-lg">
                <video src="/assets/videos/otp.mp4" autoPlay loop muted playsInline
                  className="w-full h-auto max-h-[150px] object-cover block" />
                <div className="absolute bottom-0 left-0 right-0 h-10 bg-gradient-to-t from-background/70 to-transparent pointer-events-none" />
                <div className="absolute bottom-3 right-3 flex items-center gap-1.5 bg-card/85 backdrop-blur-sm border border-border rounded-full px-2.5 py-1">
                  <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse motion-reduce:animate-none" />
                  <span className="text-primary text-[9px] font-semibold tracking-wider uppercase">Secure OTP</span>
                </div>
              </div>

              {/* 3 info cards */}
              <div className="grid grid-cols-3 gap-3 mb-6">
                {[
                  { icon: Lock, color: "text-primary", bg: "bg-primary/10", title: "Session Protection", desc: "Prevents unauthorized access to your admin account." },
                  { icon: Clock, color: "text-sky-600 dark:text-sky-400", bg: "bg-sky-500/10", title: "Valid 10 Minutes", desc: "Every verification code expires automatically." },
                  { icon: ShieldCheck, color: "text-emerald-600 dark:text-emerald-400", bg: "bg-emerald-500/10", title: "Enterprise Security", desc: "AES-256 encrypted authentication." },
                ].map((c) => (
                  <div key={c.title} className="bg-card/85 backdrop-blur-md border border-border/80 p-4 rounded-xl flex flex-col items-center text-center shadow-sm">
                    <div className={`w-10 h-10 rounded-full ${c.bg} flex items-center justify-center mb-3`}>
                      <c.icon className={`w-5 h-5 ${c.color}`} aria-hidden="true" />
                    </div>
                    <h3 className="text-foreground text-[11px] font-bold mb-1.5">{c.title}</h3>
                    <p className="text-muted-foreground text-[10px] leading-relaxed">{c.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Bottom stats */}
            <div className="border-t border-border/70 pt-5 mt-2">
              <div className="flex items-center gap-8 mb-3">
                {[
                  { icon: ShoppingCart, color: "text-primary", bg: "bg-primary/10", value: "10,000+", label: "Orders Managed Daily" },
                  { icon: Users, color: "text-sky-600 dark:text-sky-400", bg: "bg-sky-500/10", value: "500+", label: "Active Sellers" },
                  { icon: ShieldCheck, color: "text-emerald-600 dark:text-emerald-400", bg: "bg-emerald-500/10", value: "99.9%", label: "Secure Authentication" },
                ].map((s) => (
                  <div key={s.label} className="flex items-center gap-2.5">
                    <div className={`w-8 h-8 rounded-full ${s.bg} flex items-center justify-center`}>
                      <s.icon className={`w-4 h-4 ${s.color}`} aria-hidden="true" />
                    </div>
                    <div>
                      <div className="text-foreground font-bold text-xs tabular-nums">{s.value}</div>
                      <div className="text-muted-foreground text-[10px]">{s.label}</div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex justify-between text-muted-foreground text-[11px]">
                <span>© 2026 AD2SHIP Technologies Pvt. Ltd.</span>
                <span>All rights reserved.</span>
              </div>
            </div>

          </div>
        </div>

        {/* Mobile Header Branding (< lg) */}
        <div className="flex flex-col items-center gap-2 mb-1 lg:hidden z-10 w-full text-center">
          <Image
            src="/logo.png"
            alt="Ad2Ship Logo"
            width={130}
            height={38}
            priority
            style={{ width: "auto", height: "auto" }}
            className="object-contain"
          />
          <span className="text-[10px] font-bold uppercase tracking-wider bg-primary/10 text-primary px-3 py-1 rounded-full border border-primary/20">
            {t("verify.badge")}
          </span>
        </div>

        {/* RIGHT — OTP card */}
        <div className="w-full max-w-[420px] flex items-center justify-center z-20 shrink-0">
          <div className="w-full bg-card rounded-3xl border border-border/80 shadow-2xl overflow-hidden">

            {/* Top accent bar */}
            <div className="h-1.5 w-full bg-gradient-to-r from-primary via-sky-500 to-amber-400" />

            <div className="p-6 sm:p-7">
              <div className="hidden lg:flex justify-center mb-4">
                <Image src="/logo.png" alt="Logo" width={90} height={30} className="object-contain" />
              </div>

              <div className="text-center mb-5">
                <h2 className="text-[1.5rem] font-extrabold text-foreground tracking-tight mb-1">
                  {t("verify.title")}
                </h2>
                <p className="text-muted-foreground text-xs font-medium">{t("verify.sentBySms")}</p>
                <div className="inline-flex items-center gap-2 mt-2 bg-muted/60 border border-border px-4 py-1.5 rounded-full max-w-full">
                  <span className="text-foreground text-xs font-semibold truncate max-w-[230px] tabular-nums">
                    {masked || "—"}
                  </span>
                  <button
                    onClick={changeNumber}
                    type="button"
                    aria-label={t("verify.changeNumber")}
                    title={t("verify.changeNumber")}
                    className="text-primary hover:text-primary/80 cursor-pointer shrink-0"
                  >
                    <Pencil className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
                <p className="text-[11px] text-muted-foreground mt-2 leading-relaxed">{t("verify.genericSent")}</p>
              </div>

              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
                  <FormField
                    control={form.control}
                    name="otp"
                    render={({ field }) => (
                      <FormItem className="flex flex-col gap-2 w-full">
                        <FormLabel className="text-muted-foreground font-semibold text-[11px] uppercase tracking-wider text-center">
                          {t("verify.codeLabel")}
                        </FormLabel>
                        <FormControl>
                          <InputOTP maxLength={OTP_LENGTH} value={field.value} onChange={(v) => { setErrorKind(null); field.onChange(v); }}
                            pattern={REGEXP_ONLY_DIGITS} inputMode="numeric" autoComplete="one-time-code" autoFocus className="w-full">
                            <div className="flex gap-1.5 sm:gap-2 w-full">
                              {[...Array(6)].map((_, i) => (
                                <InputOTPGroup key={i} className="flex-1">
                                  <InputOTPSlot index={i} className={cn(
                                    "w-full h-12 text-base font-bold rounded-xl border-input bg-muted/40 text-foreground transition-all",
                                    "data-[active=true]:border-primary data-[active=true]:ring-4 data-[active=true]:ring-ring/15 data-[active=true]:bg-card"
                                  )} />
                                </InputOTPGroup>
                              ))}
                            </div>
                          </InputOTP>
                        </FormControl>
                        <FormMessage className="text-destructive text-xs text-center" />
                      </FormItem>
                    )}
                  />

                  {errorKind && (
                    <div role="alert" className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 rounded-xl p-3.5 flex gap-3 text-left">
                      <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                      <p className="text-xs font-medium text-rose-900 dark:text-rose-200 leading-relaxed">
                        {t(`errors.${errorKind}`)}
                      </p>
                    </div>
                  )}

                  <div className="bg-primary/8 border border-primary/20 rounded-xl p-3.5 flex gap-3">
                    <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <p className="text-xs font-semibold text-foreground mb-0.5" aria-live="polite">
                        {expiresIn > 0 ? (
                          <>
                            {t("verify.expiresIn")}{" "}
                            <span className="font-mono text-primary tabular-nums">{formatCountdown(expiresIn)}</span>
                          </>
                        ) : (
                          pending && t("verify.expired")
                        )}
                      </p>
                      <p className="text-[11px] text-muted-foreground leading-relaxed font-medium">
                        {t("verify.smsOnlyHint")}
                      </p>
                    </div>
                  </div>

                  <Button type="submit" disabled={loading || !pending} aria-busy={loading}
                    className="w-full h-12 rounded-xl font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-lg shadow-primary/20 flex items-center justify-center gap-2">
                    {loading ? (
                      <><Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /><span className="text-sm">{t("verify.verifying")}</span></>
                    ) : (
                      <><span className="text-sm">{t("verify.submit")}</span><ArrowRight className="w-4 h-4" aria-hidden="true" /></>
                    )}
                  </Button>
                </form>
              </Form>

              <div className="mt-4 text-center">
                <p className="text-xs text-muted-foreground font-medium mb-2">
                  {t("verify.didntGet")}
                </p>
                <Button onClick={handleResendOTP} type="button" disabled={!canResend || resendLoading}
                  variant="outline" aria-busy={resendLoading}
                  className="w-full h-11 border-border bg-muted/40 hover:bg-muted text-foreground rounded-xl disabled:opacity-50 text-xs font-semibold">
                  {resendLoading ? (
                    <><Loader2 className="w-3.5 h-3.5 animate-spin mr-2" aria-hidden="true" />{t("verify.resending")}</>
                  ) : canResend ? (
                    <><RefreshCw className="w-3.5 h-3.5 mr-2" aria-hidden="true" />{t("verify.resend")}</>
                  ) : (
                    <><RefreshCw className="w-3.5 h-3.5 mr-2" aria-hidden="true" />{t("verify.resendIn", { time: formatCountdown(resendIn) })}</>
                  )}
                </Button>
              </div>

              <div className="mt-5 flex flex-col items-center gap-2">
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground font-medium">
                  <Lock className="w-3 h-3" aria-hidden="true" />
                  {t("verify.oneTimeNote")}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {t("verify.help")}{" "}
                  <a href="mailto:support@ad2ship.com" className="text-primary hover:underline font-medium">
                    support@ad2ship.com
                  </a>
                </div>
              </div>

            </div>
          </div>
        </div>

      </div>

      {/* Account Blocked Modal Pop-up */}
      <AlertDialog open={isBlocked} onOpenChange={setIsBlocked}>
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
              onClick={() => setIsBlocked(false)}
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
