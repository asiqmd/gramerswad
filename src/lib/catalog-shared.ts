/** Catalogue constants safe to import in client components. */
export type SortKey = "popular" | "new" | "price-asc" | "price-desc";

export const SORTS: { key: SortKey; label: string }[] = [
  { key: "popular", label: "জনপ্রিয়" },
  { key: "new", label: "নতুন" },
  { key: "price-asc", label: "দাম: কম থেকে বেশি" },
  { key: "price-desc", label: "দাম: বেশি থেকে কম" },
];

export function parseSort(v: string | undefined | null): SortKey {
  return SORTS.some((s) => s.key === v) ? (v as SortKey) : "popular";
}
