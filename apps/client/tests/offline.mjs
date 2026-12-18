import assert from 'node:assert/strict';

// Keep the exported frontend reachable while cutting both connections to the API.
export async function checkOffline(browser, origin) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(15000);
  const button = (name) => page.getByRole('button', { name, exact: true });
  const watchlist = () => page.waitForResponse((r) => r.url().endsWith('/watchlist') && r.ok());
  let offline = false;
  const writes = [];
  await page.route('**/v1/**', (route) => {
    if (offline) return route.abort('internetdisconnected');
    const request = route.request();
    if (request.url().endsWith('/watchlist/AAPL')) writes.push(request.method());
    return route.continue();
  });
  await page.routeWebSocket('**/v1/stream', (socket) => {
    if (offline) return socket.close();
    socket.connectToServer();
  });
  try {
    const installed = watchlist();
    await page.goto(origin);
    await installed;
    await page.getByRole('button', { name: /^Apple, / }).click();
    await page.getByLabel('Historical prices').waitFor();
    const year = page.waitForResponse((r) => r.url().includes('period=1Y') && r.ok());
    await button('Past year').click();
    await year;
    await page.getByText('Past year', { exact: true }).waitFor();
    await page.getByLabel('Historical prices').waitFor();
    offline = true;
    await page.reload();
    const connecting = page.getByRole('button', { name: 'Connecting' });
    await connecting.click();
    await page.getByText('Live prices paused').waitFor();
    await button('Dismiss').click();
    await connecting.waitFor();
    await button('Past year').click();
    await page.getByText('Past year', { exact: true }).waitFor();
    await page.getByLabel('Historical prices').waitFor();
    await button('Add to Watchlist').click();
    await button('Remove from Watchlist').waitFor();

    await page.reload();
    await button('Remove from Watchlist').waitFor();
    await button('Remove from Watchlist').click();
    await button('Add to Watchlist').waitFor();
    await connecting.click();
    await button('Retry now').waitFor();
    const removed = page.waitForResponse(
      (r) => r.url().endsWith('/watchlist/AAPL') && r.request().method() === 'DELETE' && r.ok(),
    );
    const refreshed = page.waitForResponse((r) => r.url().includes('period=1D') && r.ok());
    offline = false;
    await button('Retry now').click();
    await Promise.all([removed, refreshed, connecting.waitFor({ state: 'hidden' })]);
    assert.deepEqual(writes, ['DELETE']);
    const restored = watchlist();
    await page.reload();
    const { items } = await (await restored).json();
    assert.equal(items.find((item) => item.symbol === 'AAPL')?.active, false);
    await button('Add to Watchlist').waitFor();
    await button('Back to Markets').click();
    await page.getByRole('button', { name: /^Apple, .+%$/ }).waitFor();
    console.log('Offline chart, restart, reversed star and live reconnection passed.');
  } finally {
    await page.close();
  }
}
