import { redirect } from "next/navigation";

export default function AdminCatalogRootPage() {
  redirect("/admin/catalog/products");
}
