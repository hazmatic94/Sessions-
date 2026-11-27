import { cpSync, mkdirSync, readdirSync, rmSync } from "node:fs";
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

rmSync(dist, { recursive: true, force: true });
cpSync(join(root, "public"), dist, { recursive: true });
cpSync(join(root, "src"), join(dist, "src"), { recursive: true });
cpSync(join(root, "node_modules/@sessions/design-system"), join(dist, "ds"), { recursive: true });
overlay(join(root, "vendor/ds"), join(dist, "ds"));
