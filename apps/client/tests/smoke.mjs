// Run after an Expo web export, with the API available at the configured URL.
import { checkSearch } from './search.mjs';
import { checkScroll } from './scroll.mjs';
import { checkPrices } from './prices.mjs';
import { checkOffline } from './offline.mjs';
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
  const file = resolve(
    root,
    '.' + (path === '/' || path.startsWith('/stocks/') ? '/index.html' : decodeURIComponent(path)),
  );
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
async function checkLoading() {
  const detail = await browser.newPage({
    viewport: { width: 390, height: 844 },
    colorScheme: 'light',
  });
  detail.setDefaultTimeout(10000);
  detail.on('pageerror', (error) => errors.push(error.message));
  const quote = Promise.withResolvers();
  const history = Promise.withResolvers();
  await detail.routeWebSocket('**/v1/stream', (socket) => socket.onMessage(() => {}));
  await detail.route('**/v1/stocks**', async (route) => {
    const url = new URL(route.request().url());
    if (!url.pathname.endsWith('/history')) await quote.promise;
    if (url.searchParams.get('period') === '1M') await history.promise;
    await route.continue();
  });
  const capture = async (name) => {
    if (!process.env.SCREENSHOTS) return;
    for (const colorScheme of ['light', 'dark']) {
      await detail.emulateMedia({ colorScheme });
      await detail.waitForTimeout(350);
      await detail.screenshot({
        path: resolve(process.env.SCREENSHOTS, name + '-' + colorScheme + '.png'),
      });
    }
  };
  try {
    await detail.goto('http://127.0.0.1:' + server.address().port + '/stocks/AAPL');
    await detail.getByLabel('Loading stock details').waitFor();
    const picker = detail.getByLabel('Past month', { exact: true });
    const anchor = await picker.boundingBox();
    await capture('first-open');
    quote.resolve();
    await detail.getByText('Apple Inc.', { exact: true }).waitFor();
    await picker.click();
    await detail.getByLabel('Loading price history').waitFor();
    assert.ok(await detail.getByText('Day range', { exact: true }).isVisible());
    await capture('period');
    history.resolve();
    await detail.getByLabel('Historical prices').waitFor();
    assert.deepEqual(await picker.boundingBox(), anchor);
    await detail.getByLabel('Today', { exact: true }).click();
    await picker.click();
    assert.equal(await detail.getByLabel('Loading price history').count(), 0);
  } finally {
    quote.resolve();
    history.resolve();
    await detail.close();
  }
}
page.setDefaultTimeout(12000);
try {
  await checkLoading();
  await checkSearch(browser, 'http://127.0.0.1:' + server.address().port);
  await checkScroll(browser, 'http://127.0.0.1:' + server.address().port);
  await checkPrices(browser, 'http://127.0.0.1:' + server.address().port);
  await checkOffline(browser, 'http://127.0.0.1:' + server.address().port);
  await page.goto('http://127.0.0.1:' + server.address().port);
  await text('Apple').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await shot('markets');
  const nextPage = page.waitForResponse((r) => r.url().includes('cursor=25') && r.ok());
  await page.mouse.move(150, 540);
  // Trigger prefetch while most of a viewport of rows remains.
  await page.mouse.wheel(0, 500);
  await nextPage;
  // A response can arrive before the list has extended its scrollable area.
  await page.waitForFunction(() => {
    let list = document.querySelector('[aria-label*=", $"]');
    while (list && !['auto', 'scroll'].includes(getComputedStyle(list).overflowY)) {
      list = list.parentElement;
    }
    return list && list.scrollHeight - list.clientHeight >= 2000;
  });
  await page.mouse.wheel(0, 1500);
  const recycled = page.getByRole('button', { name: /^Applied Materials, / });
  // Wait for the recycled row to settle and become clickable before measuring.
  await recycled.click({ trial: true });
  const position = await recycled.boundingBox();
  assert.ok(position);
  await recycled.click();
  await byLabel('Historical prices').waitFor();
  assert.equal(new URL(page.url()).pathname, '/stocks/AMAT');
  await byLabel('Back to Markets').click();
  await recycled.waitFor();
  const restored = await recycled.boundingBox();
  assert.ok(
    restored && Math.abs(restored.y - position.y) < 2,
    'Expected the same row after returning',
  );
  await text('Watchlist').click();
  await shot('empty');
  assert.equal(await recycled.count(), 0, 'Hidden catalog rows remain accessible');
  await page.getByRole('tab', { name: 'Watchlist', selected: true }).waitFor();
  await text('Browse stocks').click();
  await page.getByRole('tab', { name: 'All', selected: true }).waitFor();
  await recycled.waitFor();
  const afterTab = await recycled.boundingBox();
  assert.ok(afterTab && Math.abs(afterTab.y - position.y) < 2, 'All lost its scroll position');
  await page.mouse.move(150, 540);
  await page.mouse.wheel(0, -2500);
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
  const entry = (await saved).request().postDataJSON();
  await byLabel('Remove from Watchlist').click();
  const prompt = page.getByText('Remove Apple from Watchlist?');
  await prompt.waitFor();
  const message = await page.getByText(/You added AAPL/).innerText();
  assert.ok(message.includes('$' + (entry.referencePriceMinor / 100).toFixed(2)));
  await shot('confirm-light');
  await text('Keep on Watchlist').click();
  await prompt.waitFor({ state: 'hidden' });
  await byLabel('Remove from Watchlist').waitFor();
  await byLabel('Back to Markets').click();
  await page.getByRole('button', { name: /^Apple, .+, in watchlist$/ }).waitFor();
  await text('Watchlist').click();
  await text('Apple').waitFor();
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.setViewportSize({ width: 320, height: 690 });
  await shot('watch');
  await page.getByLabel(/Change period/).click();
  const sinceHistory = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname === '/v1/stocks/AAPL/history' && url.searchParams.has('since') && response.ok()
    );
  });
  await text('Since added').click();
  await sinceHistory;
  await page.getByRole('button', { name: /^Apple, .+%$/ }).waitFor();
  await shot('since');
  await page.reload();
  await text('Watchlist').click();
  await text('Apple').click();
  await byLabel('Remove from Watchlist').waitFor();
  await shot('small');
  await byLabel('Back to Markets').click();
  await text('All').click();
  await byLabel('Search').click();
  const field = byLabel('Search stocks or symbols');
  assert.ok(await field.evaluate((el) => document.activeElement === el));
  await byLabel('Close search').click();
  await byLabel('Search').click();
  await field.fill('NFLX');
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
  await byLabel('Connecting').waitFor();
  await shot('cached');
  await text('Netflix').click();
  // Markets stays mounted behind detail and has its own connection announcement.
  await page.getByRole('button', { name: 'Connecting', exact: true }).waitFor();
  await byLabel('Remove from Watchlist').click();
  await shot('confirm-dark');
  await page.keyboard.press('Escape');
  await text('Remove Netflix').waitFor({ state: 'hidden' });
  await byLabel('Remove from Watchlist').click();
  await text('Remove Netflix').click();
  await byLabel('Add to Watchlist').waitFor();
  await page.unroute('**/v1/**');
  const removed = page.waitForResponse(
    (r) => r.url().endsWith('/watchlist/NFLX') && r.request().method() === 'DELETE' && r.ok(),
  );
  await page.goto('http://127.0.0.1:' + server.address().port);
  await removed;
  await text('Watchlist').click();
  await page.getByRole('button', { name: /^Apple, / }).waitFor();
  assert.equal(await page.getByRole('button', { name: /^Netflix, / }).count(), 0);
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
