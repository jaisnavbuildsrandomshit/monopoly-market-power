// The service worker. `BUILD` (written in front of this file by offline.ts) lists this build's files.
//
// Hashed files never change, so they are cached once and shared by all builds. The page is asked from the
// network first. Each installed build keeps its own copy of the page, so that with no network the newest
// build whose files are all here still starts, and a page left open across a release still finds its files.

const SCOPE = self.registration.scope;
const FILES = `mp:${SCOPE}:files`;
const BUILDS = `mp:${SCOPE}:builds`;
const PAGE_WAIT = 2500;
const AT_ONCE = 3;
const RANK = { low: 1, medium: 2, high: 3, ultra: 3, insane: 3 };

const urlOf = (path) => new URL(path, SCOPE).href;
const recordKey = (version) => urlOf(`__build/${version}`);
const pageKey = (version) => urlOf(`__page/${version}`);

async function hashOf(data) {
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return Array.from(sum.slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** A whole, ordinary answer from our own server: never an error page, a redirect to elsewhere or a part. */
function good(res, path) {
  if (!res || res.status !== 200 || res.type === 'opaque' || res.type === 'error') return false;
  return path.endsWith('.html') || !(res.headers.get('content-type') || '').startsWith('text/html');
}

/** Every build kept here, newest first. */
async function records() {
  const cache = await caches.open(BUILDS);
  const all = [];
  for (const req of await cache.keys()) {
    if (!req.url.startsWith(urlOf('__build/'))) continue;
    const res = await cache.match(req);
    const record = res && (await res.json().catch(() => null));
    if (record) all.push(record);
  }
  return all.sort((a, b) => b.at - a.at);
}

async function save(record) {
  const cache = await caches.open(BUILDS);
  await cache.put(recordKey(record.version), new Response(JSON.stringify(record)));
}

/** How big a file should be: known for this build and for every older one still kept. */
let sizes = null;
async function sizeOf(path) {
  if (BUILD.files[path]) return BUILD.files[path][0];
  sizes ??= records().then((all) => Object.assign({}, ...all.map((r) => r.files)));
  return (await sizes)[path]?.[0];
}

/** The kept copy of a file, or nothing. A copy of the wrong size is thrown away. */
async function kept(path) {
  const cache = await caches.open(FILES);
  const res = await cache.match(urlOf(path), { ignoreVary: true });
  if (!res) return null;
  const size = await sizeOf(path);
  const body = await res.blob();
  if (size !== undefined && body.size !== size) {
    await cache.delete(urlOf(path), { ignoreVary: true });
    return null;
  }
  return new Response(body, { status: 200, headers: res.headers });
}

async function keep(path, res) {
  const cache = await caches.open(FILES);
  await cache.put(urlOf(path), res);
}

/** Fetches a file and keeps it only if it is exactly the one this build was made with. */
async function fetchExact(path, first) {
  const [size, , hash] = BUILD.files[path];
  for (const mode of [first, 'reload']) {
    const res = await fetch(urlOf(path), { cache: mode });
    if (!good(res, path)) return false;
    const data = await res.arrayBuffer();
    if (data.byteLength === size && (await hashOf(data)) === hash) {
      await keep(path, new Response(data, { headers: res.headers }));
      return true;
    }
  }
  return false;
}

async function has(path) {
  return !!(await (await caches.open(FILES)).match(urlOf(path), { ignoreVary: true }));
}

/** Fetches the files that are not here yet, a few at a time. True when all of them are here now. */
async function fill(paths, mode) {
  const queue = [...paths];
  let complete = true;
  const worker = async () => {
    for (let path = queue.shift(); path !== undefined; path = queue.shift()) {
      try {
        // Only that they are there: sizes are checked when a file is used.
        if (!(await has(path)) && !(await fetchExact(path, mode))) complete = false;
      } catch {
        complete = false;
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  return complete;
}

async function install() {
  const res = await fetch(urlOf('index.html'), { cache: 'no-cache' });
  if (!good(res, 'index.html')) throw new Error('no page');
  const data = await res.arrayBuffer();
  // A server half way through a release may still hand out the old page: try again another time.
  if ((await hashOf(data)) !== BUILD.files['index.html'][2]) throw new Error('page from another build');
  // `kept` drops damaged copies, so that they are fetched again.
  await Promise.all(BUILD.boot.map(kept));
  if (!(await fill(BUILD.boot, 'default'))) throw new Error('files missing');
  const cache = await caches.open(BUILDS);
  await cache.put(pageKey(BUILD.version), new Response(data, { headers: res.headers }));
  await save({ version: BUILD.version, at: Date.now(), ready: false, files: BUILD.files });
}

/** With no network: the newest build that is complete, else the newest that can at least show the title. */
async function keptPage() {
  const all = await records();
  const record = all.find((r) => r.ready) ?? all[0];
  if (!record) return null;
  return (await (await caches.open(BUILDS)).match(pageKey(record.version), { ignoreVary: true })) ?? null;
}

async function page(request) {
  const network = fetch(request.url, { cache: 'no-cache', credentials: 'same-origin' });
  const answer = network.then(
    (res) => (res.ok ? res : null),
    () => null,
  );
  let timer;
  const slow = new Promise((done) => (timer = setTimeout(done, PAGE_WAIT, null)));
  const quick = await Promise.race([answer, slow]);
  clearTimeout(timer);
  // A navigation may not be answered with a followed redirect as it is.
  if (quick) return quick.redirected ? new Response(quick.body, quick) : quick;
  const old = await keptPage().catch(() => null);
  // Nothing kept: wait for the network after all, whatever it says.
  return old ?? network;
}

/** A hashed file: the kept copy, else the server's, which is then kept. */
async function asset(event, path) {
  const hit = await kept(path).catch(() => null);
  if (hit) return hit;
  const res = await fetch(event.request);
  if (good(res, path)) event.waitUntil(keep(path, res.clone()).catch(() => {}));
  // The server has moved on to a newer build: the page had better load that one.
  else if (res.status === 404) event.waitUntil(tell(event.clientId, { type: 'gone' }).catch(() => {}));
  return res;
}

/** The manifest and the icons keep their names from build to build: the server's copy first. */
async function plain(event, path) {
  try {
    const res = await fetch(event.request);
    if (good(res, path)) event.waitUntil(keep(path, res.clone()).catch(() => {}));
    return res;
  } catch (e) {
    const hit = await (await caches.open(FILES)).match(urlOf(path), { ignoreVary: true });
    if (hit) return hit;
    throw e;
  }
}

async function tell(id, message) {
  const client = id && (await self.clients.get(id));
  client?.postMessage(message);
}

/** The path inside the scope, or null for anything that is not ours. */
function inScope(url) {
  if (!url.startsWith(SCOPE)) return null;
  return url.slice(SCOPE.length).split(/[?#]/)[0];
}

self.addEventListener('install', (event) => event.waitUntil(install().then(() => self.skipWaiting())));
// Taking over at once is safe: the files old pages need stay until those pages are gone (see `tidy`).
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const path = inScope(request.url);
  if (path === null || path === 'sw.js') return;
  if (request.mode === 'navigate') {
    if (path === '' || path === 'index.html') event.respondWith(page(request));
    return;
  }
  if (path.startsWith('assets/')) event.respondWith(asset(event, path));
  else if (BUILD.files[path] && BUILD.files[path][1] > 0) event.respondWith(plain(event, path));
});

/** Drops older builds, but only when the one page open is of this build. */
async function tidy(entry) {
  const open = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((c) => c.url.startsWith(SCOPE));
  if (open.length > 1 || !BUILD.files[entry]) return;
  const all = await records();
  const mine = all.find((r) => r.version === BUILD.version);
  if (!mine) return;
  // Until this build is complete, the last complete one is what starts with no network.
  const spare = mine.ready ? undefined : all.find((r) => r.ready);
  const stay = [mine, spare].filter(Boolean);
  const builds = await caches.open(BUILDS);
  for (const old of all) {
    if (stay.includes(old)) continue;
    await builds.delete(recordKey(old.version));
    await builds.delete(pageKey(old.version));
  }
  const wanted = new Set(stay.flatMap((r) => Object.keys(r.files).map(urlOf)));
  const files = await caches.open(FILES);
  for (const req of await files.keys()) if (!wanted.has(req.url)) await files.delete(req, { ignoreVary: true });
  sizes = null;
}

/** Fetches what a device at this graphics level needs for a whole game, code first. */
async function warm(quality, entry) {
  if (!BUILD.files[entry]) return false;
  const rank = RANK[quality] ?? 1;
  const code = (path) => (/\.(js|css)$/.test(path) ? 0 : 1);
  const paths = Object.keys(BUILD.files)
    .filter((path) => path !== 'index.html' && BUILD.files[path][1] > 0 && BUILD.files[path][1] <= rank)
    .sort((a, b) => code(a) - code(b));
  const complete = await fill(paths, 'default');
  const mine = (await records()).find((r) => r.version === BUILD.version);
  if (complete && mine) await save({ ...mine, ready: true });
  return complete;
}

/** One background fetch at a time: a changed setting waits for the one already running. */
let queue = Promise.resolve();

self.addEventListener('message', (event) => {
  const { type, quality, entry, urls } = event.data ?? {};
  const main = inScope(String(entry ?? ''));
  if (type === 'hello') event.waitUntil(tidy(main).catch(() => {}));
  // What the page loaded before this worker was watching; the browser still has it, so it costs nothing.
  if (type === 'keep' && Array.isArray(urls)) {
    const paths = urls.map((u) => inScope(String(u))).filter((p) => p !== null && BUILD.files[p] && p !== 'index.html');
    event.waitUntil(fill(paths, 'force-cache'));
  }
  if (type === 'warm') {
    queue = queue.then(() => warm(quality, main)).then(
      (complete) => event.source?.postMessage({ type: 'warmed', quality, complete }),
      () => {},
    );
    event.waitUntil(queue);
  }
});
