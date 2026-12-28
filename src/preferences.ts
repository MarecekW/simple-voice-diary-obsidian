/** What the user chose. Kept in the plugin's file, which travels with the vault. */
export type Preferences = {
  /** The address last signed in to, offered on the user's other devices. */
  server: string;
  recordings: "play" | "copy";
  /** Where copied recordings go; empty: with the other attachments. */
  folder: string;
  speed: number;
  /** How daily notes are named; empty: as Obsidian's own setting says. */
  dayFormat: string;
  /** Minutes between two looks for news while a note with voice notes is open; 0: none. */
  checkEvery: number;
};

export const SPEEDS = [1, 1.25, 1.5, 2] as const;
export const CHECKS = [0, 1, 5, 15] as const;

const DEFAULTS: Preferences = {
  server: "",
  recordings: "play",
  folder: "",
  speed: 1,
  dayFormat: "",
  checkEvery: 1,
};

/** The file may be from another version, or edited by hand. */
export function readPreferences(kept: unknown): Preferences {
  const given = (
    typeof kept === "object" && kept !== null ? kept : {}
  ) as Partial<Record<keyof Preferences, unknown>>;
  const { server, recordings, folder, speed, dayFormat, checkEvery } = given;
  return {
    server: typeof server === "string" ? server : DEFAULTS.server,
    recordings: recordings === "copy" ? "copy" : "play",
    folder: typeof folder === "string" ? folder : DEFAULTS.folder,
    speed: SPEEDS.find((one) => one === speed) ?? DEFAULTS.speed,
    dayFormat: typeof dayFormat === "string" ? dayFormat : DEFAULTS.dayFormat,
    checkEvery: CHECKS.find((one) => one === checkEvery) ?? DEFAULTS.checkEvery,
  };
}
