# গ্রামের স্বাদ: social media kit

Made by `node tools/export_social.mjs` (run from the project root, needs internet for the fonts).
Change the script, not the images, then run it again.

## Where each file goes

| File | Size | Use it for |
|---|---|---|
| `profile/profile-cream.jpg` | 1080×1080 | Profile picture: Facebook page, Instagram, WhatsApp Business, YouTube, TikTok. Start with this one |
| `profile/profile-green.jpg`, `profile-orange.jpg` | 1080×1080 | Other colours of the same picture (for example, a seasonal change) |
| `cover/facebook-cover.jpg` | 1640×924 | Facebook page cover. Phones show the whole image. Computers show the middle band, and the text sits inside it |
| `cover/youtube-banner.jpg` | 2560×1440 | YouTube channel banner. The logo sits in YouTube's safe area, so it shows on TV, computer and phone |
| `share/share-image.jpg` | 1200×630 | The picture shown when someone shares a gramerswad.com link (Facebook, WhatsApp, Messenger) |
| `post/post-welcome-square.jpg` | 1080×1080 | First feed post: "গ্রামের খাঁটি খাবার, এখন অনলাইনে" |
| `post/post-direct-portrait.jpg` | 1080×1350 | Feed post (portrait takes more room in the feed): "গ্রাম থেকে সরাসরি আপনার ঘরে" |
| `story/story-order.jpg` | 1080×1920 | Facebook / Instagram story. The top and bottom 250 px stay clear for the app's buttons |
| `highlight/highlight-*.jpg` | 1080×1920 | Instagram story highlight covers: brand, অফার, মধু, তেল, গুড়, ঘি, রিভিউ |
| `logo/*.jpg` | 2000–2400 wide | Logo on a solid background: white (full colour) or green (`-reverse`). For printers, Word, Canva |
| `logo/*.png` | 2000–2400 wide | The same logos with a transparent background, to place on photos and designs |

Logo shapes:
- `logo-horizontal`: the mark and the name side by side.
- `logo-stacked`: the mark above the name.
- `-tagline`: adds "গ্রামের বাড়ির খাঁটি স্বাদ".
- `mark`: the symbol alone.

Use the `-reverse` versions on dark backgrounds.

## Notes
- The photos come from `assets/img/` (1280×720). The Facebook cover and YouTube banner enlarge them, so swap in larger originals there if you have them.
- No phone number is on any image yet. Add it to the script when the hotline is final.
- The round seal (`brand/logo/icon/seal.svg`) is not in this kit. Its curved Bangla text breaks apart when drawn letter by letter along the circle. A designer needs to redraw it with the name outlined.
