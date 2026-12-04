"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/** One PageView per client-side navigation (the App Router doesn't reload pages). */
export function PageViews() {
  const pathname = usePathname();
  useEffect(() => {
    const t = setTimeout(() => {
      window.fbq?.("track", "PageView");
      window.gtag?.("event", "page_view", { page_path: pathname, page_location: window.location.href, page_title: document.title });
    }, 50);
    return () => clearTimeout(t);
  }, [pathname]);
  return null;
}
