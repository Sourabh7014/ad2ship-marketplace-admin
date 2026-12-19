import BaseService from "@/lib/api.service";
import apiClient from "@/lib/axios";

// marketplace-backend admin auth takes one `identifier` (email or mobile) instead of email / mobile.
const toIdentifier = (data: { mobile?: string; email?: string }) =>
  data.email ?? data.mobile ?? "";

interface LoginResponse {
  id: string;
  email: string;
  name: string;
  role: string;
  accessToken: string;
  refreshToken: string;
}

interface OTPResponse {
  email: string;
}

class authService extends BaseService {
  constructor() {
    super("auth");
  }


  async sendOTP(data: { mobile?: string; email?: string }) {
    return await this.post("send-otp", { identifier: toIdentifier(data) }, {}, false);
  }

  // The backend puts the admin in `data` and the JWT in `auth_token`; BaseService.post would
  // drop the token, so call the client directly and hand the form `accessToken` as it expects.
  // There is no separate refresh token: POST auth/refresh renews the same bearer token.
  async verifyOTP(data: { mobile?: string; email?: string; otp: string }) {
    const res: any = await apiClient.post("/auth/verify-otp", {
      identifier: toIdentifier(data),
      otp: data.otp,
    });
    if (!res?.status || !res?.auth_token) {
      throw new Error(res?.message || "Verification failed");
    }
    return { ...res.data, accessToken: res.auth_token, refreshToken: res.auth_token };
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
