import Link from "next/link";
import { Mark } from "@/components/shop/logo";

export default function NotFound() {
  return (
    <div className="container-x flex flex-col items-center py-20 text-center">
      <Mark className="h-16 w-auto opacity-80" />
      <h1 className="mt-4 text-2xl font-bold">পাতাটি খুঁজে পাওয়া যায়নি</h1>
      <p className="mt-1 text-muted">লিংকটি ভুল হতে পারে, বা পণ্যটি সরিয়ে নেওয়া হয়েছে।</p>
      <div className="mt-5 flex gap-3">
        <Link href="/" className="btn-green">
          হোমে যান
        </Link>
        <Link href="/collections/all" className="btn-outline">
          সব পণ্য
        </Link>
      </div>
    </div>
  );
}
