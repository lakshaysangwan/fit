import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";

const EXPORT = /^fit-(?:backup-\d{4}-\d{2}-\d{2}\.json|workouts-\d{4}-\d{2}-\d{2}\.csv)$/;
const writes = new Set<Promise<unknown>>();
let clearing: Promise<void> | null = null;

export async function cacheExport(name: string, text: string): Promise<string> {
  if (clearing) throw new Error("Wait until cached exports are cleared.");
  const writing = Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
  writes.add(writing);
  try {
    return (await writing).uri;
  } finally {
    writes.delete(writing);
  }
}

export function clearCachedExports(): Promise<void> {
  return (clearing ??= removeExports().finally(() => { clearing = null; }));
}

async function removeExports(): Promise<void> {
  await Promise.allSettled(writes);
  const { files } = await Filesystem.readdir({ path: "", directory: Directory.Cache });
  await Promise.all(files.filter(({ type, name }) => type === "file" && EXPORT.test(name)).map(({ name }) =>
    Filesystem.deleteFile({ path: name, directory: Directory.Cache }),
  ));
}
