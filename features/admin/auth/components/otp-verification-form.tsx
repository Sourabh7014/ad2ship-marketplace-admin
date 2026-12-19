"use client";

import { useState, useEffect, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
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
import { useUser } from "@/context/UserContext";
import authService from "../api.service";
import Image from "next/image";

const otpSchema = z.object({
  otp: z.string().min(6, "OTP must be 6 digits").max(6, "OTP must be 6 digits"),
});

type OTPFormData = z.infer<typeof otpSchema>;

const emptySubscribe = () => () => {};

export function OTPVerificationForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { updateUser } = useUser();
  const [loading, setLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [timeLeft, setTimeLeft] = useState(600);
  // A successful verify clears the pending cookies before we navigate away; this keeps
  // the identifier so the "not found" guard below doesn't fire on the re-render.
  const [verifiedIdentifier, setVerifiedIdentifier] = useState("");

  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const urlMobile = searchParams?.get("mobile") || "";
  const cookieMobile = isClient
    ? cookieService.getCookie("pendingMobile") ||
      cookieService.getCookie("pendingEmail") ||
      ""
    : "";
  const mobile = urlMobile || cookieMobile || verifiedIdentifier;
  const canResend = timeLeft <= 0;

  useEffect(() => {
    if (isClient && !mobile) {
      toast.error("Email or Mobile number not found. Please start over.");
      router.push("/auth/login");
    }
  }, [isClient, mobile, router]);

  const form = useForm<OTPFormData>({
    resolver: zodResolver(otpSchema),
    defaultValues: { otp: "" },
  });

  useEffect(() => {
    if (timeLeft <= 0) return;
    const timer = setInterval(() => setTimeLeft((p) => (p > 0 ? p - 1 : 0)), 1000);
    return () => clearInterval(timer);
  }, [timeLeft]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  const [isBlocked, setIsBlocked] = useState(false);

  const onSubmit = async (values: OTPFormData) => {
    if (!mobile) { toast.error("Identifier not found."); router.push("/auth/login"); return; }
    setLoading(true);
    try {
      const { admin, token } = await authService.verifyOTP({ identifier: mobile, otp: values.otp });
      if (admin) {
        if (!token) { toast.error("Verification failed: Session token not received."); return; }
        cookieService.setCookie("admin_token", token);
        cookieService.setCookie("authToken", token);
        cookieService.setCookie("admin_user", JSON.stringify(admin));
        cookieService.setCookie("user", JSON.stringify(admin));
        updateUser(admin);
        setVerifiedIdentifier(mobile);
        cookieService.deleteCookie("pendingMobile");
        cookieService.deleteCookie("pendingEmail");
        toast.success("Login successful!");
        const redirect = cookieService.getCookie("redirect");
        if (redirect) { cookieService.deleteCookie("redirect"); router.push(redirect); }
        else router.push("/admin/dashboard");
      }
    } catch (error: unknown) {
      const apiErr = error as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      const msg = apiErr?.response?.data?.message || apiErr?.message || "Invalid OTP. Please try again.";
      if (msg.toLowerCase().includes("maximum attempts") || msg.toLowerCase().includes("account blocked") || msg.toLowerCase().includes("not active")) {
        setIsBlocked(true);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResendOTP = async () => {
    if (!mobile) { toast.error("Identifier not found."); return; }
    setResendLoading(true);
    try {
      const res = await authService.resendOTP({ identifier: mobile });
      toast.success(res?.destination
        ? `OTP resent to ${res.destination}`
        : `OTP resent to your registered ${res?.channel === "SMS" ? "mobile number" : "email"}`);
      setTimeLeft(res?.expiresInSeconds || 600);
    } catch (error: unknown) {
      const apiErr = error as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      const msg = apiErr?.response?.data?.message || apiErr?.message || "Failed to resend OTP";
      if (msg.toLowerCase().includes("maximum attempts") || msg.toLowerCase().includes("account blocked") || msg.toLowerCase().includes("not active")) {
        setIsBlocked(true);
      }
    } finally {
      setResendLoading(false);
    }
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
                Protect your administrator account with secure verification.<br />
                Enter the 6-digit code sent to your registered email or mobile number.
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
            Two-Step Verification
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
                  Verify <span className="text-primary">Identity</span>
                </h2>
                <p className="text-muted-foreground text-xs font-medium">Enter the 6-digit code sent to</p>
                <div className="inline-flex items-center gap-2 mt-2 bg-muted/60 border border-border px-4 py-1.5 rounded-full max-w-full">
                  <span className="text-foreground text-xs font-semibold truncate max-w-[230px]">
                    {mobile || "—"}
                  </span>
                  <button
                    onClick={() => router.push("/auth/login")}
                    type="button"
                    aria-label="Edit email or mobile number"
                    className="text-primary hover:text-primary/80 cursor-pointer shrink-0"
                  >
                    <Pencil className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4">
                  <FormField
                    control={form.control}
                    name="otp"
                    render={({ field }) => (
                      <FormItem className="flex flex-col gap-2 w-full">
                        <FormLabel className="text-muted-foreground font-semibold text-[11px] uppercase tracking-wider text-center">
                          Verification Code
                        </FormLabel>
                        <FormControl>
                          <InputOTP maxLength={6} value={field.value} onChange={field.onChange}
                            pattern={REGEXP_ONLY_DIGITS} inputMode="numeric" autoFocus className="w-full">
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

                  {isBlocked && (
                    <div className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 rounded-xl p-3.5 flex gap-3 text-left">
                      <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 flex-shrink-0 mt-0.5" aria-hidden="true" />
                      <div>
                        <p className="text-xs font-bold text-rose-900 dark:text-rose-200 mb-0.5">
                          Maximum attempts reached, account blocked.
                        </p>
                        <p className="text-[11px] text-rose-700 dark:text-rose-300 leading-relaxed font-medium">
                          Your account has been deactivated due to security limits. Please contact the administrator.
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="bg-primary/8 border border-primary/20 rounded-xl p-3.5 flex gap-3">
                    <Info className="w-4 h-4 text-primary flex-shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <p className="text-xs font-semibold text-foreground mb-0.5">
                        OTP expires in{" "}
                        <span className="font-mono text-primary tabular-nums">
                          {formatTime(timeLeft)}
                        </span>
                      </p>
                      <p className="text-[11px] text-muted-foreground leading-relaxed font-medium">
                        Please check your SMS or Email for the verification code.
                      </p>
                    </div>
                  </div>

                  <Button type="submit" disabled={loading}
                    className="w-full h-12 rounded-xl font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-lg shadow-primary/20 flex items-center justify-center gap-2">
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : (
                      <><span className="text-sm">Verify Code</span><ArrowRight className="w-4 h-4" aria-hidden="true" /></>
                    )}
                  </Button>
                </form>
              </Form>

              <div className="mt-4 text-center">
                <p className="text-xs text-muted-foreground font-medium mb-2">
                  Didn&apos;t receive the code?
                </p>
                <Button onClick={handleResendOTP} type="button" disabled={!canResend || resendLoading}
                  variant="outline"
                  className="w-full h-11 border-border bg-muted/40 hover:bg-muted text-foreground rounded-xl disabled:opacity-50 text-xs font-semibold">
                  {resendLoading ? (
                    <><Loader2 className="w-3.5 h-3.5 animate-spin mr-2" aria-hidden="true" />Resending...</>
                  ) : (
                    <><RefreshCw className="w-3.5 h-3.5 mr-2" aria-hidden="true" />Resend OTP {canResend ? "" : `(${formatTime(timeLeft)})`}</>
                  )}
                </Button>
              </div>

              <div className="mt-5 flex flex-col items-center gap-2">
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground font-medium">
                  <Lock className="w-3 h-3" aria-hidden="true" />
                  Your verification code is encrypted and used only once.
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Need help?{" "}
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
              Account Blocked / Deactivated
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs font-medium text-muted-foreground leading-relaxed mt-2">
              Maximum attempts reached. Your account has been deactivated due to security limits. Please contact the administrator to unblock your account.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-4 sm:justify-center">
            <AlertDialogAction
              onClick={() => setIsBlocked(false)}
              className="w-full sm:w-auto h-10 px-6 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-lg shadow-rose-600/20"
            >
              Understand &amp; Close
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
