import { beforeEach, describe, expect, it } from 'vitest';
import { type Build, hashOf, type Level, versionOf } from '../vite/files';
import source from '../vite/sw.js?raw';

// The real worker, run against a pretend server and pretend cache storage.

const SCOPE = 'https://x.test/monopoly-market-power/play/';
const bytes = (text: string) => new TextEncoder().encode(text);
const keyOf = (req: string | Request) => (typeof req === 'string' ? req : req.url);

function fakeCaches() {
  const stores = new Map<string, Map<string, Response>>();
  return {
    stores,
    async open(name: string) {
      const store = stores.get(name) ?? new Map<string, Response>();
      stores.set(name, store);
      return {
        match: async (req: string | Request) => store.get(keyOf(req))?.clone(),
        put: async (req: string, res: Response) => void store.set(req, new Response(await res.arrayBuffer(), res)),
        delete: async (req: string | Request) => store.delete(keyOf(req)),
        keys: async () => [...store.keys()].map((url) => new Request(url)),
      };
    },
  };
}

let server: Map<string, string>;
let online: boolean;
let storage: ReturnType<typeof fakeCaches>;
let windows: number;
let told: unknown[];

const release = async (tag: string): Promise<Build> => {
  const texts: Record<string, [string, Level]> = {
    'index.html': [`<script src="./assets/index-${tag}.js"></script>`, 1],
    [`assets/index-${tag}.js`]: [`main ${tag}`, 1],
    [`assets/Stage-${tag}.js`]: [`stage ${tag}`, 1],
    'assets/zara.glb': ['detailed body', 3],
  };
  server = new Map(Object.entries(texts).map(([path, [text]]) => [path, text]));
  const files: Build['files'] = {};
  for (const [path, [text, level]] of Object.entries(texts)) files[path] = [bytes(text).length, level, await hashOf(bytes(text))];
  return { version: await versionOf(files), boot: [`assets/index-${tag}.js`], files };
};

function worker(build: Build) {
  const on: Record<string, (e: unknown) => void> = {};
  const client = { url: SCOPE, postMessage: (m: unknown) => told.push(m) };
  const self = {
    registration: { scope: SCOPE },
    skipWaiting: async () => undefined,
    clients: { claim: async () => undefined, get: async () => client, matchAll: async () => Array(windows).fill(client) },
    addEventListener: (type: string, fn: (e: unknown) => void) => (on[type] = fn),
  };
  const fetch = async (input: string | Request) => {
    if (!online) throw new TypeError('offline');
    const url = keyOf(input);
    const text = server.get(url.slice(SCOPE.length).split('?')[0] || 'index.html');
    return text === undefined ? new Response('<h1>404</h1>', { status: 404, headers: { 'content-type': 'text/html' } }) : new Response(text);
  };
  new Function('self', 'caches', 'fetch', 'BUILD', source)(self, storage, fetch, build);
  const emit = async (type: string, event: Record<string, unknown> = {}) => {
    const waits: Promise<unknown>[] = [];
    let answer: Promise<Response> | undefined;
    on[type]({ ...event, waitUntil: (p: Promise<unknown>) => waits.push(p), respondWith: (p: Promise<Response>) => (answer = p) });
    const res = answer && (await answer);
    await Promise.all(waits);
    return res;
  };
  const get = (path: string, extra: Partial<{ method: string; mode: string; headers: Headers }> = {}) =>
    emit('fetch', { clientId: '1', request: { url: new URL(path, SCOPE).href, method: 'GET', mode: 'cors', headers: new Headers(), ...extra } });
  return {
    get,
    text: async (path: string, mode = 'cors') => (await get(path, { mode }))?.text(),
    install: async () => {
      await emit('install');
      await emit('activate');
    },
    say: (data: Record<string, unknown>) => emit('message', { data, source: client }),
  };
}
const entry = (tag: string) => `${SCOPE}assets/index-${tag}.js`;
const files = () => [...(storage.stores.get(`mp:${SCOPE}:files`)?.keys() ?? [])].map((u) => u.slice(SCOPE.length)).sort();

