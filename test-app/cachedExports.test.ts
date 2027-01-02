import { Directory, Filesystem } from "@capacitor/filesystem";
import { expect, it, vi } from "vitest";
import { cacheExport, clearCachedExports } from "@/lib/cachedExports";

vi.mock("@capacitor/filesystem", () => ({
  Directory: { Cache: "CACHE" },
  Encoding: { UTF8: "utf8" },
  Filesystem: { readdir: vi.fn(), deleteFile: vi.fn(), writeFile: vi.fn() },
}));

it("waits for an export already being written, then removes old backups and workout exports only", async () => {
  const names = ["fit-backup-2027-01-02.json", "fit-workouts-2026-12-31.csv", "other.json", "fit-backup-2026-12-31.json"];
  vi.mocked(Filesystem.readdir).mockResolvedValue({
    files: names.map((name, index) => ({ name, type: index === 3 ? "directory" : "file", size: 0, mtime: 0, uri: name })),
  });
  let finishWrite!: (result: { uri: string }) => void;
  const pending = new Promise<{ uri: string }>((resolve) => { finishWrite = resolve; });
  vi.mocked(Filesystem.writeFile).mockReturnValue(pending);
  const writing = cacheExport(names[0]!, "{}");
  const cleaning = clearCachedExports();
  expect(Filesystem.readdir).not.toHaveBeenCalled();
  await expect(cacheExport(names[1]!, "workouts")).rejects.toThrow();
  finishWrite({ uri: names[0]! });
  await Promise.all([writing, cleaning]);
  expect(vi.mocked(Filesystem.deleteFile).mock.calls).toEqual(
    names.slice(0, 2).map((path) => [{ path, directory: Directory.Cache }]),
  );
});
