/**
 * Convenience wrapper to generate static note/writeup article HTML pages
 * (notes/*.html, notes/index.html, writeups/*.html, and sitemap.xml) locally.
 *
 * Usage:
 *   node script/generate-articles.js
 */

const { execFileSync } = require('child_process');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..');
const generatorScript = path.join(repoRoot, '.github', 'scripts', 'generate-article-pages.js');

console.log('[Local Articles] Running:', generatorScript);
execFileSync(process.execPath, [generatorScript], {
    cwd: repoRoot,
    stdio: 'inherit'
});
