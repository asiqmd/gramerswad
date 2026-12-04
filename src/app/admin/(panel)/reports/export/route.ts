import { NextResponse, type NextRequest } from "next/server";
import { getStaff } from "@/lib/session";
import { db } from "@/lib/db";
import { csv } from "@/lib/admin/csv";
import { parseRange } from "@/lib/admin/range";
import { audit } from "@/lib/audit";

const tk = (p: number | null | undefined) => (p == null ? "" : (p / 100).toFixed(2));
const dt = (d: Date | null) => (d ? d.toLocaleString("en-GB", { timeZone: "Asia/Dhaka" }) : "");

export async function GET(req: NextRequest) {
  const staff = await getStaff();
  if (!staff || staff.role === "PACKER") return new NextResponse("Not allowed", { status: 403 });
  const sp = req.nextUrl.searchParams;
  const type = sp.get("type");
  const r = parseRange(sp.get("from") ?? undefined, sp.get("to") ?? undefined, 30);
  let body: string;
  let name: string;

  if (type === "customers") {
    const rows = await db.customer.findMany({ orderBy: { createdAt: "asc" }, include: { _count: { select: { orders: true } } } });
    body = csv(
      ["Phone", "Name", "Email", "Orders", "Blocked", "Phone verified", "Agreed to offers", "Since"],
      rows.map((c) => [c.phone, c.name, c.email ?? "", c._count.orders, c.isBlocked ? "yes" : "", c.phoneVerifiedAt ? "yes" : "", c.marketingOptIn ? "yes" : "", dt(c.createdAt)]),
    );
    name = "customers";
  } else if (type === "items") {
    const rows = await db.orderItem.findMany({
      where: { order: { createdAt: { gte: r.start, lte: r.end } } },
      include: { order: { select: { number: true, status: true, createdAt: true } } },
      orderBy: { orderId: "asc" },
    });
    body = csv(
      ["Order", "Placed", "Status", "SKU", "Product", "Variant", "Unit price", "Qty", "Line total", "Kept (partial)"],
      rows.map((i) => [i.order.number, dt(i.order.createdAt), i.order.status, i.sku, i.productName, i.variantLabel, tk(i.unitPrice), i.quantity, tk(i.lineTotal), i.deliveredQty ?? ""]),
    );
    name = `order-items-${r.from}-to-${r.to}`;
  } else {
    const rows = await db.order.findMany({
      where: { createdAt: { gte: r.start, lte: r.end } },
      include: { shipment: true, _count: { select: { items: true } } },
      orderBy: { createdAt: "asc" },
    });
    body = csv(
      ["Order", "Placed", "Status", "Customer", "Phone", "District", "Thana", "Address", "Zone", "Items", "Subtotal", "Discount", "Coupon", "Delivery", "Total (COD)", "Source", "Risk flags", "Courier", "Tracking", "COD collected", "Courier fee", "Shipped", "Delivered", "Cancel reason"],
      rows.map((o) => [
        o.number,
        dt(o.createdAt),
        o.status,
        o.customerName,
        o.customerPhone,
        o.districtName,
        o.thanaName ?? "",
        o.addressLine,
        o.zoneName,
        o._count.items,
        tk(o.subtotal),
        tk(o.discount),
        o.couponCode ?? "",
        tk(o.deliveryFee),
        tk(o.total),
        o.source,
        o.riskFlags.join(" "),
        o.shipment?.provider ?? "",
        o.shipment?.trackingCode ?? "",
        tk(o.shipment?.codCollected),
        tk(o.shipment?.courierFee),
        dt(o.shippedAt),
        dt(o.deliveredAt),
        o.cancelReason ?? "",
      ]),
    );
    name = `orders-${r.from}-to-${r.to}`;
  }
  await audit({ staffId: staff.id, action: "export", entity: "Report", entityId: type ?? "orders", data: { from: r.from, to: r.to } });
  return new NextResponse(body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.csv"`, "Cache-Control": "no-store" } });
}
