/* Parse every <script> block in holomapper.html with acorn (node --check
   is not a sufficient gate for this file). Usage: node checks/acorn_parse.mjs [file] */
import { readFileSync } from 'fs';
import * as acorn from 'acorn';
const file = process.argv[2] || new URL('../holomapper.html', import.meta.url).pathname;
const html = readFileSync(file, 'utf8');
const blocks = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m => m[1]);
let fail = 0;
blocks.forEach((code, i) => {
  try {
    acorn.parse(code, { ecmaVersion: 2024, sourceType: 'script' });
    console.log(`PASS  script block ${i} (${code.length} chars)`);
  } catch (e) {
    fail++;
    console.log(`FAIL  script block ${i}: ${e.message}`);
  }
});
console.log(`${blocks.length - fail}/${blocks.length} script blocks parse`);
process.exit(fail ? 1 : 0);
