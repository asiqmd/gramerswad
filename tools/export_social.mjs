/**
 * Export the গ্রামের স্বাদ social media kit (JPG / PNG) to brand/social/.
 *
 * Run from the project root:  node tools/export_social.mjs
 *
 * Uses the logo SVGs from brand/logo/ (written by tools/export_logos.py) and the photos in
 * assets/img/. Pages are drawn in Playwright's Chromium with the brand fonts loaded from
 * Google Fonts, so it needs an internet connection.
 */
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "brand", "social");

const C = {
  green: "#1D5A2C",
  greenDk: "#143F1F",
  orange: "#E2732F",
  orangeDk: "#B5541A",
  leaf: "#6BA539",
  cream: "#F7F1E3",
  ink: "#1B1F16",
  white: "#FFFFFF",
};
const FONTS =
  "https://fonts.googleapis.com/css2?family=Anek+Bangla:wght@500;600;700;800&family=Hind+Siliguri:wght@400;500;600;700&family=Noto+Serif+Bengali:wght@700;800&display=swap";

const SITE = "gramerswad.com";
const SLOGAN = "গ্রামের স্বাদ, গ্রামের দামে";
const DIRECT = "গ্রাম থেকে সরাসরি আপনার ঘরে";
const COD = "সারা দেশে ক্যাশ অন ডেলিভারি";
const RANGE = "চাল · ডাল · সরিষার তেল · মধু · খেজুর গুড় · ঘি";

// ---- inputs
const read = (rel) => readFileSync(join(ROOT, rel), "utf8");
const viewBox = (rel) => read(rel).match(/viewBox="([\d.\s-]+)"/)[1].split(/\s+/).map(Number);
/** An SVG file inlined so its text uses the page's web fonts; it fills its container's width. */
const svg = (rel) => read(rel).replace(/ width="[\d.]+" height="[\d.]+"/, ' style="display:block;width:100%;height:auto"');
const photo = (name) => `data:image/jpeg;base64,${readFileSync(join(ROOT, "assets", "img", `${name}.jpg`)).toString("base64")}`;
const L = (name) => `brand/logo/${name}`;

// ---- page shell
const html = (w, h, body, bg) => `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="${FONTS}">
<style>
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${w}px;height:${h}px;overflow:hidden;background:${bg}}
body{position:relative;font-family:'Hind Siliguri',sans-serif;color:${C.ink};-webkit-font-smoothing:antialiased}
.serif{font-family:'Noto Serif Bengali',serif;font-weight:800}
.head{font-family:'Anek Bangla',sans-serif;font-weight:700}
.abs{position:absolute}
.cover{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.pill{display:inline-flex;align-items:center;border-radius:999px;padding:.42em 1.05em .5em;font-family:'Anek Bangla',sans-serif;font-weight:700;line-height:1;white-space:nowrap}
.center{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
</style></head><body>${body}</body></html>`;

const FONT_CHECKS = ["800 40px 'Noto Serif Bengali'", "700 40px 'Anek Bangla'", "800 40px 'Anek Bangla'", "500 40px 'Hind Siliguri'", "600 40px 'Hind Siliguri'"];

let browser;
const made = [];

