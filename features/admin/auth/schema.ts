import { z } from "zod";

export const getLoginSchema = (t: (key: string) => string) =>
  z.object({
    email: z.string().email({
      message: t("EmailError"),
    }),
    password: z.string().min(8, {
      message: t("PasswordError"),
    }),
  });

// The email "forgot password" / "reset password with OTP" schemas were removed: admins have no
// email recovery. Recovery is a new SMS code to the registered mobile (auth-rules.ts).

export type LoginSchema = z.infer<ReturnType<typeof getLoginSchema>>;
