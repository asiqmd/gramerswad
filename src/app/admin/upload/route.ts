import { NextResponse, type NextRequest } from "next/server";
import { getStaff } from "@/lib/session";
import { saveImage } from "@/lib/media";
import { slugify } from "@/lib/admin/action";

const FOLDERS = ["products", "banners", "categories", "brands", "landing"] as const;
const MAX = 12 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/heic", "image/heif", "image/gif"];

/** Image upload for the admin (multipart). Server actions cap bodies at 1 MB; phone photos are bigger. */
export async function POST(req: NextRequest) {
  const staff = await getStaff();
  if (!staff) return NextResponse.json({ error: "Signed out. Reload and sign in again." }, { status: 401 });
  if (staff.role === "PACKER") return NextResponse.json({ error: "You don't have permission to upload images." }, { status: 403 });
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== (req.headers.get("x-forwarded-host") ?? req.headers.get("host"))) {
    return NextResponse.json({ error: "Bad origin" }, { status: 403 });
  }
  const form = await req.formData();
  const file = form.get("file");
  const folder = String(form.get("folder") ?? "products");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file" }, { status: 400 });
  if (!FOLDERS.includes(folder as (typeof FOLDERS)[number])) return NextResponse.json({ error: "Bad folder" }, { status: 400 });
  if (file.size > MAX) return NextResponse.json({ error: "Image is larger than 12 MB." }, { status: 413 });
  if (file.type && !TYPES.includes(file.type)) return NextResponse.json({ error: "Use a JPG, PNG or WebP image." }, { status: 415 });
  try {
    const name = slugify(String(form.get("name") ?? "")).slice(0, 40) || undefined;
    const url = await saveImage(Buffer.from(await file.arrayBuffer()), folder as (typeof FOLDERS)[number], {
      name,
      maxWidth: folder === "banners" || folder === "landing" ? 2000 : 1600,
    });
    return NextResponse.json({ url });
  } catch {
    return NextResponse.json({ error: "That file couldn't be read as an image." }, { status: 422 });
  }
}
