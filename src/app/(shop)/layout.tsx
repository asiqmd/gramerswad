import { Header } from "@/components/shop/header";
import { Footer } from "@/components/shop/footer";
import { CartDrawer } from "@/components/shop/cart-drawer";
import { FloatingCart, MobileBottomNav } from "@/components/shop/header-client";
import { Analytics } from "@/components/shop/analytics";
import { getCachedSettings } from "@/lib/settings-cache";

// pages read the database at request time (data itself is cached with tags)
export const dynamic = "force-dynamic";

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const s = await getCachedSettings();
  return (
    <>
      <a href="#main" className="sr-only z-50 rounded bg-white px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
        মূল অংশে যান
      </a>
      <Header />
      <main id="main" className="min-h-[60vh] pb-16 md:pb-0">
        {children}
      </main>
      <Footer />
      <CartDrawer freeDeliveryThreshold={s.freeDeliveryThreshold} />
      <FloatingCart />
      <MobileBottomNav />
      <Analytics />
    </>
  );
}
