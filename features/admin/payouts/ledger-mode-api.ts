import { adminRequest } from "@/lib/admin-api";

export type Mode = "MANUAL" | "AUTOMATIC";
export type PostingSettings = {
  mode: Mode;
  feeTaxPercent: number | null;
  version: number;
  updatedAt: string | null;
};
export type ReviewItem = {
  id: string;
  orderNumber: string;
  seller: string;
  sku: string;
  title: string;
  quantity: number;
  returned: number;
  issue: string | null;
  gross: number | null;
  deductions: number | null;
  net: number | null;
  eligibleAt: string | null;
  createdAt: string;
};
export type ReviewPage = { settings: PostingSettings; items: ReviewItem[]; page: number; total: number };
const url = "/seller-settlements";
export const ledgerModeApi = {
  get: (page: number) => adminRequest<ReviewPage>({ url, method: "GET", params: { page } }),
  save: (mode: Mode, feeTaxPercent: number, version: number) =>
    adminRequest<PostingSettings>({
      url: url + "/mode",
      method: "POST",
      data: { mode, feeTaxPercent, version },
    }),
  review: (row: ReviewItem) =>
    adminRequest<ReviewItem>({
      url: url + "/items/" + encodeURIComponent(row.id),
      method: "POST",
      data: { action: row.issue ? "CALCULATE" : "POST", returned: row.returned },
    }),
};
