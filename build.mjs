import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const dist = join(root, "dist");

function overlay(src, dest) {
  for (const entry of readdirSync(src, { withFileTypes: true })) {
    const from = join(src, entry.name);
    const to = join(dest, entry.name);
    if (entry.isDirectory()) {
      mkdirSync(to, { recursive: true });
      overlay(from, to);
    } else {
      cpSync(from, to);
    }
  }
}

// ponytail: one query stamp so a browser that cached the previous URLs for a day fetches this build. Bump STAMP when a refresh must ignore that cache.
const STAMP = "2";

function stampAssets(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      stampAssets(path);
      continue;
    }
    if (!/\.(html|js)$/.test(entry.name) || !statSync(path).isFile()) continue;
    const next = readFileSync(path, "utf8").replace(
      /(["'])(\/(?:src|ds)\/[^"'?\s]+)\1/g,
      `$1$2?v=${STAMP}$1`,
    );
    writeFileSync(path, next);
  }
}

rmSync(dist, { recursive: true, force: true });
cpSync(join(root, "public"), dist, { recursive: true });
cpSync(join(root, "src"), join(dist, "src"), { recursive: true });
cpSync(join(root, "node_modules/@sessions/design-system"), join(dist, "ds"), { recursive: true });
overlay(join(root, "vendor/ds"), join(dist, "ds"));
stampAssets(dist);
