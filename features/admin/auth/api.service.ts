import type { AxiosRequestConfig } from "axios";
import BaseService from "@/lib/api.service";
import apiClient from "@/lib/axios";
import { AdminApiError } from "@/lib/admin-api";
import { checkOtpSent } from "./auth-rules";
import type { AdminProfile, OtpRequestResult, VerifyOTPResult } from "./types";

/**
 * Sign-in calls skip the global error toast (the screens show their own, non-revealing copy) and
 * BaseService (which logs every response): the number, the code and the token stay out of logs.
 */
const SIGN_IN_CONFIG = { silentErrorToast: true } as AxiosRequestConfig;

// "/api/auth/*" is rewritten to the backend's "/admin/auth/*" (next.config.ts).
class authService extends BaseService {
  constructor() {
    super("auth");
  }

  /**
   * POST /admin/auth/send-otp { identifier }. The identifier is always the normalised 10-digit
   * mobile (auth-rules.ts parseLoginMobile): codes go only by SMS. The answer is the same whether
   * or not an admin has this number; anything but channel SMS is refused, never used.
   */
  async sendOTP(data: { identifier: string }): Promise<OtpRequestResult> {
    return this.requestCode("send-otp", data);
  }

  /** POST /admin/auth/resend-otp: a new SMS code for the same number (only the newest works). */
  async resendOTP(data: { identifier: string }): Promise<OtpRequestResult> {
    return this.requestCode("resend-otp", data);
  }

  private async requestCode(
    path: "send-otp" | "resend-otp",
    data: { identifier: string }
  ): Promise<OtpRequestResult> {
    const res: any = await apiClient.post(`/auth/${path}`, { identifier: data.identifier }, SIGN_IN_CONFIG);
    const check = checkOtpSent(res?.data);
    if (!check.ok) {
      throw new AdminApiError({
        message: "Sign-in codes are sent only by SMS.",
        statusCode: 0,
        code: "OTP_CHANNEL_UNSUPPORTED",
      });
    }
    return { channel: "SMS", expiresInSeconds: check.expiresInSeconds };
  }

  // Calls apiClient directly: BaseService drops auth_token from what it returns.
  async verifyOTP(data: { identifier: string; otp: string }): Promise<VerifyOTPResult> {
    const res: any = await apiClient.post("/auth/verify-otp", data, SIGN_IN_CONFIG);
    if (!res || res.status === false) {
      throw new AdminApiError({
        message: "The code is incorrect or has expired.",
        statusCode: 400,
        code: "OTP_INVALID",
      });
    }
    return { admin: res.data, token: res.auth_token };
  }

  async getMe(): Promise<AdminProfile> {
    return await this.get("me");
  }


  // POST /admin/auth/refresh — no body, just the token. Returns the admin profile and a new
  // token in auth_token; the token sent with this request stops working at once.
  async refreshSession(): Promise<VerifyOTPResult> {
    const res: any = await apiClient.post("/auth/refresh");
    if (!res || res.status === false || !res.auth_token) {
      throw new Error(res?.message || "Could not renew the session.");
    }
    return { admin: res.data, token: res.auth_token };
  }

  // POST /admin/auth/logout — no body. Ends this token's session on the server.
  async logout() {
    return await apiClient.post("/auth/logout");
  }

  // There is no password login, email code or email recovery for admins: the old
  // otp/request, login, forgot-password and reset-password calls (no backend route) are gone.
  // Sign-in and recovery are the same thing: a new SMS code to the registered mobile.
}

export default new authService();
