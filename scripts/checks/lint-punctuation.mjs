#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const IGNORE_DIRS = new Set([
  ".git",
  "node_modules",
  ".next",
  "dist",
  "build",
  "target",
  ".turbo",
]);
const TEXT_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".mjs",
  ".cjs",
  ".json",
  ".md",
  ".rs",
  ".toml",
  ".yml",
  ".yaml",
  ".css",
  ".html",
  ".sh",
  ".sql",
  ".env",
  ".example",
  ".txt",
]);

const FORBIDDEN = "\u2014";
const violations = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name);
      if (!TEXT_EXTENSIONS.has(ext) && !entry.name.startsWith(".env")) continue;
      if (fullPath.endsWith("lint-punctuation.mjs")) continue;
      const content = fs.readFileSync(fullPath, "utf8");
      const lines = content.split("\n");
      lines.forEach((line, idx) => {
        if (line.includes(FORBIDDEN)) {
          violations.push(`${path.relative(ROOT, fullPath)}:${idx + 1}: ${line.trim().slice(0, 120)}`);
        }
      });
    }
  }
}

walk(ROOT);

if (violations.length > 0) {
  console.error("ERROR: Em dash characters are forbidden across the TRUSS repository:");
  for (const v of violations) console.error(`  - ${v}`);
  process.exit(1);
}

console.log("OK: Zero em dash characters found across repository.");
