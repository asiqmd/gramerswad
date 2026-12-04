import { NextResponse, type NextRequest } from "next/server";
import { getStaff } from "@/lib/session";
import { db } from "@/lib/db";
import { inventoryWhere } from "../query";
import { csv } from "@/lib/admin/csv";

export async function GET(req: NextRequest) {
  const staff = await getStaff();
  if (!staff || staff.role === "PACKER") return new NextResponse("Not allowed", { status: 403 });
  const sp = req.nextUrl.searchParams;
  const rows = await db.variant.findMany({
    where: inventoryWhere({ q: sp.get("q") ?? "", filter: sp.get("filter") ?? "", category: sp.get("category") ?? "" }),
    include: { product: { select: { name: true, nameEn: true, category: { select: { name: true } } } } },
    orderBy: [{ productId: "asc" }, { sortOrder: "asc" }],
  });
  const body = csv(
    ["SKU", "Product", "Product (English)", "Variant", "Category", "Price (BDT)", "On hand", "Reserved", "Available", "Low-stock level", "Active"],
    rows.map((v) => [v.sku, v.product.name, v.product.nameEn ?? "", v.label, v.product.category.name, v.price / 100, v.stockOnHand, v.stockReserved, v.stockOnHand - v.stockReserved, v.lowStockThreshold, v.isActive ? "yes" : "no"]),
  );
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());
  return new NextResponse(body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="inventory-${day}.csv"`, "Cache-Control": "no-store" } });
}
