// Fetching a recording whole, in pieces: a phone cannot take an hour of music in one answer.
import type { Diary, Problem } from "./diary";
import { answer, NO_SERVER, type Api, type Refusal } from "./server";

export const PIECE_BYTES = 4 * 1024 * 1024;

const BROKEN: Refusal = {
  ok: false,
  status: 0,
  code: NO_SERVER,
  details: undefined,
};

/**
 * The recording, null when `wanted` said no in between, or the server's refusal. `onPart` is told
 * how much of it is here, from 0 to 1.
 */
export async function fetchRecording(
  api: Api,
  id: string,
  wanted: () => boolean,
  onPart: (part: number) => void,
): Promise<Blob | null | Refusal> {
  const pieces: ArrayBuffer[] = [];
  let have = 0;
  for (;;) {
    const piece = await answer(
      api.GET("/api/v1/entries/{id}/audio", {
        params: { path: { id } },
        headers: { Range: `bytes=${have}-${have + PIECE_BYTES - 1}` },
        parseAs: "arrayBuffer",
      }),
    );
    if (!wanted()) return null;
    if (!piece.ok) return piece;
    const bytes = piece.value;
    // A proxy that takes no ranges sends the whole file, as 200.
    const range = piece.response.headers.get("Content-Range") ?? "";
    const [, from, all] = /^bytes (\d+)-\d+\/(\d+)$/.exec(range) ?? [];
    const isWhole = piece.response.status !== 206;
    const total = isWhole ? bytes.byteLength : Number(all);
    // Anything else would be put together into a damaged recording, and nobody would be told.
    if (isWhole ? have > 0 : Number(from) !== have || bytes.byteLength === 0)
      return BROKEN;
    pieces.push(bytes);
    have += bytes.byteLength;
    if (have > total) return BROKEN;
    onPart(total === 0 ? 1 : have / total);
    if (have === total) break;
  }
  return new Blob(pieces, { type: "audio/mp4" });
}

/** Why there is no recording. Only the server's own word says that it is gone. */
export function whyNot(
  refusal: Refusal,
  diary: Diary,
  api: Api,
): Problem | "gone" | "notReady" {
  switch (refusal.code) {
    case "not_found":
    case "entry.deleted":
      return "gone";
    case "audio.not_ready":
      return "notReady";
    default:
      return diary.noteRefusal(refusal, api);
  }
}
