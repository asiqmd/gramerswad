"use client";

export async function uploadImage(file: File, folder: "products" | "banners" | "categories" | "brands" | "landing", name?: string): Promise<string> {
  const fd = new FormData();
  fd.set("file", file);
  fd.set("folder", folder);
  if (name) fd.set("name", name);
  const res = await fetch("/admin/upload", { method: "POST", body: fd });
  const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !json.url) throw new Error(json.error ?? "Upload failed.");
  return json.url;
}
