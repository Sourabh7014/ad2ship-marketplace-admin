export function isLogisticsSeller(user: any): boolean {
  const type = String(user?.businessType ?? user?.business_type ?? "").toLowerCase();
  return type === "logistics" || type === "shipping_only";
}
