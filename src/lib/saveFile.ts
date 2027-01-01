import { native } from "@/lib/native";

/** Hands a text file to the person: a download on the website, the phone's own sheet in the app. */
export async function saveFile(name: string, text: string, type: string): Promise<void> {
  if (native) return native.shareFile(name, text);
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}
