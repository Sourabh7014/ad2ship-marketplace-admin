import SellerBaseService from "@/lib/seller-api.service";

export interface SearchProduct {
  id: string;
  name: string;
  sku?: string;
  price: number | null;
  imageUrl?: string | null;
}

export interface SearchOrder {
  id: string;
  orderNumber: string;
  customerName?: string;
  amount: number | null;
  status?: string;
  awbNumber?: string;
  courier?: string;
}

export interface GlobalSearchResult {
  query: string;
  products: SearchProduct[];
  orders: SearchOrder[];
  awbs: SearchOrder[];
}

class SearchApiService extends SellerBaseService {
  constructor() {
    super("search");
  }

  async search(q: string): Promise<GlobalSearchResult> {
    return await this.get("", { q });
  }
}

export const searchApiService = new SearchApiService();
export default searchApiService;
