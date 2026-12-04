/**
 * Brand-styled placeholder pack shots (SVG), used for the sample catalogue and as a fallback
 * when a product has no photo yet. No text inside, so they render the same with or without fonts.
 */
export type PackKind = "jar" | "bottle" | "pouch" | "sack" | "box" | "tin";

const C = {
  green: "#1D5A2C",
  orange: "#E2732F",
  leaf: "#6BA539",
  cream: "#F7F1E3",
  kraft: "#D8B98A",
  ink: "#1B1F16",
};

const ROOF =
  "M14 106 Q24 98 36 90 Q100 30 164 90 Q176 98 186 106 Q182 112 174 112 Q164 106 156 100 Q100 56 44 100 Q36 106 26 112 Q18 112 14 106 Z";
const LEAF_L = "M100 134 C86 110 62 110 52 120 C64 140 88 142 100 134 Z";
const LEAF_R = "M100 120 C112 96 140 94 150 104 C140 126 114 128 100 120 Z";

/** Logo mark scaled to `size` px wide, centred on (cx, cy). */
function mark(cx: number, cy: number, size: number, onDark = false) {
  const s = size / 180;
  const plant = onDark ? C.cream : C.green;
  return `<g transform="translate(${cx - 100 * s} ${cy - 118 * s}) scale(${s})">
    <path d="${ROOF}" fill="${C.orange}" stroke="${C.orange}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M100 172 L100 112" stroke="${plant}" stroke-width="12" stroke-linecap="round"/>
    <path d="${LEAF_L}" fill="${plant}" stroke="${plant}" stroke-width="5" stroke-linejoin="round"/>
    <path d="${LEAF_R}" fill="${plant}" stroke="${plant}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M54 174 Q100 160 146 174" stroke="${C.orange}" stroke-width="12" stroke-linecap="round" fill="none"/>
  </g>`;
}

function grains(x: number, y: number, w: number, h: number, color: string, seed: number) {
  let out = "";
  let r = seed;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 26; i++) {
    const gx = x + 8 + rnd() * (w - 16);
    const gy = y + 8 + rnd() * (h - 16);
    const rot = Math.round(rnd() * 180);
    out += `<ellipse cx="${gx.toFixed(1)}" cy="${gy.toFixed(1)}" rx="7" ry="3.4" transform="rotate(${rot} ${gx.toFixed(1)} ${gy.toFixed(1)})" fill="${color}" opacity="0.55"/>`;
  }
  return out;
}

function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v + amt * 255)));
  const r = f((n >> 16) & 255);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return "#" + ((r << 16) | (g << 8) | b).toString(16).padStart(6, "0");
}

