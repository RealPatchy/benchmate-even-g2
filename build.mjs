// Cross-platform build (Windows, macOS, Linux): bundles src/ into dist/.
// Usage: node build.mjs            (uses the public BenchMate STT worker)
//        STT_URL=https://... node build.mjs   (your own worker)
import { build } from 'esbuild';
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';

const sttUrl = process.env.STT_URL || 'https://benchmate-stt.sven-gobeli.workers.dev/stt';

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });

await build({
  entryPoints: ['src/main.ts'],
  bundle: true,
  format: 'esm',
  target: 'es2020',
  minify: true,
  outfile: 'dist/main.js',
  define: { __STT_URL__: JSON.stringify(sttUrl) },
  logLevel: 'warning',
});
copyFileSync('index.html', 'dist/index.html');
console.log(`Built dist/ (voice service: ${sttUrl})`);
