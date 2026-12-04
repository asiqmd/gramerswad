# গ্রামের স্বাদ (Gramer Swad)

Brand kit for **গ্রামের স্বাদ** — "গ্রামের বাড়ির খাঁটি স্বাদ". Organic and village food: rice, lentils, ghani mustard oil, honey, date-palm jaggery, ghee and pickles. Domain: **gramerswad.com**.

The full visual guideline (logo, variations, colour, type, voice, packaging, digital, stationery, photography) lives on the design canvas: https://claude.ai/artifact/JMmXbkER9w3CfG3F9cfNNY

## What's here

```
brand/
  logo/
    mark/      the thatch-roof + sprout mark, in 5 colour sets, tight and square
    lockup/    stacked, horizontal, with/without tagline, wordmark only (5 colour sets each)
    icon/      app icon, profile circle, round seal
  tokens.json  colours, fonts, usage ratio
  colors.css   the same as CSS variables + Google Fonts import
assets/
  img/         sample village photos (AI-generated, see below)
  logo/        the logo files a website needs
  favicon.svg
tools/
  export_logos.py   regenerates every logo file: python3 tools/export_logos.py
```

## Colour sets

| File suffix  | Use on                          |
|--------------|---------------------------------|
| `full`       | cream or white backgrounds      |
| `reverse`    | the brand green                 |
| `on-orange`  | the brand orange (one colour)   |
| `mono-green` | one-colour print in green       |
| `mono-ink`   | black-only print, stamps, fax   |

## Colours

| Name | HEX | Use |
|---|---|---|
| বনসবুজ Forest Green | `#1D5A2C` | name, headings, dark backgrounds |
| খড়-কমলা Thatch Orange | `#E2732F` | roof, big accents (not small text) |
| কচি পাতা Leaf Green | `#6BA539` | leaf, small accents |
| পোড়া কমলা Burnt Orange | `#B5541A` | small orange text |
| দুধ-সাদা Cream | `#F7F1E3` | main background |
| কালি Ink | `#1B1F16` | body text |

Fonts (Google Fonts, free): **Noto Serif Bengali** 800 for the name and big headlines, **Anek Bangla** for headings and buttons, **Hind Siliguri** for body text.

## Before final print or trademark

- **The name in the lockups is live text** in Noto Serif Bengali. Install that font to view the lockup SVGs correctly, and have a designer outline (vectorise) or custom-draw the name before printing or filing a trademark.
- **The photos in `assets/img/` are AI-generated samples.** Replace them with real photos of your own farms, farmers and products before using them in ads or on the shop.

## Website (shop + admin)

A Next.js 16 + PostgreSQL shop modelled on the big Bangladeshi grocery shops: Bangla storefront, English admin at `/admin`, **cash on delivery only**.

**Shop:** home with banners and product rails, categories with filters, search, product pages (sizes, combos, reviews, WhatsApp/call ordering), cart drawer, one-product landing pages with the order form built in (`/landing/<slug>`, shown in a home page "বিশেষ অফার" section), guest checkout with optional SMS code, delivery fee by zone and weight, coupons, order tracking, "My orders" by phone login, policy pages.

**Admin:** dashboard, orders (confirm → pack → book Steadfast → delivered/returned, bulk actions, invoices and labels, edit before shipping, fraud check, 48-hour handover timer), phone orders, abandoned checkouts, products and combos, categories and brands, inventory with a full stock ledger, customers and blocking, coupons, banners, landing pages (headline, photo, YouTube/Facebook video, benefits, gallery, FAQ, offer countdown; orders and revenue per page), home sections, pages, reviews, delivery zones, settings, staff with roles (owner / manager / packer), reports with CSV export, activity log.

### Run locally

```bash
pnpm install
cp .env.example .env        # then set DATABASE_URL to a local Postgres, SMS_PROVIDER=log, COURIER_PROVIDER=mock
pnpm prisma migrate deploy
SEED_SAMPLE=1 pnpm prisma db seed
pnpm dev                    # http://localhost:3000 and http://localhost:3000/admin
```

```bash
pnpm test        # unit + database tests (needs TEST_DATABASE_URL)
pnpm typecheck
```

### Deploy

See [deploy/README.md](deploy/README.md): Docker Compose on one VPS with automatic HTTPS, courier sync and nightly backups.

### Code map

```
src/app/(shop)/     storefront pages (Bangla)
src/app/admin/      admin panel (English)
src/app/api/        Steadfast webhook, cron endpoints, health check
src/lib/            order-service (every order/stock change), inventory, pricing, courier/, sms/, otp, capi
prisma/             schema, migrations, seed (districts, zones, sample catalogue)
deploy/             Caddyfile, backup and cron scripts
```
