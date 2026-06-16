/**
 * package-ccx.js
 * Run after `npm run build` to zip the plugin into a .ccx installer file.
 * Usage: node scripts/package-ccx.js
 */
const archiver = require('archiver');
const fs = require('fs');
const path = require('path');

const OUTPUT_CCX = path.resolve(__dirname, '../../dist/motionease-plugin.ccx');
const PLUGIN_DIR = path.resolve(__dirname, '..');
const IGNORE = [
  'node_modules', 'src', 'scripts', 'test', 'coverage',
  'package-lock.json', 'webpack.config.js',
  'babel.config.js', 'jest.config.js', '.DS_Store',
];

fs.mkdirSync(path.dirname(OUTPUT_CCX), { recursive: true });

const output = fs.createWriteStream(OUTPUT_CCX);
const archive = archiver('zip', { zlib: { level: 9 } });

output.on('close', () => {
  console.log(`✅ CCX created: ${OUTPUT_CCX} (${(archive.pointer() / 1024).toFixed(1)} KB)`);
});

archive.on('error', (err) => { throw err; });
archive.pipe(output);

// Add all plugin files, skipping dev files
fs.readdirSync(PLUGIN_DIR).forEach(name => {
  if (IGNORE.includes(name)) return;
  const full = path.join(PLUGIN_DIR, name);
  if (fs.statSync(full).isDirectory()) {
    archive.directory(full, name);
  } else {
    archive.file(full, { name });
  }
});

archive.finalize();
