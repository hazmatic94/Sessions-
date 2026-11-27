import { cpSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const dist = join(root, "dist");

rmSync(dist, { recursive: true, force: true });
cpSync(join(root, "public"), dist, { recursive: true });
cpSync(join(root, "src"), join(dist, "src"), { recursive: true });
cpSync(join(root, "node_modules/@sessions/design-system"), join(dist, "ds"), { recursive: true });
