import { adminRequest } from "@/lib/admin-api";

export interface DemoEntry {
  id: string;
  kind: "SALE" | "RETURN" | "RELEASE" | "PAYOUT";
  amount: number;
  gross: number;
  commission: number;
  fee: number;
  feeTax: number;
  tcs: number;
  tds: number;
  note: string;
  units: number;
  remaining: number;
  pending: boolean;
  createdAt: string;
  eligibleAt: string | null;
  itemId: string | null;
  title: string | null;
  orderNumber: string | null;
}

export interface DemoAccount {
  sellerId: string;
  sellerName: string;
  bankReady: boolean;
  revision: string;
  pending: number;
  available: number;
  paid: number;
  reversed: number;
  recovery: number;
  entries: DemoEntry[];
}

export interface DemoRule {
  id: number;
  name: string;
  sellerId: string | null;
  sellerName: string | null;
  commissionPercent: number;
  fixedFee: number;
  feeTaxPercent: number;
  holdDays: number;
  active: boolean;
}

export interface DemoBoard {
  enabled: boolean;
  revision: string;
  rules: DemoRule[];
  accounts: DemoAccount[];
}

export type Operation = "RELEASE" | "PAYOUT" | "RETURN";
const url = "/settlement-demo";
export const settlements = {
  get: () => adminRequest<DemoBoard>({ method: "GET", url }),
  save(rule: DemoRule, revision: string) {
    const { id, name, sellerId, commissionPercent, fixedFee, feeTaxPercent, holdDays, active } = rule;
    return adminRequest<DemoBoard>({ method: "POST", url: url + "/rules", data: {
      id: id || undefined, name, sellerId: sellerId || undefined, commissionPercent, fixedFee, feeTaxPercent, holdDays, active, revision,
    } });
  },
  archive(id: number, revision: string) {
    return adminRequest<DemoBoard>({ method: "POST", url: url + "/rules/archive", data: { id, revision } });
  },
  change(account: DemoAccount, action: Operation, extra: { itemId?: string; units?: number; reason?: string }) {
    return adminRequest<DemoBoard>({
      method: "POST", url: url + "/accounts/" + account.sellerId,
      data: { action, revision: account.revision, ...extra },
    });
  },
};
