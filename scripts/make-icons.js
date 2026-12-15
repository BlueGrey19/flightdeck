/**
 * Builds every app icon PNG from the radar badge SVG, public/icons/logo/logo-radar.svg
 * (favicon, home-screen / app icons, GitHub App logo).
 * Run: npm run icons. Edit the SVG, then re-run this to update the PNGs.
 * Renders with Playwright (a dev dependency): Edge if installed, else Playwright's Chromium.
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('@playwright/test');

const ICONS = path.join(__dirname, '..', 'public', 'icons');
const LOGO = path.join(ICONS, 'logo');
const NAVY = '#0f1430';
const radar = fs.readFileSync(path.join(LOGO, 'logo-radar.svg'), 'utf8');

// [svg, size, output file, scale of the artwork inside a navy square, navy behind it?]
// Plain icons keep the badge's rounded corners (transparent); apple-touch and maskable need a solid square.
const JOBS = [
  ...[16, 32, 64, 128, 180, 192, 256, 512, 1024].map(s => [radar, s, 'logo/logo-radar-' + s + '.png', 1, false]),
  [radar, 32, 'favicon-32.png', 1, false],
  [radar, 192, 'icon-192.png', 1, false],
  [radar, 512, 'icon-512.png', 1, false],
  [radar, 180, 'apple-touch-icon.png', 1, true],
  // Android crops maskable icons to a circle: keep the badge inside the middle 80%.
  [radar, 512, 'icon-maskable-512.png', 0.72, true]
];

async function launch() {
  try { return await chromium.launch({ channel: 'msedge' }); } catch (_) { return chromium.launch(); }
}

(async () => {
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1100, height: 1100 } });
  for (const [svg, size, file, scale, solid] of JOBS) {
    const inner = Math.round(size * scale);
    await page.setContent('<style>html,body{margin:0}#c{width:' + size + 'px;height:' + size + 'px;background:' + (solid ? NAVY : 'transparent') +
      ';display:grid;place-items:center}svg{display:block;width:' + inner + 'px;height:' + inner + 'px}</style><div id="c">' + svg + '</div>');
    await page.locator('#c').screenshot({ path: path.join(ICONS, file), omitBackground: true });
    console.log('wrote public/icons/' + file);
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