export function packshotSvg(opts: { kind: PackKind; content: string; band?: string; seed?: number; bg?: string }) {
  const { kind, content, band = C.green, seed = 7, bg = C.cream } = opts;
  const dark = shade(content, -0.12);
  let body = "";

  if (kind === "jar") {
    body = `
      <rect x="262" y="236" width="276" height="62" rx="14" fill="${C.green}"/>
      <rect x="262" y="236" width="276" height="16" rx="8" fill="${shade(C.green, 0.08)}"/>
      <rect x="240" y="290" width="320" height="380" rx="46" fill="${content}"/>
      <rect x="240" y="290" width="320" height="380" rx="46" fill="url(#glass)"/>
      <rect x="262" y="410" width="276" height="170" rx="16" fill="${C.cream}"/>
      <rect x="262" y="410" width="276" height="26" rx="13" fill="${band}"/>
      ${mark(400, 516, 120)}
      <rect x="270" y="318" width="22" height="300" rx="11" fill="#fff" opacity="0.28"/>`;
  } else if (kind === "bottle") {
    body = `
      <rect x="360" y="132" width="80" height="54" rx="10" fill="${C.green}"/>
      <path d="M368 186 h64 v62 q0 26 40 62 q44 40 44 92 v232 q0 44 -44 44 h-144 q-44 0 -44 -44 v-232 q0 -52 44 -92 q40 -36 40 -62 z" fill="${content}"/>
      <path d="M368 186 h64 v62 q0 26 40 62 q44 40 44 92 v232 q0 44 -44 44 h-144 q-44 0 -44 -44 v-232 q0 -52 44 -92 q40 -36 40 -62 z" fill="url(#glass)"/>
      <rect x="296" y="430" width="208" height="180" rx="14" fill="${C.cream}"/>
      <rect x="296" y="430" width="208" height="24" rx="12" fill="${band}"/>
      ${mark(400, 538, 110)}
      <rect x="310" y="380" width="16" height="250" rx="8" fill="#fff" opacity="0.3"/>`;
  } else if (kind === "pouch" || kind === "sack") {
    const bag = kind === "sack" ? "#C9A66B" : C.kraft;
    const top = kind === "sack" ? 200 : 196;
    body = `
      <path d="M250 ${top} h300 l22 446 q2 30 -28 30 h-288 q-30 0 -28 -30 z" fill="${bag}"/>
      <path d="M250 ${top} h300 l3 44 h-306 z" fill="${shade(bag, -0.08)}"/>
      ${kind === "sack" ? `<path d="M262 ${top + 70} h276 M258 ${top + 140} h284 M254 ${top + 210} h292 M250 ${top + 290} h300 M248 ${top + 370} h304" stroke="${shade(bag, -0.1)}" stroke-width="3" opacity="0.5"/>` : ""}
      <rect x="286" y="${top + 68}" width="228" height="200" rx="18" fill="${C.cream}"/>
      <rect x="286" y="${top + 68}" width="228" height="28" rx="14" fill="${band}"/>
      ${mark(400, top + 186, 118)}
      <rect x="300" y="${top + 290}" width="200" height="140" rx="70" fill="${content}"/>
      ${grains(300, top + 290, 200, 140, dark, seed)}
      <rect x="300" y="${top + 290}" width="200" height="140" rx="70" fill="none" stroke="${shade(bag, -0.15)}" stroke-width="4"/>`;
  } else if (kind === "tin") {
    body = `
      <ellipse cx="400" cy="258" rx="150" ry="34" fill="${shade(C.green, 0.06)}"/>
      <rect x="250" y="258" width="300" height="392" fill="${C.green}"/>
      <ellipse cx="400" cy="650" rx="150" ry="34" fill="${shade(C.green, -0.06)}"/>
      <rect x="250" y="372" width="300" height="190" fill="${C.cream}"/>
      <rect x="250" y="372" width="300" height="22" fill="${band}"/>
      ${mark(400, 478, 120)}
      <rect x="270" y="270" width="18" height="370" rx="9" fill="#fff" opacity="0.18"/>`;
  } else {
    // combo box with a ribbon
    body = `
      <path d="M210 300 l190 -70 l190 70 v320 l-190 70 l-190 -70 z" fill="${C.kraft}"/>
      <path d="M400 370 l190 -70 v320 l-190 70 z" fill="${shade(C.kraft, -0.1)}"/>
      <path d="M210 300 l190 70 l190 -70" fill="none" stroke="${shade(C.kraft, -0.18)}" stroke-width="4"/>
      <path d="M305 265 l190 70 v320" stroke="${C.orange}" stroke-width="30" fill="none"/>
      <path d="M210 460 l190 70 l190 -70" stroke="${C.green}" stroke-width="26" fill="none"/>
      <circle cx="300" cy="420" r="70" fill="${C.cream}"/>
      ${mark(300, 424, 96)}
      <circle cx="505" cy="590" r="34" fill="${content}"/>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
  <defs>
    <radialGradient id="bg" cx="50%" cy="42%" r="70%">
      <stop offset="0" stop-color="#FFFDF7"/>
      <stop offset="1" stop-color="${bg}"/>
    </radialGradient>
    <linearGradient id="glass" x1="0" x2="1">
      <stop offset="0" stop-color="#fff" stop-opacity="0.18"/>
      <stop offset="0.5" stop-color="#fff" stop-opacity="0"/>
      <stop offset="1" stop-color="#000" stop-opacity="0.16"/>
    </linearGradient>
  </defs>
  <rect width="800" height="800" fill="url(#bg)"/>
  <ellipse cx="400" cy="700" rx="210" ry="22" fill="${C.ink}" opacity="0.12"/>
  ${body}
</svg>`;
}
