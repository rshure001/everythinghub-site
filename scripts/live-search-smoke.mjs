import { chromium } from 'playwright';

const siteUrl = process.env.SITE_URL || 'https://everythinghub.ink/';
const query = process.env.SEARCH_QUERY || 'Las Vegas';
const browser = await chromium.launch({ headless: true });
const failures = [];

async function verifyViewport(name, viewport) {
  const page = await browser.newPage({ viewport });
  page.setDefaultTimeout(15000);
  try {
    const response = await page.goto(siteUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
    if (!response || !response.ok()) throw new Error(`Homepage HTTP status: ${response?.status() ?? 'no response'}`);

    const form = page.locator('form#search');
    const input = page.locator('#q');
    const button = form.locator('button[type="submit"]');
    await form.waitFor({ state: 'visible' });
    await input.waitFor({ state: 'visible' });
    await button.waitFor({ state: 'visible' });

    const style = await form.evaluate(el => {
      const css = getComputedStyle(el);
      const inputCss = getComputedStyle(el.querySelector('input'));
      return { className: el.className, backgroundImage: css.backgroundImage, backgroundColor: css.backgroundColor, inputColor: inputCss.color, buttonText: el.querySelector('button')?.textContent?.trim(), pageTitle: document.title, pageUrl: location.href };
    });
    if (!String(style.className).split(/\\s+/).includes('hero-live-search') || (!style.backgroundImage.includes('linear-gradient') && !style.backgroundColor.includes('rgb(8, 122, 67)'))) {
      throw new Error(`Search bar is not rendering its emerald gradient: ${JSON.stringify(style)}`);
    }

    const box = await form.boundingBox();
    if (!box || box.x < 0 || box.x + box.width > viewport.width + 1) {
      throw new Error('Search bar is outside the viewport.');
    }

    await input.fill(query);
    await button.click();
    await page.waitForFunction(() => {
      const results = document.querySelector('#results');
      return results && (results.querySelector('.result-count') ||
        /temporarily unavailable|No web results found|No web results/i.test(results.innerText));
    }, null, { timeout: 60000 });

    const outcome = await page.locator('#results').evaluate(el => ({
      count: el.querySelectorAll('.result').length,
      summary: el.querySelector('.result-count')?.textContent?.trim() || '',
      text: el.innerText.slice(0, 500)
    }));
    if (outcome.count < 1) {
      throw new Error(`Search returned no result cards. Output: ${outcome.text}`);
    }

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 2) throw new Error(`Horizontal page overflow: ${overflow}px`);

    console.log(`PASS ${name}: homepage loaded, emerald search bar visible, query "${query}" returned ${outcome.count} result cards. ${outcome.summary}`);
  } catch (error) {
    failures.push(`${name}: ${error.message}`);
    await page.screenshot({ path: `failure-${name}.png`, fullPage: true }).catch(() => {});
    console.error(`FAIL ${name}: ${error.message}`);
  } finally {
    await page.close();
  }
}

try {
  await verifyViewport('desktop', { width: 1440, height: 1000 });
  await verifyViewport('mobile', { width: 390, height: 844 });
} finally {
  await browser.close();
}

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
