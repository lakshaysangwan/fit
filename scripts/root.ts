import { realpathSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The project folder with the drive letter in the case Windows itself uses. A shell opened as `d:\...` hands Node a
 * lower-case drive while resolved packages come back as `D:\...`, and the same file under two spellings loads twice
 * (two copies of React, or a test runner that cannot find itself).
 */
export const ROOT = realpathSync.native(fileURLToPath(new URL("..", import.meta.url)));
export const fromRoot = (path: string) => join(ROOT, path);
