// POST /admin/auth/send-otp | resend-otp → data
export interface SendOTPData {
  channel: "EMAIL" | "SMS";
  destination: string;
  expiresInSeconds: number;
}

// POST /admin/auth/verify-otp → data, and GET /admin/auth/me
export interface AdminProfile {
  id: string;
  name: string;
  email: string;
  role: string;
  roles: string[];
  permissions: string[];
}

export interface VerifyOTPResult {
  admin: AdminProfile;
  token: string;
}

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: "admin" | "super_admin";
  accessToken: string;
  refreshToken: string;
}

export interface OTPResponse {
  status: boolean;
  message: string;
  data: {
    email: string;
  };
}

export interface LoginResponse {
  status: boolean;
  message: string;
  data: AdminUser;
}

export interface VerifyOTPResponse {
  status: boolean;
  message: string;
  data: AdminUser;
}

export interface RefreshTokenResponse {
  status: boolean;
  message: string;
  data: {
    accessToken: string;
  };
}

export interface LogoutResponse {
  status: boolean;
  message: string;
  data: null;
}

export interface AuthError {
  status: false;
  message: string;
}
