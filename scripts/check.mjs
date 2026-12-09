/**
 * Syntax-check every authored JavaScript file.
 *
 * The extension ships classic scripts (the service worker uses importScripts),
 * so a syntax check per file is the right gate; the browser does the rest.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import vm from 'node:vm';

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

const files = walk('src')
  .filter(path => path.endsWith('.js'))
  .sort();

for (const file of files) {
  const source = readFileSync(file, 'utf8');
  try {
    new vm.Script(source, { filename: file });
  } catch (error) {
    console.error(`Syntax error in ${relative('.', file)}: ${error.message}`);
    process.exit(1);
  }
}

console.log(`Syntax OK: ${files.length} files under src/`);
