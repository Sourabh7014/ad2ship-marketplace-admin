import SellerBaseService from "@/lib/seller-api.service";

class SellerAuthService extends SellerBaseService {
  constructor() {
    super("auth");
  }

  async logout() {
    return await this.post("logout", {});
  }
}

const sellerAuthService = new SellerAuthService();
export default sellerAuthService;