beforeEach(() => {
  storage = fakeCaches();
  online = true;
  windows = 1;
  told = [];
});

describe('the service worker', () => {
  it('takes only the boot files at first, and fetches ahead by graphics level', async () => {
    const sw = worker(await release('a'));
    await sw.install();
    expect(files()).toEqual(['assets/index-a.js']);
    await sw.say({ type: 'warm', quality: 'low', entry: entry('a') });
    expect(files()).toEqual(['assets/Stage-a.js', 'assets/index-a.js']);
    await sw.say({ type: 'warm', quality: 'high', entry: entry('a') });
    expect(files()).toContain('assets/zara.glb');
  });

  it('leaves other origins, other folders, posts and parts of files alone', async () => {
    const sw = worker(await release('a'));
    await sw.install();
    expect(await sw.get('https://elsewhere.test/assets/index-a.js')).toBeUndefined();
    expect(await sw.get('https://x.test/another-game/assets/a.js')).toBeUndefined();
    expect(await sw.get('assets/index-a.js', { method: 'POST' })).toBeUndefined();
    expect(await sw.get('assets/index-a.js', { headers: new Headers({ range: 'bytes=0-1' }) })).toBeUndefined();
    expect(await sw.get('people.html', { mode: 'navigate' })).toBeUndefined();
  });

  it('starts from the kept page with no network, invite link and all', async () => {
    const sw = worker(await release('a'));
    await sw.install();
    online = false;
    expect(await sw.text('?join=ABCDE', 'navigate')).toContain('index-a.js');
    expect(await sw.text('assets/index-a.js')).toBe('main a');
  });

  it('never keeps an error page, and tells the page when a file has gone', async () => {
    const sw = worker(await release('a'));
    await sw.install();
    expect((await sw.get('assets/gone.js'))?.status).toBe(404);
    expect(files()).not.toContain('assets/gone.js');
    expect(told).toContainEqual({ type: 'gone' });
    server.delete('index.html');
    expect(await sw.text('', 'navigate')).toContain('index-a.js');
  });

  it('throws away a damaged copy and fetches the file again', async () => {
    const sw = worker(await release('a'));
    await sw.install();
    storage.stores.get(`mp:${SCOPE}:files`)!.set(`${SCOPE}assets/index-a.js`, new Response('mai'));
    expect(await sw.text('assets/index-a.js')).toBe('main a');
  });

  it('does not install half a release', async () => {
    const build = await release('a');
    server.set('index.html', 'the page of some other build');
    await expect(worker(build).install()).rejects.toThrow();
  });

  it('keeps an open page’s files across a release, until that page is gone', async () => {
    const old = worker(await release('a'));
    await old.install();
    await old.say({ type: 'warm', quality: 'low', entry: entry('a') });
    const next = worker(await release('b'));
    await next.install();
    windows = 2;
    await next.say({ type: 'warm', quality: 'low', entry: entry('b') });
    await next.say({ type: 'hello', entry: entry('b') });
    // The old page asks for a file the server no longer has.
    expect(await next.text('assets/Stage-a.js')).toBe('stage a');
    windows = 1;
    await next.say({ type: 'hello', entry: entry('b') });
    expect(files()).toEqual(['assets/Stage-b.js', 'assets/index-b.js']);
  });

  it('starts the last complete build offline until the new one is complete', async () => {
    const old = worker(await release('a'));
    await old.install();
    await old.say({ type: 'warm', quality: 'low', entry: entry('a') });
    await new Promise((r) => setTimeout(r, 5));
    const next = worker(await release('b'));
    await next.install();
    await next.say({ type: 'hello', entry: entry('b') });
    online = false;
    expect(await next.text('', 'navigate')).toContain('index-a.js');
    expect(await next.text('assets/Stage-a.js')).toBe('stage a');
  });
});
