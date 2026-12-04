import Link from "next/link";

const ROOF =
  "M14 106 Q24 98 36 90 Q100 30 164 90 Q176 98 186 106 Q182 112 174 112 Q164 106 156 100 Q100 56 44 100 Q36 106 26 112 Q18 112 14 106 Z";

export function Mark({ className = "h-9 w-auto", reverse = false }: { className?: string; reverse?: boolean }) {
  const plant = reverse ? "#F7F1E3" : "#1D5A2C";
  return (
    <svg viewBox="10 52 180 132" className={className} aria-hidden="true">
      <path d={ROOF} fill="#E2732F" stroke="#E2732F" strokeWidth="3" strokeLinejoin="round" />
      <path d="M100 172 L100 112" stroke={plant} strokeWidth="12" strokeLinecap="round" />
      <path d="M100 134 C86 110 62 110 52 120 C64 140 88 142 100 134 Z" fill={plant} stroke={plant} strokeWidth="5" strokeLinejoin="round" />
      <path d="M100 120 C112 96 140 94 150 104 C140 126 114 128 100 120 Z" fill={plant} stroke={plant} strokeWidth="5" strokeLinejoin="round" />
      <path d="M96 131 C84 124 72 121 62 121" stroke={reverse ? "#1D5A2C" : "#fff"} strokeWidth="3.5" fill="none" strokeLinecap="round" />
      <path d="M104 118 C116 111 128 106 140 105" stroke={reverse ? "#1D5A2C" : "#fff"} strokeWidth="3.5" fill="none" strokeLinecap="round" />
      <path d="M54 174 Q100 160 146 174" stroke="#E2732F" strokeWidth="12" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function Logo({ reverse = false, href = "/" }: { reverse?: boolean; href?: string }) {
  return (
    <Link href={href} className="flex shrink-0 items-center gap-2" aria-label="গ্রামের স্বাদ — হোম">
      <Mark className="h-9 w-auto sm:h-10" reverse={reverse} />
      <span
        className={`font-mark text-[22px] leading-none font-extrabold tracking-tight sm:text-[26px] ${reverse ? "text-cream" : "text-green"}`}
        style={{ fontFamily: "var(--font-mark)" }}
      >
        গ্রামের স্বাদ
      </span>
    </Link>
  );
}
