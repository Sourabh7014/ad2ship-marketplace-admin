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


  async refreshToken(data: { refreshToken: string }) {
    return await this.post("refresh", data, {}, false);
  }


  async logout() {
    return await this.post("logout", {});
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
