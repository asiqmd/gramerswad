import Link from "next/link";
import { Suspense } from "react";
import { ChevronDown, Phone, Truck, User } from "lucide-react";
import { getNavCategories } from "@/lib/catalog";
import { getCachedSettings } from "@/lib/settings-cache";
import { bnDigits } from "@/lib/bn";
import { Logo } from "./logo";
import { SearchBox } from "./search-box";
import { CartButton, MobileMenu } from "./header-client";

export async function Header() {
  const [cats, s] = await Promise.all([getNavCategories(), getCachedSettings()]);
  return (
    <header className="sticky top-0 z-40 bg-white shadow-[0_1px_0_var(--color-line)]">
      {s.announcement && (
        <div className="bg-green-dark text-cream">
          <div className="container-x flex h-8 items-center justify-center gap-4 text-[13px] sm:justify-between">
            <p className="truncate">{s.announcement}</p>
            {s.hotline && (
              <a href={`tel:${s.hotline}`} className="hidden items-center gap-1.5 font-semibold hover:underline sm:flex">
                <Phone className="size-3.5" aria-hidden /> অর্ডার করতে কল করুন: {bnDigits(s.hotline)}
              </a>
            )}
          </div>
        </div>
      )}
      <div className="container-x flex h-16 items-center gap-2 sm:gap-4">
        <MobileMenu categories={cats} hotline={s.hotline} />
        <Logo />
        <Suspense fallback={<div className="hidden h-11 flex-1 md:block" />}>
          <SearchBox className="mx-auto hidden max-w-xl flex-1 md:block" />
        </Suspense>
        <nav className="ml-auto flex items-center gap-1" aria-label="অ্যাকাউন্ট">
          <Link href="/track" className="hidden items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium hover:bg-black/5 lg:flex">
            <Truck className="size-5 text-green" aria-hidden /> অর্ডার ট্র্যাক
          </Link>
          <Link href="/account" className="hidden items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium hover:bg-black/5 md:flex">
            <User className="size-5 text-green" aria-hidden /> <span className="hidden lg:inline">আমার অর্ডার</span>
          </Link>
          <CartButton />
        </nav>
      </div>
      <div className="container-x pb-2 md:hidden">
        <Suspense fallback={<div className="h-11" />}>
          <SearchBox />
        </Suspense>
      </div>
      <nav className="hidden bg-green text-white lg:block" aria-label="ক্যাটাগরি">
        <ul className="container-x flex h-11 items-stretch gap-0.5 text-[15px] font-medium">
          <li className="flex">
            <Link href="/collections/all" className="flex items-center px-3 hover:bg-green-dark">
              সব পণ্য
            </Link>
          </li>
          {cats.map((c) => (
            <li key={c.id} className="group relative flex">
              <Link href={`/collections/${c.slug}`} className="flex items-center gap-1 px-3 hover:bg-green-dark">
                {c.name}
                {c.children.length > 0 && <ChevronDown className="size-3.5 opacity-80" aria-hidden />}
              </Link>
              {c.children.length > 0 && (
                <ul className="invisible absolute top-full left-0 z-50 min-w-52 rounded-b-lg bg-white py-1.5 text-ink opacity-0 shadow-pop transition group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
                  {c.children.map((ch) => (
                    <li key={ch.id}>
                      <Link href={`/collections/${ch.slug}`} className="block px-4 py-2 text-[15px] hover:bg-cream hover:text-green">
                        {ch.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
          <li className="ml-auto flex">
            <Link href="/offers" className="my-1.5 flex items-center rounded-md bg-orange px-3 font-semibold hover:bg-orange-dark">
              অফার
            </Link>
          </li>
        </ul>
      </nav>
    </header>
  );
}
