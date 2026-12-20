import assert from 'node:assert/strict';

export async function checkScroll(browser, origin) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(15000);
  try {
    // Keep pagination latency out of the recycling measurement.
    await page.route('**/v1/stocks?limit=25*', async (route) => {
      const url = new URL(route.request().url());
      url.searchParams.set('limit', '100');
      await route.continue({ url: url.href });
    });
    await page.goto(origin);
    await page.getByRole('button', { name: /^Apple, / }).waitFor();
    await page.evaluate(() => document.fonts.ready);
    const title = page.getByRole('heading', { name: 'Markets' });
    const result = await title.evaluate(async (heading) => {
      const rows = () => document.querySelectorAll('[aria-label*=", $"]');
      let list = rows()[0];
      while (!['auto', 'scroll'].includes(getComputedStyle(list).overflowY)) {
        list = list.parentElement;
      }
      const wheel = (deltaY, options = {}) => {
        const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY, ...options });
        list.dispatchEvent(event);
        return event.defaultPrevented;
      };
      const passThrough = [
        wheel(-350), wheel(75), wheel(350, { ctrlKey: true }), wheel(350, { shiftKey: true }),
        wheel(350, { deltaX: 400 }), wheel(350, { deltaMode: WheelEvent.DOM_DELTA_LINE }),
      ];
      const down = wheel(350);
      const offset = list.scrollTop;
      const up = wheel(-350);
      const wheelGuard = down && up && offset === 350 && list.scrollTop === 0 && !passThrough.some(Boolean);
      const centre = () => {
        const rect = heading.getBoundingClientRect();
        return rect.left + rect.width / 2;
      };
      const start = centre();
      const positions = [];
      let gaps = 0;
      // Measure during motion. A check after scroll end misses the regression.
      for (let offset = 0; offset <= 100; offset += 4) {
        list.scrollTop = offset;
        await new Promise(requestAnimationFrame);
        if (offset === 40 || offset === 80) positions.push(Math.round(centre()));
      }
      for (let i = 1; i <= 60; i++) {
        list.scrollTop = Math.min(i, 60 - i) * 100;
        await new Promise(requestAnimationFrame);
        const rects = Array.from(rows(), (row) => row.getBoundingClientRect());
        let covered = 174; // First pixel below the expanded header.
        for (const rect of rects.sort((a, b) => a.top - b.top)) {
          if (rect.top > covered + 2) break;
          covered = Math.max(covered, rect.bottom);
        }
        if (covered < innerHeight - 2) gaps++;
      }
      return { start, positions, gaps, wheelGuard };
    });
    assert.ok(result.wheelGuard, 'Only fast vertical pixel wheel jumps should be intercepted');
    const [middle, end] = result.positions;
    assert.ok(Math.abs(middle - (result.start + 195) / 2) < 20, JSON.stringify(result));
    assert.ok(Math.abs(end - 195) < 20, JSON.stringify(result));
    assert.equal(result.gaps, 0, 'Visible gaps during continuous scrolling');
    console.log('Markets scroll passed', result);
  } finally {
    await page.close();
  }
}
