#!/usr/bin/env node
/**
 * Generates crisp, self-contained visual installation tutorial images (SVG)
 * in public/guides/ for Android Chrome, iOS Safari, and Social In-App Browsers.
 */
import fs from 'node:fs';
import path from 'node:path';

const outDir = path.resolve(process.cwd(), 'public', 'guides');
fs.mkdirSync(outDir, { recursive: true });

const BG = '#0B1F19';
const CARD = '#122C24';
const SURFACE = '#19392F';
const ACCENT = '#34D399';
const GOLD = '#E8C988';
const TEXT = '#F5F2EC';
const MUTED = '#9FB5AC';
const BORDER = 'rgba(232,201,136,0.22)';

function wrapSvg(body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 260" fill="none">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="600" y2="260" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#091B15"/>
      <stop offset="100%" stop-color="#113429"/>
    </linearGradient>
    <filter id="glow" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="6" result="blur"/>
      <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  <rect width="600" height="260" rx="22" fill="url(#bg)"/>
  <rect x="1" y="1" width="598" height="258" rx="21" stroke="${BORDER}" stroke-width="1.5"/>
  ${body}
</svg>`;
}

const guides = {
  'android-step-1.svg': wrapSvg(`
    <!-- Phone Top Chrome Bar -->
    <rect x="44" y="34" width="512" height="192" rx="24" fill="${CARD}" stroke="${BORDER}" stroke-width="1.5"/>
    <rect x="64" y="56" width="472" height="62" rx="16" fill="${SURFACE}"/>
    <!-- Lock + URL -->
    <circle cx="96" cy="87" r="10" fill="#0F5C47"/>
    <path d="M92 87l3 3 5-6" stroke="${ACCENT}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="120" y="92" fill="${TEXT}" font-family="system-ui, -apple-system, sans-serif" font-size="18" font-weight="600">rooh.samirb.com</text>
    <!-- Highlighted 3-dots menu -->
    <circle cx="500" cy="87" r="24" fill="rgba(52,211,153,0.18)" stroke="${ACCENT}" stroke-width="2.5" filter="url(#glow)"/>
    <circle cx="500" cy="78" r="3" fill="${ACCENT}"/>
    <circle cx="500" cy="87" r="3" fill="${ACCENT}"/>
    <circle cx="500" cy="96" r="3" fill="${ACCENT}"/>
    <!-- Pointer & Label -->
    <path d="M500 120 v26" stroke="${ACCENT}" stroke-width="3" stroke-linecap="round"/>
    <path d="M492 128 l8 -10 l8 10" stroke="${ACCENT}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="330" y="152" width="206" height="44" rx="14" fill="${ACCENT}"/>
    <text x="433" y="179" text-anchor="middle" fill="#06241B" font-family="system-ui, sans-serif" font-size="17" font-weight="800">⋮  القائمة / Menu</text>
    <!-- Subtle page lines -->
    <rect x="84" y="146" width="180" height="14" rx="7" fill="rgba(255,255,255,0.08)"/>
    <rect x="84" y="172" width="130" height="12" rx="6" fill="rgba(255,255,255,0.05)"/>
  `),

  'android-step-2.svg': wrapSvg(`
    <!-- Chrome Dropdown Menu Mockup -->
    <rect x="110" y="24" width="380" height="212" rx="22" fill="${CARD}" stroke="${BORDER}" stroke-width="1.5"/>
    <rect x="134" y="44" width="180" height="14" rx="7" fill="rgba(255,255,255,0.08)"/>
    <rect x="134" y="72" width="140" height="12" rx="6" fill="rgba(255,255,255,0.05)"/>
    <!-- Highlighted Install App Row -->
    <rect x="126" y="102" width="348" height="64" rx="16" fill="rgba(52,211,153,0.16)" stroke="${ACCENT}" stroke-width="2.5" filter="url(#glow)"/>
    <rect x="418" y="116" width="36" height="36" rx="10" fill="${ACCENT}"/>
    <path d="M436 124 v14 M430 133 l6 6 l6 -6 M428 144 h16" stroke="#06241B" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="404" y="131" text-anchor="end" fill="${TEXT}" font-family="system-ui, sans-serif" font-size="18" font-weight="800">تثبيت التطبيق</text>
    <text x="404" y="153" text-anchor="end" fill="${ACCENT}" font-family="system-ui, sans-serif" font-size="14" font-weight="600">Install app / Add to Home</text>
    <rect x="134" y="186" width="200" height="14" rx="7" fill="rgba(255,255,255,0.06)"/>
    <rect x="134" y="208" width="150" height="10" rx="5" fill="rgba(255,255,255,0.04)"/>
  `),

  'android-step-3.svg': wrapSvg(`
    <!-- Android Install Confirmation Dialog -->
    <rect x="96" y="28" width="408" height="204" rx="24" fill="${CARD}" stroke="${BORDER}" stroke-width="1.5"/>
    <!-- App Icon -->
    <rect x="424" y="54" width="56" height="56" rx="14" fill="#0D3A2C" stroke="${GOLD}" stroke-width="2"/>
    <circle cx="452" cy="82" r="18" stroke="${GOLD}" stroke-width="2"/>
    <path d="M442 84 q10 -6 20 0" stroke="${ACCENT}" stroke-width="2.5" stroke-linecap="round"/>
    <text x="408" y="76" text-anchor="end" fill="${TEXT}" font-family="system-ui, sans-serif" font-size="20" font-weight="800">رووح — Rouh</text>
    <text x="408" y="100" text-anchor="end" fill="${MUTED}" font-family="system-ui, sans-serif" font-size="14">rooh.samirb.com</text>
    <!-- Buttons -->
    <rect x="122" y="154" width="120" height="46" rx="14" fill="${SURFACE}"/>
    <text x="182" y="183" text-anchor="middle" fill="${MUTED}" font-family="system-ui, sans-serif" font-size="16" font-weight="700">إلغاء</text>
    <rect x="260" y="154" width="220" height="46" rx="14" fill="${ACCENT}" filter="url(#glow)"/>
    <text x="370" y="183" text-anchor="middle" fill="#06241B" font-family="system-ui, sans-serif" font-size="18" font-weight="800">تثبيت  ·  Install</text>
  `),

  'ios-step-1.svg': wrapSvg(`
    <!-- iPhone Safari Bottom Toolbar -->
    <rect x="44" y="30" width="512" height="200" rx="24" fill="${CARD}" stroke="${BORDER}" stroke-width="1.5"/>
    <!-- URL Bar -->
    <rect x="140" y="54" width="320" height="42" rx="12" fill="${SURFACE}"/>
    <text x="300" y="81" text-anchor="middle" fill="${TEXT}" font-family="system-ui, sans-serif" font-size="16" font-weight="600">rooh.samirb.com</text>
    <!-- Safari 5 Icons Row -->
    <path d="M110 156 l-10 10 l10 10" stroke="${MUTED}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.45"/>
    <path d="M180 156 l10 10 l-10 10" stroke="${MUTED}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.45"/>
    <!-- Highlighted Center Share Button -->
    <circle cx="300" cy="166" r="32" fill="rgba(52,211,153,0.18)" stroke="${ACCENT}" stroke-width="2.5" filter="url(#glow)"/>
    <path d="M300 146 v22 M292 154 l8 -8 l8 8 M286 164 v14 a4 4 0 0 0 4 4 h20 a4 4 0 0 0 4 -4 v-14" stroke="${ACCENT}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="394" y="156" width="22" height="20" rx="4" stroke="${MUTED}" stroke-width="2" opacity="0.45"/>
    <rect x="478" y="156" width="20" height="20" rx="4" stroke="${MUTED}" stroke-width="2" opacity="0.45"/>
    <!-- Label Pill -->
    <rect x="210" y="202" width="180" height="24" rx="12" fill="${ACCENT}"/>
    <text x="300" y="219" text-anchor="middle" fill="#06241B" font-family="system-ui, sans-serif" font-size="13" font-weight="800">مشاركة · Share</text>
  `),

  'ios-step-2.svg': wrapSvg(`
    <!-- iOS Share Sheet Menu -->
    <rect x="96" y="24" width="408" height="212" rx="22" fill="${CARD}" stroke="${BORDER}" stroke-width="1.5"/>
    <rect x="124" y="48" width="210" height="14" rx="7" fill="rgba(255,255,255,0.08)"/>
    <rect x="124" y="76" width="160" height="12" rx="6" fill="rgba(255,255,255,0.05)"/>
    <!-- Highlighted Add to Home Screen Row -->
    <rect x="116" y="108" width="368" height="66" rx="16" fill="rgba(52,211,153,0.16)" stroke="${ACCENT}" stroke-width="2.5" filter="url(#glow)"/>
    <rect x="428" y="123" width="36" height="36" rx="10" fill="${ACCENT}"/>
    <path d="M446 132 v18 M437 141 h18" stroke="#06241B" stroke-width="3" stroke-linecap="round"/>
    <text x="414" y="137" text-anchor="end" fill="${TEXT}" font-family="system-ui, sans-serif" font-size="17" font-weight="800">إضافة إلى الشاشة الرئيسية</text>
    <text x="414" y="159" text-anchor="end" fill="${ACCENT}" font-family="system-ui, sans-serif" font-size="13.5" font-weight="600">Add to Home Screen</text>
    <rect x="124" y="196" width="180" height="12" rx="6" fill="rgba(255,255,255,0.05)"/>
  `),

  'ios-step-3.svg': wrapSvg(`
    <!-- iOS Add Confirmation Header -->
    <rect x="64" y="28" width="472" height="204" rx="24" fill="${CARD}" stroke="${BORDER}" stroke-width="1.5"/>
    <!-- Top Nav Bar -->
    <rect x="84" y="48" width="432" height="54" rx="14" fill="${SURFACE}"/>
    <text x="118" y="81" fill="${MUTED}" font-family="system-ui, sans-serif" font-size="15" font-weight="600">إلغاء</text>
    <text x="292" y="81" text-anchor="middle" fill="${TEXT}" font-family="system-ui, sans-serif" font-size="15" font-weight="700">الشاشة الرئيسية</text>
    <rect x="410" y="57" width="94" height="36" rx="11" fill="${ACCENT}" filter="url(#glow)"/>
    <text x="457" y="81" text-anchor="middle" fill="#06241B" font-family="system-ui, sans-serif" font-size="16" font-weight="800">إضافة · Add</text>
    <!-- App Preview Row -->
    <rect x="84" y="124" width="432" height="84" rx="16" fill="${SURFACE}"/>
    <rect x="438" y="138" width="56" height="56" rx="14" fill="#0D3A2C" stroke="${GOLD}" stroke-width="2"/>
    <circle cx="466" cy="166" r="18" stroke="${GOLD}" stroke-width="2"/>
    <path d="M456 168 q10 -6 20 0" stroke="${ACCENT}" stroke-width="2.5" stroke-linecap="round"/>
    <text x="422" y="162" text-anchor="end" fill="${TEXT}" font-family="system-ui, sans-serif" font-size="18" font-weight="800">رووح</text>
    <text x="422" y="184" text-anchor="end" fill="${MUTED}" font-family="system-ui, sans-serif" font-size="14">rooh.samirb.com</text>
  `),

  'inapp-open.svg': wrapSvg(`
    <!-- Social Media In-App Browser Menu -->
    <rect x="54" y="28" width="492" height="204" rx="24" fill="${CARD}" stroke="${BORDER}" stroke-width="1.5"/>
    <rect x="76" y="48" width="448" height="50" rx="14" fill="${SURFACE}"/>
    <text x="102" y="79" fill="${MUTED}" font-family="system-ui, sans-serif" font-size="15" font-weight="600">rooh.samirb.com</text>
    <!-- Highlighted Top Corner 3 dots -->
    <circle cx="492" cy="73" r="18" fill="rgba(52,211,153,0.18)" stroke="${ACCENT}" stroke-width="2.2" filter="url(#glow)"/>
    <circle cx="484" cy="73" r="2.5" fill="${ACCENT}"/>
    <circle cx="492" cy="73" r="2.5" fill="${ACCENT}"/>
    <circle cx="500" cy="73" r="2.5" fill="${ACCENT}"/>
    <!-- Open in Browser Option -->
    <rect x="116" y="126" width="388" height="74" rx="16" fill="rgba(52,211,153,0.16)" stroke="${ACCENT}" stroke-width="2.5" filter="url(#glow)"/>
    <rect x="448" y="145" width="38" height="38" rx="11" fill="${ACCENT}"/>
    <path d="M461 170 l12 -12 M464 158 h9 v9" stroke="#06241B" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="434" y="158" text-anchor="end" fill="${TEXT}" font-family="system-ui, sans-serif" font-size="17.5" font-weight="800">فتح في المتصفح (Chrome / Safari)</text>
    <text x="434" y="182" text-anchor="end" fill="${ACCENT}" font-family="system-ui, sans-serif" font-size="13.5" font-weight="600">Open in external browser</text>
  `),
};

for (const [filename, svg] of Object.entries(guides)) {
  fs.writeFileSync(path.join(outDir, filename), svg, 'utf8');
}
console.log(`Generated ${Object.keys(guides).length} visual install guide images in ${outDir}`);
