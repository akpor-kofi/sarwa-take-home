import assert from 'node:assert/strict';

export async function checkSearch(browser, origin) {
  const page = await browser.newPage({
    viewport: { width: 320, height: 690 },
    colorScheme: 'dark',
  });
  page.setDefaultTimeout(8000);
  const queries = [];
  let offline = false;
  const delayed = Promise.withResolvers();
  const field = page.getByLabel('Search stocks or symbols');
  const text = (value) => page.getByText(value, { exact: true }).first();
  const query = (request) => new URL(request.url()).searchParams.get('query');
  const response = (term) => page.waitForResponse((r) => query(r) === term && r.ok());
  const notice = text('Showing saved matches');
  try {
    // Exercise HTTP independently of feed availability.
    let first = true;
    let reconnect = Promise.withResolvers();
    await page.routeWebSocket('**/v1/stream', (socket) => {
      if (first) {
        first = false;
        return socket.close();
      }
      reconnect.resolve(socket);
    });
    await page.route('**/v1/stocks?limit=25*', async (route) => {
      const term = query(route.request());
      if (!term) {
        const url = new URL(route.request().url());
        url.searchParams.set('limit', '100');
        return route.continue({ url: url.href });
      }
      queries.push(term);
      if (offline) return route.abort('internetdisconnected');
      if (term === 'TSLA') await delayed.promise;
      return route.continue();
    });
    const catalog = response('');
    await page.goto(origin);
    const { items } = await (await catalog).json();
    await text('Apple').waitFor();
    await page.getByLabel('Search', { exact: true }).click();
    const netflix = response('NFLX');
    await field.pressSequentially('NFLX', { delay: 25 });
    await netflix;
    assert.deepEqual(queries, ['NFLX']);

    const started = page.waitForRequest((r) => query(r) === 'TSLA');
    const aborted = page.waitForEvent('requestfailed', { predicate: (r) => query(r) === 'TSLA' });
    await field.fill('TSLA');
    await started;
    const combined = response('Apple AAPL');
    await field.fill('Apple AAPL');
    await aborted;
    delayed.resolve();
    assert.equal((await (await combined).json()).items[0].symbol, 'AAPL');
    await text('Apple').waitFor();

    // The socket comes back while the debounce timer is still active.
    const socket = await reconnect.promise;
    const apple = response('AAPL');
    await field.fill('AAPL');
    socket.send(JSON.stringify({ type: 'quotes', updates: [] }));
    const [quote] = (await (await apple).json()).items;

    // Reconnecting after HTTP succeeds must update prices without repeating the search.
    reconnect = Promise.withResolvers();
    await socket.close();
    const resumed = await reconnect.promise;
    const update = { ...quote, sequence: quote.sequence + 1, priceMinor: 12345 };
    resumed.send(JSON.stringify({ type: 'quotes', updates: [update] }));
    await page.getByRole('button', { name: /^Apple, \$123\.45,/ }).waitFor();
    resumed.send(JSON.stringify({ type: 'quotes', updates: [quote] }));
    await page.waitForTimeout(250);
    assert.ok(await page.getByRole('button', { name: /^Apple, \$123\.45,/ }).isVisible());

    await field.fill('MSFT');
    await text('Watchlist').click();
    await field.fill('NVDA');
    await page.waitForTimeout(300);
    assert.deepEqual(queries, ['NFLX', 'TSLA', 'Apple AAPL', 'AAPL']);
    offline = true;
    await text('All').click();
    await notice.waitFor();
    await text('NVIDIA').waitFor();
    const rect = await notice.boundingBox();
    assert.ok(rect && Math.abs(rect.x + rect.width / 2 - 160) < 2);
    if (process.env.SCREENSHOTS)
      await page.screenshot({ path: process.env.SCREENSHOTS + '/saved-search.png' });
    await field.fill('unknown-stock');
    await text('Couldn’t search all stocks.').waitFor();
    assert.equal(await page.getByText(/No stocks match/).count(), 0);

    // Scroll beyond the provisional first page without another HTTP request.
    const matches = items.filter((s) => /a/i.test(s.symbol + s.name));
    assert.ok(matches.length > 25);
    await field.fill('a');
    await page.waitForEvent('requestfailed', { predicate: (r) => query(r) === 'a' });
    await page.mouse.move(150, 490);
    for (let i = 0; i < 5; i++) {
      await page.mouse.wheel(0, 350);
      await page.waitForTimeout(100);
    }
    await text(matches[25].name).waitFor();
    assert.equal(queries.filter((q) => q === 'a').length, 1);
    // A failed retry must leave the last saved page in place.
    const last = text(matches.at(-1).name);
    for (let i = 0; i < 10 && !(await last.isVisible()); i++) {
      await page.mouse.wheel(0, 650);
      await page.waitForTimeout(100);
    }
    await last.waitFor();
    const failed = page.waitForEvent('requestfailed', { predicate: (r) => query(r) === 'a' });
    await text('Try again').click();
    await failed;
    await page.waitForTimeout(250);
    assert.ok(await last.isVisible(), 'retry lost the last saved page');
    await field.fill('AAPL');
    await notice.waitFor();
    offline = false;
    const retry = response('AAPL');
    await text('Try again').click();
    await retry;
    await notice.waitFor({ state: 'detached' });
    await text('Apple').waitFor();
    console.log('Search debounce, cancellation, saved pages and recovery passed.');
  } finally {
    delayed.resolve();
    await page.close();
  }
}
