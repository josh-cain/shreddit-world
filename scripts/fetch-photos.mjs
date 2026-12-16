// Downloads the race photos listed in scripts/photos.json from Wikimedia Commons,
// checks each one is under a license we can use, and records the attribution.
//
//   npm run photos:fetch            (works the same in PowerShell, cmd and bash)
//
// Writes:
//   public/images/races/<key>.jpg   resized to 1280px wide (served as static assets)
//   src/photo-credits.json          author, license and source for each photo
//
// To add a photo: find it on https://commons.wikimedia.org, add an entry with
// its "File:..." title to scripts/photos.json, run this script and commit the
// results. Then use its key as a race's hero_image.
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://commons.wikimedia.org/w/api.php';
// Wikimedia only serves (and caches) thumbnails at standard widths: https://w.wiki/GHai
const WIDTH = 1280;
const UA = 'shreddit-world-photo-fetch/1.0 (demo race site; Wikimedia Commons photo download)';
// Licenses that allow commercial use and modification, with attribution at most.
const ALLOWED = [/^CC0/, /^Public domain/i, /^PD/, /^CC BY 2\.0$/, /^CC BY 2\.5$/, /^CC BY 3\.0$/, /^CC BY 4\.0$/, /^CC BY-SA [234]\.\d$/];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stripHtml = (s = '') => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

async function get(url, attempt = 0) {
  const res = await fetch(url, { headers: { 'user-agent': UA } });
  if (res.status === 429 && attempt < 8) {
    const wait = 30_000 * (attempt + 1);
    console.log(`  Wikimedia asked us to slow down, waiting ${wait / 1000}s...`);
    await sleep(wait);
    return get(url, attempt + 1);
  }
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  return res;
}

const photos = JSON.parse(await readFile(join(root, 'scripts/photos.json'), 'utf8'));
const params = new URLSearchParams({
  action: 'query',
  format: 'json',
  formatversion: '2',
  titles: photos.map((p) => p.file).join('|'),
  prop: 'imageinfo',
  iiprop: 'url|size|extmetadata',
  iiurlwidth: String(WIDTH),
  iiextmetadatafilter: 'LicenseShortName|LicenseUrl|Artist|Credit',
});
const data = await (await get(`${API}?${params}`)).json();
const pages = new Map(data.query.pages.map((p) => [p.title, p]));
for (const n of data.query.normalized ?? []) pages.set(n.from, pages.get(n.to));

await mkdir(join(root, 'public/images/races'), { recursive: true });
const credits = {};
for (const photo of photos) {
  const page = pages.get(photo.file);
  const info = page?.imageinfo?.[0];
  if (!info) throw new Error(`Not found on Commons: ${photo.file}`);
  const meta = info.extmetadata ?? {};
  const license = stripHtml(meta.LicenseShortName?.value);
  if (!ALLOWED.some((re) => re.test(license))) throw new Error(`${photo.file}: license "${license}" is not on the allow list`);

  const out = join(root, 'public/images/races', `${photo.key}.jpg`);
  const exists = await access(out).then(() => true, () => false);
  console.log(`${photo.key}: ${photo.file} (${license})${exists ? ' already downloaded' : ''}`);
  // Re-running only downloads missing photos. Delete a file to fetch it again.
  if (!exists) {
    await writeFile(out, Buffer.from(await (await get(info.thumburl ?? info.url)).arrayBuffer()));
    await sleep(5000);
  }

  credits[photo.key] = {
    src: `/images/races/${photo.key}.jpg`,
    alt: photo.alt,
    title: page.title.replace(/^File:/, '').replace(/\.[a-z]+$/i, ''),
    author: stripHtml(meta.Artist?.value) || 'Unknown',
    license,
    license_url: meta.LicenseUrl?.value ?? null,
    source_url: info.descriptionurl,
    width: info.thumbwidth ?? info.width,
    height: info.thumbheight ?? info.height,
  };
}

await writeFile(join(root, 'src/photo-credits.json'), `${JSON.stringify(credits, null, 2)}\n`);
console.log(`Saved ${photos.length} photos and src/photo-credits.json`);
