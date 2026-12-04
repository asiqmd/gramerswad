/** Client-safe helpers for landing pages. */

export type Faq = { q: string; a: string };
export type Video = { kind: "youtube"; id: string } | { kind: "facebook"; href: string } | { kind: "file"; src: string };

/** Turns a pasted YouTube / Facebook / .mp4 link into something we can embed. Anything else → null. */
export function parseVideo(raw: string | null | undefined): Video | null {
  const v = raw?.trim();
  if (!v) return null;
  let url: URL;
  try {
    url = new URL(v);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.replace(/^(www|m)\./, "");
  const ytId = (s: string | null | undefined) => (s && /^[\w-]{11}$/.test(s) ? s : null);
  if (host === "youtu.be") {
    const id = ytId(url.pathname.slice(1).split("/")[0]);
    return id ? { kind: "youtube", id } : null;
  }
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const id = ytId(url.searchParams.get("v")) ?? ytId(url.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{11})/)?.[1]);
    return id ? { kind: "youtube", id } : null;
  }
  if (host === "facebook.com" || host === "fb.watch") {
    return { kind: "facebook", href: url.toString() };
  }
  if (/\.(mp4|webm)$/i.test(url.pathname)) return { kind: "file", src: url.toString() };
  return null;
}
