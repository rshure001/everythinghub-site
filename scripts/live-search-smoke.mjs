import { chromium } from 'playwright';

const siteUrl = process.env.SITE_URL || 'https://everythinghub.ink/';
const query = process.env.SEARCH_QUERY || 'Las Vegas';
const browser = await chromium.launch({ headless: true });
const failures = [];
const browserDiagnostics = [];

async function verifyViewport(name, viewport) {
  const page = await browser.newPage({ viewport });
  page.on('pageerror', error => browserDiagnostics.push(`${name} pageerror: ${error.message}`));
  page.on('console', message => { if (message.type() === 'error') browserDiagnostics.push(`${name} console: ${message.text()}`); });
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
      return { className: el.className, position: css.position, parentClass: el.parentElement?.className || '', inputColor: inputCss.color, inputVisibility: inputCss.visibility, buttonText: el.querySelector('button')?.textContent?.trim(), pageTitle: document.title, pageUrl: location.href };
    });
    if (!String(style.className).split(/\s+/).includes('hero-live-search') || style.position !== 'absolute' || !String(style.parentClass).split(/\s+/).includes('hero-art-wrap') || style.inputVisibility !== 'visible' || style.inputColor === 'rgba(0, 0, 0, 0)') {
      throw new Error('Search control is not visible and aligned with the approved artwork search slot: ' + JSON.stringify(style));
    }

    const box = await form.boundingBox();
    const wrapBox = await page.locator('.hero-art-wrap').boundingBox();
    if (!box || !wrapBox || box.x < 0 || box.x + box.width > viewport.width + 1 || box.x < wrapBox.x - 1 || box.x + box.width > wrapBox.x + wrapBox.width + 1 || box.y < wrapBox.y - 1 || box.y + box.height > wrapBox.y + wrapBox.height + 1) {
      throw new Error('Search bar is outside the artwork container or viewport.');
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

    const catalogId = 'catalog:776aed6110937e81e11bfa48';
    const catalogUrl = new URL('/catalog/?id=' + encodeURIComponent(catalogId), siteUrl).href;
    const catalogResponse = await page.goto(catalogUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
    if (!catalogResponse || !catalogResponse.ok()) throw new Error(`Catalog page HTTP status: ${catalogResponse?.status() ?? 'no response'}`);
    await page.waitForFunction(() => {
      const status = document.querySelector('#status');
      return status && (status.dataset.ready === 'true' || /unavailable/i.test(status.textContent));
    }, null, { timeout: 60000 });
    const catalogState = await page.evaluate(() => ({
      title: document.querySelector('#title')?.textContent?.trim() || '',
      ready: document.querySelector('#status')?.dataset.ready === 'true',
      entries: document.querySelectorAll('.card').length,
      entryLink: document.querySelector('.card a[href^="/entry/"]')?.getAttribute('href') || ''
    }));
    if (!catalogState.ready || !catalogState.title || catalogState.entries < 1 || !catalogState.entryLink) {
      throw new Error('Catalog page did not load eligible entries: ' + JSON.stringify(catalogState));
    }

    await page.locator('.card a[href^="/entry/"]').first().click();
    await page.waitForFunction(() => {
      const entry = document.querySelector('#entry');
      const status = document.querySelector('#status');
      return (entry && entry.hidden === false) || (status && /unavailable/i.test(status.textContent));
    }, null, { timeout: 60000 });
    const entryState = await page.evaluate(() => ({
      visible: document.querySelector('#entry')?.hidden === false,
      title: document.querySelector('#title')?.textContent?.trim() || '',
      catalogLinks: document.querySelectorAll('#catalogs a').length,
      sourceLinks: document.querySelectorAll('#sources a').length
    }));
    if (!entryState.visible || !entryState.title || /^\\s*\\{['\"](?:en|de|fr|it)['\"]\\s*:/.test(entryState.title) || entryState.catalogLinks < 1 || entryState.sourceLinks < 1) {
      throw new Error('Entry page did not load catalog memberships and source links: ' + JSON.stringify(entryState));
    }

    const categories = [
      { label: 'Web Search', mode: 'web' },
      { label: 'News', mode: 'news' },
      { label: 'Images', mode: 'images' },
      { label: 'Video Hub', mode: 'videos' },
      { label: 'Shopping', mode: 'shopping' },
      { label: 'Local & Travel', mode: 'places' },
      { label: 'Resources', mode: 'business' },
      { label: 'Learning', mode: 'research' }
    ];
    for (const category of categories) {
      const homeResponse = await page.goto(siteUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
      if (!homeResponse || !homeResponse.ok()) throw new Error(`Category test homepage HTTP status: ${homeResponse?.status() ?? 'no response'}`);
      const hotspot = page.locator(`nav.artwork-category-hotspots button[data-mode="${category.mode}"]`);
      await hotspot.waitFor({ state: 'visible' });
      await hotspot.click();
      await page.waitForURL(url => url.searchParams.get('mode') === category.mode, { timeout: 15000 });
      const activeMode = await page.locator('.eh-modebar .eh-mode.active').getAttribute('data-mode');
      if (activeMode !== category.mode) {
        throw new Error(`Category "${category.label}" routed to ${new URL(page.url()).searchParams.get('mode')} but active filter is ${activeMode}`);
      }
    }

    console.log(`PASS ${name}: homepage search returned ${outcome.count} cards; catalog "${catalogState.title}" loaded ${catalogState.entries} entries; entry page "${entryState.title}" displayed ${entryState.catalogLinks} catalog links and ${entryState.sourceLinks} source links; all eight artwork category clicks routed correctly.`);
  } catch (error) {
    failures.push(`${name}: ${error.message}`);
    const engineDiagnostic = await page.evaluate(async queryText => {
      try {
        const engine = await window.EverythingHubSearch.create({
          manifestUrl: 'https://raw.githubusercontent.com/rshure001/EverythingHub-Crawler/main/public-search/manifest.json',
          query: queryText, maxParallel: 4
        });
        return {
          transport: engine.transport, pageCount: engine.pageCount,
          candidatePageCount: engine.candidatePageCount,
          selectedShardCount: engine.selectedShardCount,
          totalCandidateShardCount: engine.totalCandidateShardCount,
          totalCandidatePageCount: engine.totalCandidatePageCount,
          candidateTruncated: engine.candidateTruncated,
          matches: engine.search(queryText, { limit: 10 }).map(x => ({title:x.title,url:x.url,score:x.score}))
        };
      } catch (diagnosticError) {
        return { engineError: diagnosticError?.stack || diagnosticError?.message || String(diagnosticError) };
      }
    }, query).catch(diagnosticError => ({ evaluateError: diagnosticError.message }));
    console.error(`DIAGNOSTIC ${name}: ${JSON.stringify(engineDiagnostic)}`);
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
  console.error(browserDiagnostics.join('\n'));
  console.error(failures.join('\n'));
  process.exit(1);
}
