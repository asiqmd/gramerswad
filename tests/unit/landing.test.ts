import { describe, expect, it } from "vitest";
import { parseVideo } from "@/lib/landing-shared";

describe("parseVideo", () => {
  it.each([
    ["https://www.youtube.com/watch?v=aBcDeFgHiJk", "aBcDeFgHiJk"],
    ["https://youtu.be/aBcDeFgHiJk?t=10", "aBcDeFgHiJk"],
    ["https://m.youtube.com/watch?v=aBcDeFgHiJk&feature=share", "aBcDeFgHiJk"],
    ["https://www.youtube.com/shorts/aBcDeFgHiJk", "aBcDeFgHiJk"],
    ["https://www.youtube.com/embed/aBcDeFgHiJk", "aBcDeFgHiJk"],
  ])("YouTube %s", (url, id) => expect(parseVideo(url)).toEqual({ kind: "youtube", id }));

  it("Facebook video links embed through the Facebook player", () => {
    expect(parseVideo("https://www.facebook.com/gramerswad/videos/123456789/")).toEqual({ kind: "facebook", href: "https://www.facebook.com/gramerswad/videos/123456789/" });
    expect(parseVideo("https://fb.watch/abc123/")?.kind).toBe("facebook");
  });

  it("plays https .mp4 files directly", () => expect(parseVideo("https://cdn.example.com/honey.mp4")).toEqual({ kind: "file", src: "https://cdn.example.com/honey.mp4" }));

  it.each([
    "",
    "not a link",
    "http://www.youtube.com/watch?v=aBcDeFgHiJk", // not https
    "https://www.youtube.com/watch?v=short",
    "https://vimeo.com/12345",
    "javascript:alert(1)",
    "https://evil.example/youtube.com/watch?v=aBcDeFgHiJk",
  ])("rejects %s", (url) => expect(parseVideo(url)).toBeNull());
});
