import { requireStaff } from "@/lib/session";
import { db } from "@/lib/db";
import { AdminShell } from "@/components/admin/nav";
import { staffLogout } from "../login/actions";

async function navCounts() {
  const [pending, abandoned, reviews, low] = await Promise.all([
    db.order.count({ where: { status: "PENDING" } }),
    db.abandonedCheckout.count({ where: { status: "OPEN", updatedAt: { lt: new Date(Date.now() - 30 * 60 * 1000) } } }),
    db.review.count({ where: { status: "PENDING" } }),
    db.$queryRaw<{ n: bigint }[]>`
      SELECT COUNT(*)::bigint AS n FROM "Variant" v
      WHERE v."isActive" AND (v."stockOnHand" - v."stockReserved") <= v."lowStockThreshold"
        AND NOT EXISTS (SELECT 1 FROM "ComboItem" c WHERE c."comboVariantId" = v.id)`,
  ]);
  return { pending, abandoned, reviews, lowStock: Number(low[0]?.n ?? 0) };
}

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff();
  const counts = await navCounts();
  return (
    <AdminShell staff={{ name: staff.name, role: staff.role }} counts={counts} logout={staffLogout}>
      {children}
    </AdminShell>
  );
}
