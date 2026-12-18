// Run after an Expo web export, with the API available at the configured URL.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { access, readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';

const root = resolve('dist');
await access(resolve(root, 'index.html'));
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, colorScheme: 'light' });
const errors = [];

page.on('console', (m) => {
  if (m.type() === 'error' && !m.text().includes('ERR_INTERNET_DISCONNECTED'))
    console.error(m.text().slice(0, 170));
});
page.on('pageerror', (error) => {
  console.error(error);
  errors.push(error.message);
});
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path === '/favicon.ico') {
    res.writeHead(204).end();
    return;
  }
  const file = resolve(root, '.' + (path === '/' ? '/index.html' : decodeURIComponent(path)));
  try {
    if (!file.startsWith(root + sep)) throw Error();
    const body = await readFile(file);
    res.setHeader(
      'Content-Type',
      file.endsWith('.js')
        ? 'text/javascript'
        : file.endsWith('.html')
          ? 'text/html'
          : 'application/octet-stream',
    );
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const byLabel = (label) => page.getByLabel(label, { exact: true }).first();
const text = (value) => page.getByText(value, { exact: true }).first();
const shot = async (name) => {
  await page.waitForTimeout(550);
  if (process.env.SCREENSHOTS)
    await page.screenshot({ path: resolve(process.env.SCREENSHOTS, name + '.png') });
};
page.setDefaultTimeout(12000);
try {
  await page.goto('http://127.0.0.1:' + server.address().port);
  await text('Apple').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await shot('markets');
  const nextPage = page.waitForResponse((r) => r.url().includes('cursor=25') && r.ok());
  await page.mouse.move(150, 540);
  await page.mouse.wheel(0, 2000);
  await nextPage;
  await text('AMAT').click();
  await byLabel('Historical prices').waitFor();
  await byLabel('Back to Markets').click();
  await text('AMAT').waitFor();
  await text('Watchlist').click();
  await shot('empty');
  await text('All').click();
  await text('Apple').click();
  await byLabel('Historical prices').waitFor();
  await shot('today');
  const plot = await byLabel('Historical prices').boundingBox();
  assert(plot);
  await page.mouse.move(plot.x + 60, plot.y + 100);
  await page.mouse.down();
  await page.mouse.move(plot.x + 165, plot.y + 90, { steps: 8 });
  await text('vs previous close').waitFor();
  const cursor = page.getByText(/\d+:\d+ [AP]M ET/).first();
  const selected = await cursor.innerText();
  assert.ok(selected);
  await page.waitForTimeout(1200);
  assert.equal(await cursor.innerText(), selected);
  await shot('scrub');
  await page.mouse.up();
  await text('Today').waitFor();
  for (const label of ['Past week', 'Past month', 'Year to date']) await byLabel(label).click();
  const loaded = page.waitForResponse((r) => r.url().includes('period=1Y') && r.ok());
  await byLabel('Past year').click();
  await loaded;
  await shot('detail');
  const saved = page.waitForResponse((r) => r.request().method() === 'PUT' && r.ok());
  await byLabel('Add to Watchlist').click();
  await saved;
  await byLabel('Remove from Watchlist').waitFor();
  await byLabel('Back to Markets').click();
  await text('Watchlist').click();
  await text('Apple').waitFor();
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.setViewportSize({ width: 320, height: 690 });
  await shot('watch');
  await page.getByLabel(/Change period/).click();
  await text('Since added').click();
  await shot('since');
  await page.reload();
  await text('Watchlist').click();
  await text('Apple').click();
  await byLabel('Remove from Watchlist').waitFor();
  await shot('small');
  await byLabel('Back to Markets').click();
  await text('All').click();
  await byLabel('Search').click();
  await byLabel('Search stocks or symbols').fill('NFLX');
  await text('Netflix').waitFor();
  await shot('search');
  await text('Netflix').click();
  await page.context().setOffline(true);
  await byLabel('Add to Watchlist').click();
  await byLabel('Remove from Watchlist').waitFor();
  const synced = page.waitForResponse(
    (r) => r.url().endsWith('/watchlist/NFLX') && r.request().method() === 'PUT' && r.ok(),
  );
  await page.context().setOffline(false);
  await synced;
  // Restore from disk without allowing the API to answer on this launch.
  await page.route('**/v1/**', (route) => route.abort('internetdisconnected'));
  await page.routeWebSocket('**/v1/stream', (socket) => socket.close());
  await page.goto('http://127.0.0.1:' + server.address().port);
  await text('Watchlist').click();
  await text('Netflix').waitFor();
  await text('Connecting…').waitFor();
  await shot('cached');
  await text('Netflix').click();
  await text('Connecting…').last().waitFor();
  await byLabel('Remove from Watchlist').click();
  await byLabel('Add to Watchlist').waitFor();
  await page.unroute('**/v1/**');
  const removed = page.waitForResponse(
    (r) => r.url().endsWith('/watchlist/NFLX') && r.request().method() === 'DELETE' && r.ok(),
  );
  await page.goto('http://127.0.0.1:' + server.address().port);
  await removed;
  await text('Watchlist').click();
  await text('Apple').waitFor();
  assert.equal(await text('Netflix').count(), 0);
  assert.deepEqual(errors, []);
  console.log('Markets, detail, watchlist restore, theme and search passed.');
} catch (error) {
  console.error((await page.locator('body').innerText()).slice(0, 500));
  await shot('failed');
  throw error;
} finally {
  server.close();
  await browser.close();
}
