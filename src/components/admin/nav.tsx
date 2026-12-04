"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BarChart3,
  Boxes,
  FileText,
  FolderTree,
  Gauge,
  Image as ImageIcon,
  LayoutList,
  LogOut,
  Megaphone,
  Menu,
  MessageSquareText,
  Package,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Ticket,
  Truck,
  Users,
  X,
  ExternalLink,
  History,
} from "lucide-react";
import type { StaffRole } from "@/generated/prisma/enums";
import { Mark } from "@/components/shop/logo";

export type NavCounts = { pending: number; abandoned: number; reviews: number; lowStock: number };

type Item = { href: string; label: string; icon: React.ComponentType<{ className?: string }>; count?: keyof NavCounts; roles?: StaffRole[] };
const GROUPS: { label?: string; items: Item[] }[] = [
  {
    items: [
      { href: "/admin", label: "Dashboard", icon: Gauge },
      { href: "/admin/orders", label: "Orders", icon: ShoppingBag, count: "pending" },
      { href: "/admin/abandoned", label: "Abandoned carts", icon: ShoppingCart, count: "abandoned" },
      { href: "/admin/customers", label: "Customers", icon: Users },
    ],
  },
  {
    label: "Catalogue",
    items: [
      { href: "/admin/products", label: "Products", icon: Package, roles: ["OWNER", "MANAGER"] },
      { href: "/admin/categories", label: "Categories", icon: FolderTree, roles: ["OWNER", "MANAGER"] },
      { href: "/admin/inventory", label: "Inventory", icon: Boxes, count: "lowStock" },
      { href: "/admin/reviews", label: "Reviews", icon: MessageSquareText, count: "reviews", roles: ["OWNER", "MANAGER"] },
    ],
  },
  {
    label: "Marketing & content",
    items: [
      { href: "/admin/coupons", label: "Coupons", icon: Ticket, roles: ["OWNER", "MANAGER"] },
      { href: "/admin/banners", label: "Banners", icon: ImageIcon, roles: ["OWNER", "MANAGER"] },
      { href: "/admin/landing", label: "Landing pages", icon: Megaphone, roles: ["OWNER", "MANAGER"] },
      { href: "/admin/home-sections", label: "Home sections", icon: LayoutList, roles: ["OWNER", "MANAGER"] },
      { href: "/admin/pages", label: "Pages", icon: FileText, roles: ["OWNER", "MANAGER"] },
    ],
  },
  {
    label: "Store",
    items: [
      { href: "/admin/reports", label: "Reports", icon: BarChart3, roles: ["OWNER", "MANAGER"] },
      { href: "/admin/delivery", label: "Delivery zones", icon: Truck, roles: ["OWNER", "MANAGER"] },
      { href: "/admin/settings", label: "Settings", icon: Settings, roles: ["OWNER"] },
      { href: "/admin/staff", label: "Staff", icon: ShieldCheck, roles: ["OWNER"] },
      { href: "/admin/audit", label: "Activity log", icon: History, roles: ["OWNER"] },
    ],
  },
];

