import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="text-5xl font-extrabold text-green">৪০৪</p>
      <h1 className="text-xl font-bold">পাতাটি খুঁজে পাওয়া যায়নি</h1>
      <Link href="/" className="btn-green mt-2">
        হোমে যান
      </Link>
    </main>
  );
}
