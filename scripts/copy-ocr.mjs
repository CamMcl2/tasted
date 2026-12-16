// Copies the receipt-OCR engine and English language data into public/ocr so the app serves
// them itself (no third-party CDN). Runs before every build and dev start.
import { mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const out = join(process.cwd(), 'public', 'ocr');
mkdirSync(join(out, 'core'), { recursive: true });
mkdirSync(join(out, 'lang'), { recursive: true });
const tjs = dirname(require.resolve('tesseract.js/package.json'));
const core = dirname(require.resolve('tesseract.js-core/package.json'));
const eng = dirname(require.resolve('@tesseract.js-data/eng/package.json'));
const files = [
  [join(tjs, 'dist', 'worker.min.js'), join(out, 'worker.min.js')],
  ...['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js']
    .map(f => [join(core, f), join(out, 'core', f)]),
  [join(eng, '4.0.0_best_int', 'eng.traineddata.gz'), join(out, 'lang', 'eng.traineddata.gz')],
];
for (const [from, to] of files) {
  if (!existsSync(from)) { console.error(`copy-ocr: missing ${from}`); process.exit(1); }
  copyFileSync(from, to);
}
console.log('copy-ocr: receipt OCR files ready in public/ocr');
