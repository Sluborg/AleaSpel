// Save safety tests: old saves load without losing anything, and a rollback never starts over.
// Runs the real SaveService (bundled by Vite) against a fake localStorage. `npm run test:saves`.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';

const KEY = 'aleaspel.save';
const out = mkdtempSync(join(tmpdir(), 'alea-saves-'));
await build({
  configFile: false,
  logLevel: 'error',
  build: {
    outDir: out,
    minify: false,
    lib: { entry: 'src/services/SaveService.ts', formats: ['es'], fileName: 'save' },
  },
});
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => void store.set(k, String(v)),
  removeItem: (k) => void store.delete(k),
};
const quiet = console.warn;
console.warn = () => {};
let run = 0;
// A fresh copy of the service, as after a page load.
const load = async () => {
  const file = readdirSync(out).find((f) => /^save\.m?js$/.test(f));
  return import(`${pathToFileURL(join(out, file)).href}?run=${run++}`);
};

const checks = {
  async 'old saves keep everything'() {
    for (const file of readdirSync('tests/saves')) {
      store.clear();
      const json = readFileSync(join('tests/saves', file), 'utf8');
      const old = JSON.parse(json);
      store.set(KEY, json);
      const { SaveService, SAVE_VERSION } = await load();
      const now = SaveService.get();
      assert.equal(now.version, SAVE_VERSION);
      // Migrations may add fields, never change or drop what she already has.
      for (const key of Object.keys(old))
        if (key !== 'version') assert.deepEqual(now[key], old[key], `${file}: ${key}`);
    }
  },
  async 'an upgrade keeps a copy of the old save'() {
    store.clear();
    const json = readFileSync('tests/saves/v14.json', 'utf8');
    store.set(KEY, json);
    const { SaveService } = await load();
    SaveService.update((d) => (d.medals += 1));
    assert.equal(store.get(`${KEY}.backup.v14`), json);
    assert.equal(JSON.parse(store.get(KEY)).medals, 38);
  },
  async 'a rollback uses the copy instead of starting over'() {
    store.clear();
    const { SAVE_VERSION } = await load();
    const old = JSON.parse(readFileSync('tests/saves/v14.json', 'utf8'));
    store.set(`${KEY}.backup.v14`, JSON.stringify(old));
    const newer = JSON.stringify({ ...old, version: SAVE_VERSION + 1, medals: 99 });
    store.set(KEY, newer);
    const { SaveService } = await load();
    assert.equal(SaveService.get().medals, 37);
    assert.equal(SaveService.get().pets[0].name, 'Morris');
    assert.equal(store.get(`${KEY}.backup.v${SAVE_VERSION + 1}`), newer);
  },
  async 'an unreadable save is kept aside'() {
    store.clear();
    store.set(KEY, '{"version":15,"med');
    const { SaveService } = await load();
    SaveService.update(() => {});
    assert.equal(store.get(`${KEY}.backup.unreadable`), '{"version":15,"med');
  },
};
let failed = 0;
for (const [name, check] of Object.entries(checks)) {
  try {
    await check();
    console.log(`ok    ${name}`);
  } catch (err) {
    failed++;
    console.log(`FAIL  ${name}\n${err.message}`);
  }
}
console.warn = quiet;
rmSync(out, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
