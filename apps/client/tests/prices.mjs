import assert from 'node:assert/strict';

// Drive the actual quote subscription faster than a single digit transition.
export async function checkPrices(browser, origin) {
  const page = await browser.newPage({
    viewport: { width: 320, height: 690 },
    colorScheme: 'dark',
  });
  page.setDefaultTimeout(15000);
  let socket;
  await page.routeWebSocket('**/v1/stream', (stream) => {
    socket = stream;
  });
  try {
    const catalog = page.waitForResponse((r) => r.url().includes('/v1/stocks?limit=25') && r.ok());
    await page.goto(origin);
    const apple = (await (await catalog).json()).items.find((item) => item.symbol === 'AAPL');
    const row = page.getByRole('button', { name: /^Apple, / });
    await row.waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.ok(socket, 'Expected a quote stream');
    let sequence = apple.sequence;
    async function update(priceMinor, label, scope) {
      socket.send(
        JSON.stringify({
          type: 'quotes',
          updates: [{ ...apple, priceMinor, sequence: ++sequence }],
        }),
      );
      // Expo keeps the previous list mounted behind the detail route.
      const price = scope.getByLabel(label, { exact: true }).last();
      await price.waitFor();
      const layout = await price.evaluate((el) => {
        const box = el.getBoundingClientRect();
        const cells = Array.from(el.children, (c) => c.getBoundingClientRect());
        return {
          text: el.textContent,
          height: box.height,
          decimal: cells.at(-3).left,
          fits: cells.every(
            (c, i) =>
              c.left >= box.left - 0.5 &&
              c.right <= box.right + 0.5 &&
              (!i || c.left >= cells[i - 1].right - 0.5) &&
              Math.abs(c.top - box.top) < box.height * 0.12,
          ),
        };
      });
      if (scope === page) assert.ok(layout.height > 40, 'Expected the detail headline');
      assert.equal(layout.text, label);
      assert.ok(layout.fits, label + ' has clipped or overlapping digits');
      return layout.decimal;
    }
    const decimal = await update(22551, '$225.51', row);
    assert.equal(await update(22554, '$225.54', row), decimal);
    assert.equal(await update(22600, '$226.00', row), decimal);
    await update(99999, '$999.99', row);
    await update(100000, '$1,000.00', row);
    await row.click();
    await page.getByLabel('Historical prices').waitFor();
    const headline = await update(22554, '$225.54', page);
    assert.equal(await update(22551, '$225.51', page), headline);

    // The covered list ignores those prices, then catches up on return.
    const covered = page.locator('[aria-label^="Apple, "]').first();
    assert.match(await covered.getAttribute('aria-label'), /\$1,000\.00/);
    await page.getByRole('button', { name: 'Back to Markets' }).click();
    await page.getByRole('button', { name: /^Apple, \$225\.51/ }).waitFor();
    await update(22600, '$226.00', row);
  } finally {
    await page.close();
  }
}
