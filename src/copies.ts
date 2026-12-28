import type { TFile, Vault } from "obsidian";

import type { Entry } from "./list";

const hex = (bytes: ArrayBuffer): string =>
  [...new Uint8Array(bytes)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");

/** The file in the vault that is this very recording, whatever it is called and wherever it lies. */
export async function copyOf(
  vault: Vault,
  { audioSize, audioSha256 }: Pick<Entry, "audioSize" | "audioSha256">,
): Promise<TFile | null> {
  if (audioSha256 === null) return null;
  for (const file of vault.getFiles()) {
    if (file.extension !== "m4a" || file.stat.size !== audioSize) continue;
    try {
      const bytes = await vault.readBinary(file);
      if (hex(await crypto.subtle.digest("SHA-256", bytes)) === audioSha256)
        return file;
    } catch (error) {
      // Not to be read, or no such digest here: another copy is no harm.
      console.error(
        `Simple Voice Diary: ${file.path} cannot be compared`,
        error,
      );
    }
  }
  return null;
}
