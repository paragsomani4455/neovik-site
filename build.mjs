// Fills every <span data-fund-count>N</span> with the live number of fund
// profile pages published on DeepTechTracker, counted from its sitemap at
// build time, so the page states today's number instead of a remembered one.
//
// The number in the HTML is the fallback: if the sitemap cannot be read, the
// committed value is left untouched and the build still succeeds.

import { readdir, readFile, writeFile } from 'node:fs/promises';

const SITEMAP = 'https://deeptechtracker.com/sitemap.xml';
const FUND_PATH = /^https:\/\/deeptechtracker\.com\/funding-now\/([a-z0-9-]+)\/?$/i;
const MARKER = /(<span data-fund-count>)(\d+)(<\/span>)/g;
const SANITY = { min: 50, max: 5000 };

async function liveFundCount() {
  const res = await fetch(SITEMAP, {
    headers: { 'user-agent': 'neovik-site build (fund count)' },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`sitemap returned ${res.status}`);
  const xml = await res.text();
  const funds = new Set();
  for (const m of xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)) {
    const hit = m[1].match(FUND_PATH);
    if (hit) funds.add(hit[1].toLowerCase());
  }
  const n = funds.size;
  if (n < SANITY.min || n > SANITY.max) throw new Error(`implausible count ${n}`);
  return n;
}

async function main() {
  let count;
  try {
    count = await liveFundCount();
    console.log(`fund count: ${count} profile pages in the sitemap`);
  } catch (err) {
    console.warn(`fund count: could not read the sitemap (${err.message}); leaving the committed number in place`);
    return;
  }

  const pages = (await readdir('.')).filter((f) => f.endsWith('.html'));
  for (const page of pages) {
    const html = await readFile(page, 'utf8');
    if (!MARKER.test(html)) continue;
    MARKER.lastIndex = 0;
    const next = html.replace(MARKER, `$1${count}$3`);
    if (next !== html) {
      await writeFile(page, next);
      console.log(`${page}: fund count set to ${count}`);
    }
  }
}

main().catch((err) => console.warn(`fund count: skipped (${err.message})`));
