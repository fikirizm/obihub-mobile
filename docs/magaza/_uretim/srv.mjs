// Tek başsız tarayıcı; komutları HTTP ile alır (port 8797): /go?u=..  /shot?o=..  /eval (POST js)  /size?w=&h=&d=
import { createRequire } from 'module'; import http from 'http'; import fs from 'fs';
const require = createRequire(import.meta.url);
const { chromium } = require('/Users/mustafakemalkara/obihub/node_modules/playwright-core');
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--hide-scrollbars'] });
let ctx, page;
async function mk(w, h, d, m = true) {
  if (ctx) await ctx.close();
  ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: d, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', isMobile: m, hasTouch: m, colorScheme: 'dark',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
  await ctx.route(/localhost:8799/, r => { const u = r.request().url().replace('localhost:8799', 'localhost:8798'); r.continue({ url: u }); });
  page = await ctx.newPage();
}
await mk(440, 956, 3);
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'); let body = ''; for await (const c of req) body += c;
  try {
    let out = 'ok';
    if (u.pathname === '/size') await mk(+u.searchParams.get('w'), +u.searchParams.get('h'), +u.searchParams.get('d'), u.searchParams.get('m') !== '0');
    if (u.pathname === '/go') { await page.goto(u.searchParams.get('u'), { waitUntil: 'networkidle' }); }
    if (u.pathname === '/shot') { await page.waitForTimeout(+(u.searchParams.get('t') || 800)); await page.screenshot({ path: u.searchParams.get('o') }); }
    if (u.pathname === '/eval') { out = JSON.stringify(await page.evaluate(body)); }
    if (u.pathname === '/quit') { await browser.close(); res.end('bye'); process.exit(0); }
    res.end(String(out));
  } catch (e) { res.statusCode = 500; res.end(String(e)); }
}).listen(8797, () => console.log('hazir'));