function NavList({ role, counts, onNavigate }: { role: StaffRole; counts: NavCounts; onNavigate?: () => void }) {
  const path = usePathname();
  const active = (href: string) => (href === "/admin" ? path === "/admin" : path === href || path.startsWith(href + "/"));
  return (
    <nav className="space-y-5 px-3 py-4 text-sm" aria-label="Admin">
      {GROUPS.map((g, gi) => {
        const items = g.items.filter((i) => !i.roles || i.roles.includes(role));
        if (!items.length) return null;
        return (
          <div key={gi}>
            {g.label && <p className="mb-1 px-2 text-[11px] font-semibold tracking-wide text-white/50 uppercase">{g.label}</p>}
            <ul className="space-y-0.5">
              {items.map((i) => {
                const n = i.count ? counts[i.count] : 0;
                const on = active(i.href);
                return (
                  <li key={i.href}>
                    <Link
                      href={i.href}
                      onClick={onNavigate}
                      aria-current={on ? "page" : undefined}
                      className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition ${on ? "bg-white/15 font-medium text-white" : "text-white/80 hover:bg-white/10 hover:text-white"}`}
                    >
                      <i.icon className="size-4 shrink-0" />
                      <span className="flex-1">{i.label}</span>
                      {n > 0 && (
                        <span className={`rounded-full px-1.5 text-[11px] leading-5 font-semibold tabular-nums ${i.count === "lowStock" ? "bg-orange/90 text-white" : "bg-white text-green"}`}>
                          {n > 99 ? "99+" : n}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function Brand() {
  return (
    <Link href="/admin" className="flex items-center gap-2 px-5 py-4">
      <span className="grid size-8 place-items-center rounded-lg bg-cream">
        <Mark className="h-6 w-auto" />
      </span>
      <span className="leading-tight">
        <span className="block text-sm font-semibold text-white">Gramer Swad</span>
        <span className="block text-[11px] text-white/60">Admin</span>
      </span>
    </Link>
  );
}

function Footer({ name, role, logout }: { name: string; role: StaffRole; logout: () => Promise<void> }) {
  return (
    <div className="border-t border-white/10 px-4 py-3 text-sm">
      <a href="/" target="_blank" rel="noreferrer" className="mb-2 flex items-center gap-2 text-white/70 hover:text-white">
        <ExternalLink className="size-4" /> View shop
      </a>
      <div className="flex items-center justify-between gap-2">
        <Link href="/admin/account" className="min-w-0 rounded hover:bg-white/10" title="My account">
          <p className="truncate font-medium text-white">{name}</p>
          <p className="text-[11px] text-white/60 capitalize">{role.toLowerCase()} · my account</p>
        </Link>
        <form action={logout}>
          <button className="rounded-lg p-2 text-white/70 hover:bg-white/10 hover:text-white" aria-label="Sign out" title="Sign out">
            <LogOut className="size-4" />
          </button>
        </form>
      </div>
    </div>
  );
}

export function AdminShell({
  children,
  staff,
  counts,
  logout,
}: {
  children: React.ReactNode;
  staff: { name: string; role: StaffRole };
  counts: NavCounts;
  logout: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const [openPath, setOpenPath] = useState(path);
  if (path !== openPath) {
    setOpenPath(path);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="min-h-screen lg:pl-60">
      <a href="#admin-main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">
        Skip to content
      </a>
      {/* desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-green-dark print:hidden lg:flex">
        <Brand />
        <div className="flex-1 overflow-y-auto">
          <NavList role={staff.role} counts={counts} />
        </div>
        <Footer name={staff.name} role={staff.role} logout={logout} />
      </aside>

      {/* mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-line bg-white/95 px-3 py-2 backdrop-blur print:hidden lg:hidden">
        <button onClick={() => setOpen(true)} className="rounded-lg p-2 hover:bg-black/5" aria-label="Open menu" aria-expanded={open}>
          <Menu className="size-5" />
        </button>
        <Link href="/admin" className="font-semibold">
          Gramer Swad admin
        </Link>
        {counts.pending > 0 && (
          <Link href="/admin/orders?status=PENDING" className="ml-auto rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900">
            {counts.pending} to confirm
          </Link>
        )}
      </header>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="animate-fade absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-green-dark">
            <div className="flex items-center justify-between pr-2">
              <Brand />
              <button onClick={() => setOpen(false)} className="rounded-lg p-2 text-white/80 hover:bg-white/10" aria-label="Close menu">
                <X className="size-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <NavList role={staff.role} counts={counts} onNavigate={() => setOpen(false)} />
            </div>
            <Footer name={staff.name} role={staff.role} logout={logout} />
          </aside>
        </div>
      )}
      <main id="admin-main" className="mx-auto max-w-[1400px] px-3 py-5 sm:px-5 lg:px-8 lg:py-7 print:p-0">
        {children}
      </main>
    </div>
  );
}