async function render(name, w, h, body, { bg = C.cream, scale = 1, png = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
  const page = await ctx.newPage();
  await page.setContent(html(w, h, body, png ? "transparent" : bg), { waitUntil: "networkidle" });
  const missing = await page.evaluate(async (checks) => {
    await Promise.all(checks.map((f) => document.fonts.load(f, "গ্রামের স্বাদ")));
    await document.fonts.ready;
    return checks.filter((f) => !document.fonts.check(f, "গ্রামের স্বাদ"));
  }, FONT_CHECKS);
  if (missing.length) throw new Error(`fonts did not load (${missing.join(", ")}); check the internet connection`);
  await page.screenshot({ path: join(OUT, name), type: png ? "png" : "jpeg", quality: png ? undefined : 92, omitBackground: png });
  await ctx.close();
  made.push(`${name}  ${Math.round(w * scale)}×${Math.round(h * scale)}`);
}

// ---- logos: JPG on a solid background and PNG with a transparent background
async function logos() {
  const list = [
    // name, svg, target width (px), JPG background
    ["logo-horizontal", L("lockup/logo-horizontal-full.svg"), 2400, C.white],
    ["logo-horizontal-tagline", L("lockup/logo-horizontal-tagline-full.svg"), 2400, C.white],
    ["logo-stacked", L("lockup/logo-stacked-full.svg"), 2000, C.white],
    ["logo-stacked-tagline", L("lockup/logo-stacked-tagline-full.svg"), 2000, C.white],
    ["logo-horizontal-reverse", L("lockup/logo-horizontal-reverse.svg"), 2400, C.green],
    ["logo-stacked-tagline-reverse", L("lockup/logo-stacked-tagline-reverse.svg"), 2000, C.green],
    ["mark", L("mark/mark-full-square.svg"), 2000, C.white],
    ["mark-reverse", L("mark/mark-reverse-square.svg"), 2000, C.green],
  ];
  for (const [name, file, target, bg] of list) {
    const [, , vw, vh] = viewBox(file);
    const pad = Math.round(Math.max(vw, vh) * 0.08); // breathing room around the artwork
    const w = Math.round(vw) + 2 * pad;
    const h = Math.round(vh) + 2 * pad;
    const body = `<div style="width:${Math.round(vw)}px;margin:${pad}px">${svg(file)}</div>`;
    await render(`logo/${name}.jpg`, w, h, body, { bg, scale: target / w });
    await render(`logo/${name}.png`, w, h, body, { png: true, scale: target / w });
  }
}

// ---- profile pictures (Facebook, Instagram, WhatsApp, YouTube): 1080 square, safe inside a circle
async function profiles() {
  const pic = (file) => `<div class="abs center" style="inset:0"><div style="width:780px;margin-top:-20px">${svg(file)}</div></div>`;
  await render("profile/profile-cream.jpg", 1080, 1080, pic(L("mark/mark-full-square.svg")), { bg: C.cream });
  await render("profile/profile-green.jpg", 1080, 1080, pic(L("mark/mark-reverse-square.svg")), { bg: C.green });
  await render("profile/profile-orange.jpg", 1080, 1080, pic(L("mark/mark-on-orange-square.svg")), { bg: C.orange });
}

// ---- Facebook page cover: 1640×924 (the full image shows on phones; computers show the middle 1640×624)
async function facebookCover() {
  const body = `
  <img class="cover" src="${photo("village")}" style="object-position:70% 55%">
  <div class="abs" style="inset:0;background:linear-gradient(90deg,rgba(20,63,31,.97) 0%,rgba(20,63,31,.93) 36%,rgba(20,63,31,.45) 58%,rgba(20,63,31,0) 74%)"></div>
  <div class="abs" style="left:96px;top:150px;width:900px;height:624px;display:flex;flex-direction:column;justify-content:center;gap:26px">
    <div style="width:640px;margin-left:-18px">${svg(L("lockup/logo-horizontal-tagline-reverse.svg"))}</div>
    <p class="head" style="font-size:48px;color:${C.cream};line-height:1.25">${DIRECT}</p>
    <p style="font-size:30px;font-weight:500;color:rgba(247,241,227,.85)">${RANGE}</p>
    <div style="display:flex;gap:26px;align-items:center;margin-top:10px">
      <span class="pill" style="background:${C.orange};color:#fff;font-size:30px">${COD}</span>
      <span class="head" style="font-size:36px;color:${C.cream}">${SITE}</span>
    </div>
  </div>`;
  await render("cover/facebook-cover.jpg", 1640, 924, body);
}

// ---- YouTube channel banner: 2560×1440, everything important in the middle 1546×423
async function youtubeBanner() {
  const body = `
  <img class="cover" src="${photo("mustard")}" style="filter:blur(2px) saturate(1.05);transform:scale(1.02)">
  <div class="abs" style="inset:0;background:radial-gradient(ellipse at center,rgba(20,63,31,.78) 0%,rgba(20,63,31,.62) 45%,rgba(20,63,31,.35) 100%)"></div>
  <div class="abs center" style="left:507px;top:508px;width:1546px;height:423px;gap:22px">
    <div style="width:860px">${svg(L("lockup/logo-horizontal-tagline-reverse.svg"))}</div>
    <div style="display:flex;gap:30px;align-items:center">
      <span class="pill" style="background:${C.orange};color:#fff;font-size:34px">${COD}</span>
      <span class="head" style="font-size:42px;color:${C.cream}">${SITE}</span>
    </div>
  </div>`;
  await render("cover/youtube-banner.jpg", 2560, 1440, body);
}

// ---- link preview for gramerswad.com (Facebook, WhatsApp, Messenger): 1200×630
async function shareImage() {
  const body = `
  <img class="abs" src="${photo("still")}" style="right:0;top:0;width:680px;height:630px;object-fit:cover;object-position:40% 50%">
  <div class="abs" style="left:0;top:0;width:560px;height:630px;background:${C.cream}"></div>
  <svg class="abs" style="left:540px;top:0" width="60" height="630" viewBox="0 0 60 630"><path d="M0 0 H20 C60 160 0 300 40 420 C55 480 30 560 20 630 H0 Z" fill="${C.cream}"/></svg>
  <div class="abs center" style="left:0;top:0;width:560px;height:630px;gap:22px">
    <div style="width:380px">${svg(L("lockup/logo-stacked-tagline-full.svg"))}</div>
    <span class="pill" style="background:${C.green};color:${C.cream};font-size:26px">${SITE}</span>
    <p class="head" style="font-size:24px;color:${C.orangeDk}">${COD}</p>
  </div>`;
  await render("share/share-image.jpg", 1200, 630, body);
}

// ---- feed posts
async function posts() {
  const square = `
  <img class="abs" src="${photo("still")}" style="left:0;top:0;width:1080px;height:640px;object-fit:cover;object-position:50% 45%">
  <div class="abs" style="left:40px;top:40px;background:${C.cream};border-radius:22px;padding:14px 22px 10px;box-shadow:0 8px 28px rgba(0,0,0,.18)">
    <div style="width:300px">${svg(L("lockup/logo-horizontal-full.svg"))}</div>
  </div>
  <div class="abs" style="left:0;top:640px;width:1080px;height:440px;background:${C.cream};padding:50px 64px 0">
    <h1 class="serif" style="font-size:62px;line-height:1.3;color:${C.green}">গ্রামের খাঁটি খাবার,<br>এখন অনলাইনে</h1>
    <p style="font-size:31px;font-weight:500;margin-top:14px;color:${C.ink}">${DIRECT}</p>
    <div style="display:flex;gap:24px;align-items:center;margin-top:34px">
      <span class="pill" style="background:${C.orange};color:#fff;font-size:32px">অর্ডার করুন: ${SITE}</span>
      <span class="head" style="font-size:28px;color:${C.green}">ক্যাশ অন ডেলিভারি</span>
    </div>
  </div>`;
  await render("post/post-welcome-square.jpg", 1080, 1080, square);

  const portrait = `
  <img class="abs" src="${photo("courtyard")}" style="left:0;top:0;width:1080px;height:690px;object-fit:cover;object-position:40% 50%">
  <div class="abs" style="left:0;top:690px;width:1080px;height:660px;background:${C.green};padding:0 70px 150px;display:flex;flex-direction:column;justify-content:center">
    <h1 class="serif" style="font-size:72px;line-height:1.32;color:${C.cream}">গ্রাম থেকে সরাসরি<br>আপনার ঘরে</h1>
    <p style="font-size:34px;font-weight:500;margin-top:22px;color:rgba(247,241,227,.85)">${RANGE}</p>
  </div>
  <div class="abs" style="left:70px;right:70px;bottom:64px;padding-top:40px;border-top:2px solid rgba(247,241,227,.18);display:flex;align-items:center;justify-content:space-between">
    <div style="width:330px;margin-left:-14px">${svg(L("lockup/logo-horizontal-reverse.svg"))}</div>
    <span class="pill" style="background:${C.orange};color:#fff;font-size:32px">অর্ডার করুন: ${SITE}</span>
  </div>`;
  await render("post/post-direct-portrait.jpg", 1080, 1350, portrait);
}

// ---- story: 1080×1920, top and bottom 250px kept clear of Instagram's buttons
async function story() {
  const body = `
  <div class="abs" style="inset:0;background:radial-gradient(ellipse at 50% 40%,${C.green} 0%,${C.greenDk} 100%)"></div>
  <div class="abs center" style="inset:0;padding:250px 80px;gap:56px">
    <div style="width:470px">${svg(L("lockup/logo-stacked-tagline-reverse.svg"))}</div>
    <img src="${photo("still")}" style="width:920px;height:560px;object-fit:cover;border-radius:36px;border:10px solid ${C.cream};box-shadow:0 20px 60px rgba(0,0,0,.35)">
    <div class="center" style="gap:20px">
      <h1 class="serif" style="font-size:76px;line-height:1.3;color:${C.cream}">${SLOGAN}</h1>
      <p class="head" style="font-size:38px;color:rgba(247,241,227,.88)">${COD}</p>
    </div>
    <span class="pill" style="background:${C.orange};color:#fff;font-size:44px">অর্ডার করুন: ${SITE}</span>
  </div>`;
  await render("story/story-order.jpg", 1080, 1920, body);
}

// ---- Instagram story highlight covers: 1080×1920, the circle shows the middle
async function highlights() {
  const items = [
    ["offer", "অফার"],
    ["honey", "মধু"],
    ["oil", "তেল"],
    ["gur", "গুড়"],
    ["ghee", "ঘি"],
    ["reviews", "রিভিউ"],
  ];
  const leaf = svg("assets/logo/leaf-light.svg");
  for (const [key, label] of items) {
    const body = `<div class="abs center" style="inset:0;gap:10px">
      <div style="width:150px">${leaf}</div>
      <p class="head" style="font-size:190px;font-weight:800;line-height:1.1;color:${C.cream}">${label}</p>
    </div>`;
    await render(`highlight/highlight-${key}.jpg`, 1080, 1920, body, { bg: C.green });
  }
  await render(
    "highlight/highlight-brand.jpg",
    1080,
    1920,
    `<div class="abs center" style="inset:0"><div style="width:640px">${svg(L("mark/mark-reverse-square.svg"))}</div></div>`,
    { bg: C.green },
  );
}

async function main() {
  for (const d of ["logo", "profile", "cover", "share", "post", "story", "highlight"]) mkdirSync(join(OUT, d), { recursive: true });
  browser = await chromium.launch();
  try {
    await logos();
    await profiles();
    await facebookCover();
    await youtubeBanner();
    await shareImage();
    await posts();
    await story();
    await highlights();
  } finally {
    await browser.close();
  }
  console.log(`${made.length} files written to brand/social/\n  ${made.join("\n  ")}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
