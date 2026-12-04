/**
 * Seed: delivery zones, 64 districts + Dhaka thanas, store settings, the owner account, and
 * (only into an empty catalogue) a sample catalogue with brand-styled pack shots.
 *
 *   pnpm prisma db seed                 # everything
 *   SEED_SAMPLE=0 pnpm prisma db seed   # locations, settings and owner only (production)
 *
 * Safe to run again: locations are upserted; the catalogue is only added when there are no products.
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { db } from "../src/lib/db";
import { DISTRICTS, DHAKA_THANAS, ZONES } from "../src/lib/data/bd-locations";
import { packshotSvg, type PackKind } from "../src/lib/packshot";
import { saveImage } from "../src/lib/media";
import { DEFAULT_SETTINGS } from "../src/lib/settings";
import { PAGES } from "./seed-pages";

const tk = (n: number) => Math.round(n * 100);

async function seedLocations() {
  const zoneId: Record<string, number> = {};
  for (const z of ZONES) {
    const row = await db.deliveryZone.upsert({
      where: { code: z.code },
      create: { ...z, baseWeightGrams: 1000 },
      update: { name: z.name, sortOrder: z.sortOrder },
    });
    zoneId[z.code] = row.id;
  }
  for (const [name, bnName, , zone] of DISTRICTS) {
    await db.district.upsert({
      where: { name },
      create: { name, bnName, zoneId: zoneId[zone] },
      update: { bnName },
    });
  }
  const dhaka = await db.district.findUniqueOrThrow({ where: { name: "Dhaka" } });
  for (const [name, bnName, zone] of DHAKA_THANAS) {
    await db.thana.upsert({
      where: { districtId_name: { districtId: dhaka.id, name } },
      create: { districtId: dhaka.id, name, bnName, zoneId: zone ? zoneId[zone] : null },
      update: { bnName },
    });
  }
  console.log(`zones ${ZONES.length}, districts ${DISTRICTS.length}, Dhaka thanas ${DHAKA_THANAS.length}`);
}

async function seedSettingsAndOwner() {
  const existing = await db.setting.findUnique({ where: { key: "store" } });
  if (!existing) await db.setting.create({ data: { key: "store", value: DEFAULT_SETTINGS } });

  const staffCount = await db.staffUser.count();
  if (!staffCount) {
    const email = (process.env.ADMIN_EMAIL || "owner@gramerswad.com").toLowerCase();
    const password = process.env.ADMIN_PASSWORD || "";
    if (password.length < 10 || /^change[-_]?me/i.test(password)) {
      throw new Error("Set ADMIN_PASSWORD in .env to a password of at least 10 characters before the first seed.");
    }
    await db.staffUser.create({
      data: { email, name: "Owner", role: "OWNER", passwordHash: await bcrypt.hash(password, 12) },
    });
    console.log(`owner account: ${email} (password from ADMIN_PASSWORD)`);
  }

  for (const p of PAGES) {
    await db.page.upsert({ where: { slug: p.slug }, create: p, update: {} });
  }
}

// ───────────────────────────── sample catalogue ─────────────────────────────

type V = { label: string; sku: string; price: number; compare?: number; grams: number; stock: number };
type P = {
  slug: string;
  name: string;
  nameEn: string;
  cat: string;
  kind: PackKind;
  content: string;
  short: string;
  desc: string;
  origin?: string;
  ingredients?: string;
  shelfLife?: string;
  storage?: string;
  featured?: boolean;
  best?: boolean;
  isNew?: boolean;
  free?: boolean;
  variants: V[];
};

const CATEGORIES = [
  { slug: "chal-dal", name: "চাল ও ডাল", nameEn: "Rice & Lentils", band: "#1D5A2C" },
  { slug: "tel-ghee", name: "তেল ও ঘি", nameEn: "Oil & Ghee", band: "#B5541A" },
  { slug: "modhu", name: "মধু", nameEn: "Honey", band: "#E2732F" },
  { slug: "gur", name: "গুড়", nameEn: "Jaggery", band: "#6B3A14" },
  { slug: "khejur", name: "খেজুর", nameEn: "Dates", band: "#4A2412" },
  { slug: "badam-beej", name: "বাদাম ও বীজ", nameEn: "Nuts & Seeds", band: "#6BA539" },
  { slug: "moshla", name: "মশলা", nameEn: "Spices", band: "#B5281C" },
  { slug: "achar", name: "আচার", nameEn: "Pickles", band: "#8A4A1C" },
  { slug: "combo", name: "কম্বো প্যাক", nameEn: "Combos", band: "#1D5A2C" },
];

const PRODUCTS: P[] = [
  {
    slug: "kalijira-chal", name: "কালিজিরা চাল", nameEn: "Kalijira Rice", cat: "chal-dal", kind: "pouch", content: "#F1E8D2",
    short: "ছোট দানার সুগন্ধি চাল — পোলাও, পায়েস আর খিচুড়ির জন্য।",
    desc: "নেত্রকোণার কৃষকদের কাছ থেকে সংগ্রহ করা কালিজিরা চাল। ছোট দানা, হালকা সুগন্ধ। রান্নার আগে ২০ মিনিট ভিজিয়ে রাখলে দানা ঝরঝরে হয়।",
    origin: "নেত্রকোণা", ingredients: "কালিজিরা ধানের চাল", shelfLife: "প্যাকেটের তারিখ থেকে ১২ মাস", storage: "শুকনো, বায়ুরোধী পাত্রে রাখুন",
    featured: true, best: true,
    variants: [
      { label: "১ কেজি", sku: "RICE-KJ-1", price: 220, compare: 240, grams: 1050, stock: 60 },
      { label: "৫ কেজি", sku: "RICE-KJ-5", price: 1050, compare: 1200, grams: 5100, stock: 20 },
    ],
  },
  {
    slug: "dheki-chhata-lal-chal", name: "ঢেঁকি ছাঁটা লাল চাল", nameEn: "Hand-pounded Red Rice", cat: "chal-dal", kind: "sack", content: "#B5654A",
    short: "ঢেঁকিতে ছাঁটা, কুঁড়াসহ লাল চাল।",
    desc: "ঢেঁকিতে ছাঁটা হয় বলে চালের লাল আবরণ থেকে যায়। ভাত একটু শক্ত আর বাদামি হয়; ভাত রাঁধার আগে ৩০ মিনিট ভিজিয়ে নিন।",
    origin: "দিনাজপুর", ingredients: "লাল ধানের চাল", shelfLife: "৬ মাস", storage: "শুকনো জায়গায় রাখুন",
    isNew: true,
    variants: [
      { label: "১ কেজি", sku: "RICE-RED-1", price: 150, grams: 1050, stock: 50 },
      { label: "৫ কেজি", sku: "RICE-RED-5", price: 720, compare: 750, grams: 5100, stock: 15 },
    ],
  },
  {
    slug: "deshi-moshur-dal", name: "দেশি মসুর ডাল", nameEn: "Local Red Lentils", cat: "chal-dal", kind: "pouch", content: "#E0883B",
    short: "ছোট দানার দেশি মসুর, তাড়াতাড়ি সেদ্ধ হয়।",
    desc: "দেশি জাতের ছোট দানার মসুর ডাল। পালিশ ছাড়া, তাই রঙ একটু অসমান হতে পারে।",
    origin: "ফরিদপুর", ingredients: "মসুর ডাল", shelfLife: "৯ মাস", storage: "বায়ুরোধী পাত্রে রাখুন",
    best: true,
    variants: [{ label: "১ কেজি", sku: "DAL-MSR-1", price: 170, grams: 1030, stock: 70 }],
  },
  {
    slug: "sonamug-dal", name: "সোনামুগ ডাল", nameEn: "Sonamug Lentils", cat: "chal-dal", kind: "pouch", content: "#E6C64A",
    short: "ভাজা সোনামুগ, খিচুড়ি আর ডালের জন্য।",
    desc: "হালকা ভেজে নেওয়া সোনামুগ ডাল, সুগন্ধ বেশি।",
    origin: "পাবনা", ingredients: "মুগ ডাল", shelfLife: "৬ মাস", storage: "বায়ুরোধী পাত্রে রাখুন",
    variants: [
      { label: "৫০০ গ্রাম", sku: "DAL-MUG-500", price: 120, grams: 520, stock: 40 },
      { label: "১ কেজি", sku: "DAL-MUG-1", price: 230, compare: 240, grams: 1030, stock: 40 },
    ],
  },
  {
    slug: "ghani-sorishar-tel", name: "ঘানি ভাঙা সরিষার তেল", nameEn: "Cold-pressed Mustard Oil", cat: "tel-ghee", kind: "bottle", content: "#D9A21B",
    short: "কাঠের ঘানিতে ভাঙা খাঁটি সরিষার তেল, ঝাঁঝালো ঘ্রাণ।",
    desc: "দেশি সরিষা কাঠের ঘানিতে ধীরে ভাঙা হয়, তাই তেলের ঝাঁঝ আর ঘ্রাণ থাকে। তলানি জমতে পারে, এটা স্বাভাবিক; ব্যবহারের আগে ঝাঁকিয়ে নিন।",
    origin: "সিরাজগঞ্জ", ingredients: "সরিষা", shelfLife: "৯ মাস", storage: "রোদ থেকে দূরে রাখুন",
    featured: true, best: true,
    variants: [
      { label: "১ লিটার", sku: "OIL-MST-1", price: 340, grams: 1100, stock: 80 },
      { label: "২ লিটার", sku: "OIL-MST-2", price: 670, compare: 680, grams: 2150, stock: 40 },
      { label: "৫ লিটার", sku: "OIL-MST-5", price: 1650, compare: 1700, grams: 5300, stock: 12 },
    ],
  },
  {
    slug: "gawa-ghee", name: "গাওয়া ঘি", nameEn: "Cow Ghee", cat: "tel-ghee", kind: "jar", content: "#F2D27A",
    short: "গরুর দুধের মাখন জ্বাল দিয়ে তৈরি দানাদার ঘি।",
    desc: "বাঘাবাড়ির খামারের দুধের মাখন থেকে জ্বাল দিয়ে তৈরি। শীতে জমে দানাদার হয়ে যায়; হালকা গরম পানিতে বয়াম রাখলে গলে যাবে।",
    origin: "সিরাজগঞ্জ (বাঘাবাড়ি)", ingredients: "গরুর দুধের মাখন", shelfLife: "১২ মাস", storage: "শুকনো চামচ ব্যবহার করুন",
    featured: true,
    variants: [
      { label: "২৫০ গ্রাম", sku: "GHEE-250", price: 450, grams: 420, stock: 30 },
      { label: "৫০০ গ্রাম", sku: "GHEE-500", price: 880, compare: 900, grams: 760, stock: 30 },
      { label: "১ কেজি", sku: "GHEE-1", price: 1700, compare: 1800, grams: 1400, stock: 10 },
    ],
  },
  {
    slug: "sundarban-khalisha-modhu", name: "সুন্দরবনের খলিশা ফুলের মধু", nameEn: "Sundarbans Khalisha Honey", cat: "modhu", kind: "jar", content: "#C9801A",
    short: "মৌয়ালদের সংগ্রহ করা সুন্দরবনের প্রাকৃতিক চাকের মধু।",
    desc: "এপ্রিল-মে মাসে সুন্দরবনের খলিশা ফুল থেকে মৌয়ালরা এই মধু সংগ্রহ করেন। পাতলা, হালকা টক-মিষ্টি স্বাদ। প্রাকৃতিক মধু শীতে জমে যেতে পারে।",
    origin: "সাতক্ষীরা (সুন্দরবন)", ingredients: "প্রাকৃতিক মধু", shelfLife: "২৪ মাস", storage: "ফ্রিজে রাখবেন না",
    featured: true, best: true,
    variants: [
      { label: "৫০০ গ্রাম", sku: "HNY-KHL-500", price: 650, compare: 700, grams: 800, stock: 40 },
      { label: "১ কেজি", sku: "HNY-KHL-1", price: 1250, compare: 1350, grams: 1450, stock: 25 },
    ],
  },
  {
    slug: "sorisha-fuler-modhu", name: "সরিষা ফুলের মধু", nameEn: "Mustard Flower Honey", cat: "modhu", kind: "jar", content: "#E0B04A",
    short: "শীতের সরিষা খেত থেকে, জমে ক্রিমের মতো হয়।",
    desc: "সরিষা ফুলের মধু তাড়াতাড়ি জমে সাদাটে ক্রিমের মতো হয়ে যায় — এটাই এর বৈশিষ্ট্য, ভেজালের লক্ষণ নয়।",
    origin: "সিরাজগঞ্জ", ingredients: "প্রাকৃতিক মধু", shelfLife: "২৪ মাস", storage: "ফ্রিজে রাখবেন না",
    variants: [
      { label: "৫০০ গ্রাম", sku: "HNY-MST-500", price: 420, grams: 800, stock: 50 },
      { label: "১ কেজি", sku: "HNY-MST-1", price: 800, compare: 840, grams: 1450, stock: 30 },
    ],
  },
  {
    slug: "khejurer-jhola-gur", name: "খেজুরের ঝোলা গুড়", nameEn: "Date Palm Liquid Jaggery", cat: "gur", kind: "jar", content: "#6B3A14",
    short: "যশোরের গাছিদের হাতে তৈরি তরল খেজুর গুড় (মৌসুমি)।",
    desc: "শীতের ভোরে খেজুরের রস জ্বাল দিয়ে তৈরি ঝোলা গুড়। পিঠা আর পায়েসের জন্য। কোনো চিনি বা রং মেশানো হয় না।",
    origin: "যশোর", ingredients: "খেজুরের রস", shelfLife: "ফ্রিজে ৬ মাস", storage: "খোলার পর ফ্রিজে রাখুন",
    isNew: true, best: true,
    variants: [{ label: "১ কেজি", sku: "GUR-JHL-1", price: 450, compare: 480, grams: 1400, stock: 35 }],
  },
  {
    slug: "khejurer-patali-gur", name: "খেজুরের পাটালি গুড়", nameEn: "Date Palm Patali", cat: "gur", kind: "box", content: "#8A4A1C",
    short: "দানাদার, নরম পাটালি গুড়।",
    desc: "খেজুরের রস ঘন করে ছাঁচে জমিয়ে তৈরি পাটালি। স্বাভাবিক তাপমাত্রায় নরম থাকে।",
    origin: "যশোর", ingredients: "খেজুরের রস", shelfLife: "৩ মাস", storage: "বায়ুরোধী পাত্রে রাখুন",
    isNew: true,
    variants: [{ label: "১ কেজি", sku: "GUR-PTL-1", price: 550, grams: 1100, stock: 30 }],
  },
  {
    slug: "akher-gur", name: "আখের গুড়", nameEn: "Sugarcane Jaggery", cat: "gur", kind: "pouch", content: "#A0622A",
    short: "রাসায়নিক ছাড়া জ্বাল দেওয়া আখের গুড়।",
    desc: "আখের রস জ্বাল দিয়ে তৈরি, হাইড্রোজ বা রং ছাড়া। তাই রং গাঢ় বাদামি।",
    origin: "জয়পুরহাট", ingredients: "আখের রস", shelfLife: "৬ মাস", storage: "শুকনো জায়গায় রাখুন",
    variants: [{ label: "১ কেজি", sku: "GUR-AKH-1", price: 220, grams: 1050, stock: 45 }],
  },
  {
    slug: "ajwa-khejur", name: "আজওয়া খেজুর", nameEn: "Ajwa Dates", cat: "khejur", kind: "box", content: "#3A1C0E",
    short: "মদিনার নরম, কালো আজওয়া খেজুর।",
    desc: "আমদানিকারকের কাছ থেকে সংগ্রহ করা আজওয়া খেজুর, ঠান্ডা জায়গায় রাখুন।",
    origin: "সৌদি আরব", ingredients: "খেজুর", shelfLife: "১২ মাস", storage: "ঠান্ডা, শুকনো জায়গায়",
    featured: true,
    variants: [
      { label: "৫০০ গ্রাম", sku: "DATE-AJW-500", price: 950, compare: 1000, grams: 560, stock: 25 },
      { label: "১ কেজি", sku: "DATE-AJW-1", price: 1850, compare: 1950, grams: 1080, stock: 15 },
    ],
  },
  {
    slug: "medjool-khejur", name: "মেডজুল খেজুর", nameEn: "Medjool Dates", cat: "khejur", kind: "box", content: "#5A2E14",
    short: "বড় আকারের নরম মেডজুল খেজুর।",
    desc: "বড়, মাংসল মেডজুল খেজুর। ইফতার আর উপহারের জন্য।",
    origin: "জর্ডান", ingredients: "খেজুর", shelfLife: "১২ মাস", storage: "ঠান্ডা, শুকনো জায়গায়",
    variants: [{ label: "৫০০ গ্রাম", sku: "DATE-MDJ-500", price: 1100, grams: 560, stock: 20 }],
  },
  {
    slug: "kathbadam", name: "কাঠবাদাম", nameEn: "Almonds", cat: "badam-beej", kind: "pouch", content: "#C08850",
    short: "কাঁচা কাঠবাদাম, ভিজিয়ে খাওয়ার জন্য।",
    desc: "লবণ বা তেল ছাড়া কাঁচা কাঠবাদাম।",
    origin: "আমদানি (যুক্তরাষ্ট্র)", ingredients: "কাঠবাদাম", shelfLife: "৯ মাস", storage: "বায়ুরোধী পাত্রে রাখুন",
    best: true,
    variants: [
      { label: "২৫০ গ্রাম", sku: "NUT-ALM-250", price: 380, grams: 270, stock: 40 },
      { label: "৫০০ গ্রাম", sku: "NUT-ALM-500", price: 740, compare: 760, grams: 520, stock: 30 },
    ],
  },
  {
    slug: "kajubadam", name: "কাজুবাদাম", nameEn: "Cashew Nuts", cat: "badam-beej", kind: "pouch", content: "#E8D3A8",
    short: "পুরো দানার কাঁচা কাজুবাদাম।",
    desc: "ভাঙা দানা বাছাই করা পুরো কাজুবাদাম। রান্না আর নাশতার জন্য।",
    origin: "আমদানি (ভিয়েতনাম)", ingredients: "কাজুবাদাম", shelfLife: "৯ মাস", storage: "বায়ুরোধী পাত্রে রাখুন",
    variants: [
      { label: "২৫০ গ্রাম", sku: "NUT-CSH-250", price: 420, grams: 270, stock: 35 },
      { label: "৫০০ গ্রাম", sku: "NUT-CSH-500", price: 820, grams: 520, stock: 20 },
    ],
  },
  {
    slug: "kalojira", name: "কালোজিরা", nameEn: "Black Seed", cat: "badam-beej", kind: "tin", content: "#222222",
    short: "পরিষ্কার করা দেশি কালোজিরা।",
    desc: "ধুলা আর খোসা বাছাই করা দেশি কালোজিরা।",
    origin: "ফরিদপুর", ingredients: "কালোজিরা", shelfLife: "১২ মাস", storage: "বায়ুরোধী পাত্রে রাখুন",
    variants: [{ label: "২৫০ গ্রাম", sku: "SEED-KLJ-250", price: 160, grams: 280, stock: 50 }],
  },
  {
    slug: "holuder-gura", name: "দেশি হলুদের গুঁড়া", nameEn: "Turmeric Powder", cat: "moshla", kind: "pouch", content: "#E0A000",
    short: "শুকনো দেশি হলুদ ভাঙানো গুঁড়া, রং মেশানো নয়।",
    desc: "রোদে শুকানো দেশি হলুদ মেশিনে ভাঙানো। কোনো রং বা চালের গুঁড়া মেশানো হয় না।",
    origin: "বগুড়া", ingredients: "হলুদ", shelfLife: "১২ মাস", storage: "বায়ুরোধী পাত্রে রাখুন",
    variants: [
      { label: "২০০ গ্রাম", sku: "SPC-TUR-200", price: 120, grams: 220, stock: 60 },
      { label: "৫০০ গ্রাম", sku: "SPC-TUR-500", price: 280, grams: 520, stock: 40 },
    ],
  },
  {
    slug: "morich-gura", name: "শুকনো মরিচের গুঁড়া", nameEn: "Chilli Powder", cat: "moshla", kind: "pouch", content: "#B5281C",
    short: "দেশি শুকনো মরিচ ভাঙানো, ঝাল মাঝারি।",
    desc: "বগুড়ার শুকনো মরিচ বাছাই করে ভাঙানো।",
    origin: "বগুড়া", ingredients: "শুকনো মরিচ", shelfLife: "১২ মাস", storage: "বায়ুরোধী পাত্রে রাখুন",
    variants: [{ label: "২০০ গ্রাম", sku: "SPC-CHL-200", price: 140, grams: 220, stock: 60 }],
  },
  {
    slug: "amer-achar", name: "আমের আচার", nameEn: "Mango Pickle", cat: "achar", kind: "jar", content: "#B8741A",
    short: "সরিষার তেলে রোদে দেওয়া টক-ঝাল আমের আচার।",
    desc: "কাঁচা আম, সরিষার তেল আর মশলা দিয়ে ঘরোয়া পদ্ধতিতে তৈরি। কোনো প্রিজারভেটিভ নেই, তাই শুকনো চামচ ব্যবহার করুন।",
    origin: "রাজশাহী", ingredients: "কাঁচা আম, সরিষার তেল, লবণ, মরিচ, পাঁচফোড়ন", shelfLife: "৬ মাস", storage: "শুকনো চামচ ব্যবহার করুন",
    variants: [{ label: "৪০০ গ্রাম", sku: "PKL-MNG-400", price: 280, grams: 650, stock: 30 }],
  },
  {
    slug: "rosuner-achar", name: "রসুনের আচার", nameEn: "Garlic Pickle", cat: "achar", kind: "jar", content: "#C28F4A",
    short: "আস্ত রসুনের ঝাল আচার।",
    desc: "দেশি রসুন সরিষার তেলে রান্না করা আচার।",
    origin: "রাজশাহী", ingredients: "রসুন, সরিষার তেল, লবণ, মরিচ, ভিনেগার", shelfLife: "৬ মাস", storage: "শুকনো চামচ ব্যবহার করুন",
    variants: [{ label: "৪০০ গ্রাম", sku: "PKL-GRL-400", price: 320, grams: 650, stock: 25 }],
  },
];

const COMBOS: { slug: string; name: string; nameEn: string; short: string; price: number; compare: number; free?: boolean; parts: [string, number][] }[] = [
  {
    slug: "shiter-gur-combo", name: "শীতের গুড় কম্বো", nameEn: "Winter Jaggery Combo",
    short: "ঝোলা গুড় ১ কেজি + পাটালি গুড় ১ কেজি — পিঠার মৌসুমের জন্য।",
    price: 950, compare: 1000, free: true, parts: [["GUR-JHL-1", 1], ["GUR-PTL-1", 1]],
  },
  {
    slug: "rannaghor-combo", name: "রান্নাঘর কম্বো", nameEn: "Kitchen Combo",
    short: "সরিষার তেল ২ লিটার + গাওয়া ঘি ৫০০ গ্রাম + হলুদের গুঁড়া ৫০০ গ্রাম।",
    price: 1750, compare: 1830, parts: [["OIL-MST-2", 1], ["GHEE-500", 1], ["SPC-TUR-500", 1]],
  },
  {
    slug: "shokaler-nasta-combo", name: "সকালের নাশতা কম্বো", nameEn: "Breakfast Combo",
    short: "খলিশা মধু ৫০০ গ্রাম + কাঠবাদাম ২৫০ গ্রাম + কালোজিরা ২৫০ গ্রাম।",
    price: 1100, compare: 1190, parts: [["HNY-KHL-500", 1], ["NUT-ALM-250", 1], ["SEED-KLJ-250", 1]],
  },
];

async function seedCatalogue() {
  if ((await db.product.count()) > 0) {
    console.log("catalogue already has products: sample catalogue skipped");
    return;
  }
  const catId: Record<string, number> = {};
  const band: Record<string, string> = {};
  for (const [i, c] of CATEGORIES.entries()) {
    const row = await db.category.create({
      data: { slug: c.slug, name: c.name, nameEn: c.nameEn, sortOrder: i, isFeatured: true },
    });
    catId[c.slug] = row.id;
    band[c.slug] = c.band;
  }
  const brand = await db.brand.create({ data: { name: "গ্রামের স্বাদ", slug: "gramer-swad" } });

  const skuToVariant: Record<string, { id: number; price: number; grams: number }> = {};
  for (const [i, p] of PRODUCTS.entries()) {
    const img = await saveImage(packshotSvg({ kind: p.kind, content: p.content, band: band[p.cat], seed: i + 3 }), "products", {
      name: p.slug,
      maxWidth: 1000,
    });
    const product = await db.product.create({
      data: {
        slug: p.slug,
        name: p.name,
        nameEn: p.nameEn,
        shortDescription: p.short,
        description: p.desc,
        categoryId: catId[p.cat],
        brandId: brand.id,
        isFeatured: !!p.featured,
        isBestSeller: !!p.best,
        isNew: !!p.isNew,
        freeDelivery: !!p.free,
        origin: p.origin,
        ingredients: p.ingredients,
        shelfLife: p.shelfLife,
        storage: p.storage,
        sortOrder: i,
        images: { create: [{ url: img, alt: p.name }] },
      },
    });
    for (const [j, v] of p.variants.entries()) {
      const variant = await db.variant.create({
        data: {
          productId: product.id,
          label: v.label,
          sku: v.sku,
          price: tk(v.price),
          compareAtPrice: v.compare ? tk(v.compare) : null,
          weightGrams: v.grams,
          stockOnHand: v.stock,
          sortOrder: j,
        },
      });
      await db.stockMovement.create({
        data: { variantId: variant.id, onHandDelta: v.stock, onHandAfter: v.stock, reservedAfter: 0, reason: "RESTOCK", note: "Opening stock" },
      });
      skuToVariant[v.sku] = { id: variant.id, price: tk(v.price), grams: v.grams };
    }
    if (i === 0) await db.category.update({ where: { id: catId[p.cat] }, data: { image: img } });
  }

  // one representative image per category
  for (const c of CATEGORIES) {
    const first = await db.product.findFirst({ where: { categoryId: catId[c.slug] }, include: { images: true }, orderBy: { sortOrder: "asc" } });
    if (first?.images[0]) await db.category.update({ where: { id: catId[c.slug] }, data: { image: first.images[0].url } });
  }

  for (const [i, c] of COMBOS.entries()) {
    const img = await saveImage(packshotSvg({ kind: "box", content: "#E2732F", seed: 40 + i }), "products", { name: c.slug, maxWidth: 1000 });
    const grams = c.parts.reduce((s, [sku, q]) => s + skuToVariant[sku].grams * q, 0);
    const product = await db.product.create({
      data: {
        slug: c.slug,
        name: c.name,
        nameEn: c.nameEn,
        shortDescription: c.short,
        description: c.short + " আলাদা কেনার চেয়ে কম দামে।",
        categoryId: catId["combo"],
        brandId: brand.id,
        isCombo: true,
        isFeatured: true,
        freeDelivery: !!c.free,
        sortOrder: 100 + i,
        images: { create: [{ url: img, alt: c.name }] },
        variants: {
          create: [{ label: "কম্বো", sku: `CMB-${i + 1}`, price: tk(c.price), compareAtPrice: tk(c.compare), weightGrams: grams }],
        },
      },
      include: { variants: true },
    });
    for (const [sku, q] of c.parts) {
      await db.comboItem.create({
        data: { comboVariantId: product.variants[0].id, componentVariantId: skuToVariant[sku].id, quantity: q },
      });
    }
    if (i === 0) await db.category.update({ where: { id: catId["combo"] }, data: { image: img } });
  }

  await db.banner.createMany({
    data: [
      { title: "গ্রামের স্বাদ, গ্রামের দামে", subtitle: "দালাল ছাড়া, গ্রাম থেকে সরাসরি আপনার ঘরে", image: "/img/village.jpg", link: "/collections/all", position: "HERO_MAIN", sortOrder: 0 },
      { title: "শীতের খেজুর গুড় এসে গেছে", subtitle: "যশোরের গাছির হাত থেকে সরাসরি — গ্রামের দামে", image: "/img/courtyard.jpg", link: "/collections/gur", position: "HERO_MAIN", sortOrder: 1 },
      { title: "ঘানি ভাঙা সরিষার তেল", subtitle: "কাঠের ঘানি থেকে সরাসরি আপনার রান্নাঘরে — গ্রামের দামে", image: "/img/mustard.jpg", link: "/products/ghani-sorishar-tel", position: "HERO_MAIN", sortOrder: 2 },
      { title: "কম্বোতে আরও সাশ্রয়", subtitle: "গ্রামের দাম, একসাথে কিনলে আরও কম", image: "/img/still.jpg", link: "/collections/combo", position: "HERO_SIDE", sortOrder: 0 },
    ],
  });

  await db.homeSection.createMany({
    data: [
      { title: "সবচেয়ে বেশি বিক্রি", type: "BEST_SELLING", limit: 10, sortOrder: 0 },
      { title: "মধু", type: "CATEGORY", categoryId: catId["modhu"], limit: 8, sortOrder: 1 },
      { title: "কম্বো অফার", type: "COMBOS", limit: 8, sortOrder: 2 },
      { title: "তেল ও ঘি", type: "CATEGORY", categoryId: catId["tel-ghee"], limit: 8, sortOrder: 3 },
      { title: "নতুন এসেছে", type: "NEW", limit: 8, sortOrder: 4 },
      { title: "গুড়", type: "CATEGORY", categoryId: catId["gur"], limit: 8, sortOrder: 5 },
    ],
  });

  await db.coupon.createMany({
    data: [
      { code: "WELCOME50", type: "FIXED", value: tk(50), minSubtotal: tk(500), perCustomerLimit: 1, description: "প্রথম অর্ডারে ৳৫০ ছাড় (৳৫০০+)" },
      { code: "WINTER10", type: "PERCENT", value: 10, minSubtotal: tk(1000), maxDiscount: tk(200), description: "১০% ছাড়, সর্বোচ্চ ৳২০০ (৳১০০০+)" },
    ],
  });
  console.log(`catalogue: ${PRODUCTS.length} products, ${COMBOS.length} combos, ${CATEGORIES.length} categories`);
}

/** Sample one-product sales pages (skips any slug that already exists). */
async function seedLandings() {
  const pages = [
    {
      slug: "sundarban-khalisha-modhu",
      product: "sundarban-khalisha-modhu",
      title: "সুন্দরবনের খাঁটি খলিশা ফুলের মধু — সরাসরি মৌয়ালের কাছ থেকে",
      subtitle: "কোনো চিনি বা সিরাপ মেশানো নয়। পছন্দ না হলে ডেলিভারির সময়ই ফেরত দিন।",
      badge: "শীতের অফার",
      benefits: ["কোনো চিনি বা সিরাপ মেশানো নয়", "সুন্দরবনের মৌয়ালদের কাছ থেকে সরাসরি", "ফুড-গ্রেড বোতলে লিক-প্রুফ প্যাকিং", "পণ্য হাতে পেয়ে, দেখে তারপর টাকা দিন"],
      body: "## খলিশা ফুলের মধু কেন আলাদা\n\nচৈত্র মাসে সুন্দরবনে খলিশা ফুল ফোটে। এই মধু হালকা রঙের, **মিষ্টি ঘ্রাণের**, আর শীতে জমে যেতে পারে।",
      faqs: [
        { q: "মধু জমে গেছে, এটা কি ভেজাল?", a: "না। খাঁটি মধু শীতে জমে যেতে পারে। কুসুম গরম পানিতে বোতল রাখলে আবার তরল হয়ে যায়।" },
        { q: "কত দিনে ডেলিভারি পাব?", a: "ঢাকার ভেতরে ১-২ দিন, ঢাকার বাইরে ২-৪ দিন।" },
      ],
    },
    {
      slug: "ghani-sorishar-tel",
      product: "ghani-sorishar-tel",
      title: "কাঠের ঘানিতে ভাঙা খাঁটি সরিষার তেল — গ্রামের দামে",
      subtitle: "ঝাঁঝালো ঘ্রাণ, ভর্তা-ভাজি-আচারে সেই পুরোনো স্বাদ।",
      badge: "সবচেয়ে বেশি বিক্রি",
      benefits: ["কাঠের ঘানিতে ধীরে ভাঙা", "কোনো রং বা কেমিক্যাল মেশানো নয়", "সিল করা বোতলে নিরাপদ প্যাকিং", "ক্যাশ অন ডেলিভারি, সারা দেশে"],
      body: null,
      faqs: [{ q: "বোতল ভেঙে গেলে কী হবে?", a: "ডেলিভারির সময় দেখে নিন। ভাঙা বা লিক থাকলে সঙ্গে সঙ্গে ফেরত দিন, কোনো টাকা লাগবে না।" }],
    },
    {
      slug: "khejurer-patali-gur",
      product: "khejurer-patali-gur",
      title: "যশোরের খেজুরের পাটালি গুড় — গাছির হাত থেকে সরাসরি",
      subtitle: "শীতের ভোরের রস জ্বাল দিয়ে বানানো, চিনি মেশানো নয়।",
      badge: "মৌসুমি",
      benefits: ["শীতের টাটকা রস থেকে তৈরি", "চিনি বা হাইড্রোজ মেশানো নয়", "গাছির কাছ থেকে সরাসরি, তাই দাম কম", "পণ্য হাতে পেয়ে টাকা দিন"],
      body: null,
      faqs: [],
    },
  ];
  let made = 0;
  for (const [i, p] of pages.entries()) {
    if (await db.landingPage.findUnique({ where: { slug: p.slug } })) continue;
    const product = await db.product.findUnique({ where: { slug: p.product }, select: { id: true } });
    if (!product) continue;
    const { product: _slug, ...data } = p;
    await db.landingPage.create({ data: { ...data, productId: product.id, sortOrder: i } });
    made++;
  }
  if (made) console.log(`landing pages: ${made}`);
}

async function main() {
  await seedLocations();
  await seedSettingsAndOwner();
  if (process.env.SEED_SAMPLE !== "0") {
    await seedCatalogue();
    await seedLandings();
  }
}

main()
  .then(() => db.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await db.$disconnect();
    process.exit(1);
  });
