export type Entitlements = Record<string, boolean>;

export function resolveEntitlements(user: any): Entitlements {
  if (user?.entitlements && typeof user.entitlements === "object") {
    return user.entitlements as Entitlements;
  }
  return {};
}

export function isModuleVisible(module: string, ent: Entitlements): boolean {
  if (!module) return true;
  if (module in ent) {
    return Boolean(ent[module]);
  }
  return true;
}
