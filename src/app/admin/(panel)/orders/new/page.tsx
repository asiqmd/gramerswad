import type { Metadata } from "next";
import { requireStaff } from "@/lib/session";
import { db } from "@/lib/db";
import { getPlaces } from "@/lib/catalog";
import { availableQty } from "@/lib/inventory";
import { PageHeader, SEARCH_PARAM } from "@/components/admin/ui";
import type { LineItem } from "@/components/admin/order-inputs";
import { NewOrderForm } from "./new-order-form";

export const metadata: Metadata = { title: "New order" };

export default async function NewOrderPage({ searchParams }: PageProps<"/admin/orders/new">) {
  await requireStaff();
  const sp = await searchParams;
  const abandonedId = Number(SEARCH_PARAM(sp.abandoned)) || null;
  const [places, abandoned] = await Promise.all([getPlaces(), abandonedId ? db.abandonedCheckout.findUnique({ where: { id: abandonedId } }) : null]);

  let items: LineItem[] = [];
  if (abandoned) {
    const raw = (Array.isArray(abandoned.items) ? abandoned.items : []) as { variantId: number; quantity: number }[];
    const variants = await db.variant.findMany({
      where: { id: { in: raw.map((r) => r.variantId) }, isActive: true, product: { isActive: true } },
      include: {
        product: { select: { name: true, nameEn: true, images: { take: 1, orderBy: { sortOrder: "asc" } } } },
        comboItems: { include: { componentVariant: { select: { stockOnHand: true, stockReserved: true } } } },
      },
    });
    items = raw.flatMap((r) => {
      const v = variants.find((x) => x.id === r.variantId);
      return v
        ? [{ variantId: v.id, productName: v.product.nameEn ? `${v.product.name} · ${v.product.nameEn}` : v.product.name, label: v.label, sku: v.sku, price: v.price, quantity: Math.min(50, Math.max(1, r.quantity)), image: v.product.images[0]?.url ?? null, available: availableQty(v, v.comboItems) }]
        : [];
    });
  }

  return (
    <>
      <PageHeader
        back={{ href: abandoned ? "/admin/abandoned" : "/admin/orders", label: abandoned ? "Abandoned carts" : "Orders" }}
        title={abandoned ? "Recover abandoned cart" : "New order"}
        subtitle={abandoned ? "Call the customer, check the cart and address, then create the order." : "For orders taken by phone, Facebook or WhatsApp. Cash on delivery."}
      />
      <NewOrderForm
        places={places.map((p) => ({ id: p.id, name: p.name, bnName: p.bnName, thanas: p.thanas.map((t) => ({ id: t.id, name: t.name, bnName: t.bnName })) }))}
        initial={
          abandoned
            ? { phone: abandoned.phone, name: abandoned.name ?? "", addressLine: abandoned.addressLine ?? "", districtId: abandoned.districtId, items, abandonedToken: abandoned.status === "CONVERTED" ? null : abandoned.token, converted: abandoned.status === "CONVERTED" }
            : null
        }
      />
    </>
  );
}
