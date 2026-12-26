import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const root = process.cwd();
const manifest = JSON.parse(readFileSync(path.join(root, 'scripts/assets-manifest.json'), 'utf8'));
const cacheDir = path.join(root, '.assets-cache');
const outDir = path.join(root, 'public/assets');
mkdirSync(cacheDir, { recursive: true });

const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const bin = path.join(root, 'node_modules/.bin/gltf-transform');

for (const a of manifest.assets) {
  const ext = a.kind === 'glb' ? 'glb' : 'jpg';
  const cache = path.join(cacheDir, `${a.id}.${ext}`);
  let buf;
  if (existsSync(cache)) {
    buf = readFileSync(cache);
    if (a.sha256 && sha(buf) !== a.sha256) {
      console.log(`refetch ${a.id} (cache hash mismatch)`);
      buf = null;
    }
  }
  if (!buf) {
    let res;
    for (let attempt = 1; attempt <= 4; attempt++) {
      res = await fetch(a.url);
      if (res.ok) break;
      console.log(`retry ${a.id} (HTTP ${res.status}) attempt ${attempt}/4`);
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
    if (!res.ok) throw new Error(`fetch ${a.id} -> HTTP ${res.status} ${a.url}`);
    buf = Buffer.from(await res.arrayBuffer());
    writeFileSync(cache, buf);
  }
  const digest = sha(buf);
  if (a.sha256 && digest !== a.sha256) throw new Error(`sha256 mismatch for ${a.id}: ${digest} != ${a.sha256}`);
  console.log(`${a.id} sha256=${digest} bytes=${buf.length}`);

  const out = path.join(outDir, a.out);
  mkdirSync(path.dirname(out), { recursive: true });
  if (a.kind === 'tex') {
    const sharp = (await import('sharp')).default;
    const small = /_(nor|rough)/.test(a.id);
    await sharp(buf).resize(small ? 512 : 1024, small ? 512 : 1024, { fit: 'inside' }).webp({ quality: 80 }).toFile(out);
  } else {
    const width = String(a.resize ?? 1024);
    const r1 = spawnSync(bin, ['optimize', cache, out, '--compress', 'draco', '--texture-compress', 'webp', '--texture-size', width], { stdio: 'inherit' });
    if (r1.status !== 0) throw new Error(`gltf-transform optimize failed for ${a.id}`);
  }
  console.log(`  -> ${a.out} (${statSync(out).size} bytes)`);
}
const dracoSrc = path.join(root, 'node_modules/three/examples/jsm/libs/draco/gltf');
const dracoOut = path.join(outDir, 'draco');
mkdirSync(dracoOut, { recursive: true });
for (const f of ['draco_decoder.js', 'draco_decoder.wasm', 'draco_wasm_wrapper.js']) {
  copyFileSync(path.join(dracoSrc, f), path.join(dracoOut, f));
}
console.log('draco decoder copied to public/assets/draco/');
console.log('assets ready in public/assets/');
