import BaseService from "@/lib/api.service";
import apiClient from "@/lib/axios";
import type { AdminProfile, SendOTPData, VerifyOTPResult } from "./types";

// "/api/auth/*" is rewritten to the backend's "/admin/auth/*" (next.config.ts).
class authService extends BaseService {
  constructor() {
    super("auth");
  }

  // identifier: email ("admin@ad2ship.com") or mobile ("+91 98765 43210")
  async sendOTP(data: { identifier: string }): Promise<SendOTPData> {
    return await this.post("send-otp", data, {}, false);
  }

  async resendOTP(data: { identifier: string }): Promise<SendOTPData> {
    return await this.post("resend-otp", data, {}, false);
  }

  // Calls apiClient directly: BaseService drops auth_token from what it returns.
  async verifyOTP(data: { identifier: string; otp: string }): Promise<VerifyOTPResult> {
    const res: any = await apiClient.post("/auth/verify-otp", data);
    if (!res || res.status === false) {
      throw new Error(res?.message || "Invalid OTP. Please try again.");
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


  async requestOTP(data: { email: string }) {
    return await this.post("otp/request", data, {}, false);
  }


  async login(data: { email: string; password: string }) {
    return await this.post("login", data);
  }

  async forgotPassword(data: { email: string }) {
    return await this.post("forgot-password", data);
  }

  async resetPassword(data: {
    otp: string;
    password: string;
    password_confirmation: string;
  }) {
    return await this.post("reset-password", data);
  }
}

export default new authService();
