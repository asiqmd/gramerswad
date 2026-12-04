import type { Metadata } from "next";
import Link from "next/link";
import { LogOut, Package } from "lucide-react";
import { getCustomerPhone } from "@/lib/session";
import { db } from "@/lib/db";
import { StatusBadge } from "@/components/shop/order-view";
import { taka } from "@/lib/money";
import { bnDigits } from "@/lib/bn";
import { LoginForm } from "./login-form";
import { logoutAction } from "./actions";

export const metadata: Metadata = { title: "আমার অর্ডার", robots: { index: false } };

export default async function AccountPage() {
  const phone = await getCustomerPhone();
  if (!phone) {
    return (
      <div className="container-x pt-8">
        <LoginForm />
      </div>
    );
  }
  const orders = await db.order.findMany({
    where: { customerPhone: phone },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { number: true, status: true, total: true, createdAt: true, _count: { select: { items: true } } },
  });
  return (
    <div className="container-x max-w-3xl pt-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-green">আমার অর্ডার</h1>
          <p className="text-sm text-muted">{bnDigits(phone)}</p>
        </div>
        <form action={logoutAction}>
          <button className="btn-ghost text-sm">
            <LogOut className="size-4" /> বের হন
          </button>
        </form>
      </div>
      {orders.length === 0 ? (
        <div className="card flex flex-col items-center gap-3 px-6 py-14 text-center">
          <Package className="size-12 text-kraft" aria-hidden />
          <p className="font-semibold">এই নম্বরে এখনো কোনো অর্ডার নেই</p>
          <Link href="/collections/all" className="btn-green">
            কেনাকাটা শুরু করুন
          </Link>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {orders.map((o) => (
            <li key={o.number}>
              <Link href={`/account/orders/${o.number}`} className="card flex flex-wrap items-center justify-between gap-2 p-4 hover:border-green">
                <div>
                  <p className="font-mono font-bold">{o.number}</p>
                  <p className="text-sm text-muted">
                    {o.createdAt.toLocaleDateString("bn-BD", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Dhaka" })} · {bnDigits(o._count.items)}টি পণ্য
                  </p>
                </div>
                <div className="text-right">
                  <StatusBadge status={o.status} />
                  <p className="mt-1 font-bold">{taka(o.total)}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
