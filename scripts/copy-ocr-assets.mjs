// Copies the text recognition engine and its Vietnamese model into public/ocr, so
// screenshots are read on the phone without calling any other server. Runs before
// `dev` and `build`; the copies are not committed.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const packageDir = (name) => dirname(require.resolve(`${name}/package.json`));

const engine = packageDir("tesseract.js");
const core = packageDir("tesseract.js-core");
const model = packageDir("@tesseract.js-data/vie");

const files = [
  join(engine, "dist/worker.min.js"),
  join(engine, "dist/worker.min.js.LICENSE.txt"),
  // The worker picks the fastest build the browser supports.
  join(core, "tesseract-core-lstm.wasm.js"),
  join(core, "tesseract-core-simd-lstm.wasm.js"),
  join(core, "tesseract-core-relaxedsimd-lstm.wasm.js"),
  join(model, "4.0.0_best_int/vie.traineddata.gz"),
];

const target = fileURLToPath(new URL("../public/ocr/", import.meta.url));
mkdirSync(target, { recursive: true });
for (const file of files) copyFileSync(file, join(target, basename(file)));
console.log(`Copied ${files.length} text recognition files to public/ocr.`);
