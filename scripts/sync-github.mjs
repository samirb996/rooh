#!/usr/bin/env node
/**
 * Syncs the clean GitHub-ready source tree into ./github-release (inside project root)
 * excluding local-only folders (node_modules, dist, dev-dist, archive, github-release, .git)
 * and local lockfiles (package-lock.json).
 */
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const outDir = path.resolve(rootDir, 'github-release');

const EXCLUDED_NAMES = new Set([
  'node_modules',
  'dist',
  'dev-dist',
  'archive',
  'github-release',
  '.git',
  '.aistudio',
  'package-lock.json',
]);

function copyClean(src, dest) {
  const entries = fs.readdirSync(src, { withFileTypes: true });
  fs.mkdirSync(dest, { recursive: true });

  for (const entry of entries) {
    if (EXCLUDED_NAMES.has(entry.name)) continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);

    if (entry.isDirectory()) {
      copyClean(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

if (fs.existsSync(outDir)) {
  fs.rmSync(outDir, { recursive: true, force: true });
}

copyClean(rootDir, outDir);
console.log(`Synced clean GitHub folder at: ${outDir}`);
