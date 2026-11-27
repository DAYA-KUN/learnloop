/** YouTube MAIN-world helpers: captions track, description chapters, language. */

import { CaptionSegment } from "./platform";

async function fetchMainWorldPlayerResponse(): Promise<any | null> {
  try {
    if (!chrome?.runtime?.id) return null;
    const res = await chrome.runtime.sendMessage({ type: "YT_PLAYER_RESPONSE" });
    if (!res?.ok) return null;
    return res.data || null;
  } catch {
    return null;
  }
}

function parseJson3Captions(json: any): CaptionSegment[] {
  const events = json?.events;
  if (!Array.isArray(events)) return [];
  const out: CaptionSegment[] = [];
  for (const ev of events) {
    if (!ev?.segs) continue;
    const text = ev.segs
      .map((s: any) => s.utf8 || "")
      .join("")
      .replace(/\n/g, " ")
      .trim();
    if (!text || text === "\n") continue;
    const start = (ev.tStartMs || 0) / 1000;
    const dur = (ev.dDurationMs || 2000) / 1000;
    out.push({ start_seconds: start, end_seconds: start + dur, text });
  }
  return out;
}

function parseTimedText(xml: string): CaptionSegment[] {
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  const nodes = Array.from(doc.getElementsByTagName("text"));
  return nodes
    .map((node, i) => {
      const start = Number(node.getAttribute("start") || 0);
      const dur = Number(node.getAttribute("dur") || 2);
      const text = (node.textContent || "")
        .replace(/\n/g, " ")
        .replace(/&#39;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, "&")
        .trim();
      const end = start + dur;
      const nextStart = nodes[i + 1]
        ? Number(nodes[i + 1].getAttribute("start") || end)
        : end;
      return {
        start_seconds: start,
        end_seconds: Math.min(end, nextStart),
        text,
      };
    })
    .filter((s) => s.text);
}

export type YoutubeMeta = {
  videoId: string;
  languageCode: string;
  description: string;
  chapters: { title: string; start_seconds: number }[];
  captionTracks: { languageCode: string; baseUrl: string; kind?: string; name?: string }[];
};

export async function getYoutubeMeta(videoId: string): Promise<YoutubeMeta | null> {
  const player = await fetchMainWorldPlayerResponse();
  if (!player) return null;
  const responseVideoId = player?.videoDetails?.videoId;
  if (responseVideoId && responseVideoId !== videoId) return null;

  const description = String(player?.videoDetails?.shortDescription || "");
  const tracksRaw = player?.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
  const captionTracks = (Array.isArray(tracksRaw) ? tracksRaw : [])
    .filter((t: any) => t?.baseUrl)
    .map((t: any) => ({
      languageCode: String(t.languageCode || "und"),
      baseUrl: String(t.baseUrl),
      kind: t.kind ? String(t.kind) : undefined,
      name: t.name?.simpleText || t.name || undefined,
    }));

  const languageCode = pickDefaultLanguage(captionTracks, player);
  const chapters = parseDescriptionChapters(description);

  return {
    videoId,
    languageCode,
    description,
    chapters,
    captionTracks,
  };
}

function pickDefaultLanguage(
  tracks: { languageCode: string; kind?: string }[],
  player: any
): string {
  const audio =
    player?.videoDetails?.defaultAudioLanguage ||
    player?.microformat?.playerMicroformatRenderer?.audioLocale ||
    "";
  if (audio) return String(audio).split("-")[0];
  // Prefer non-English native/asr track for non-English videos
  const native = tracks.find((t) => t.kind !== "asr" && !t.languageCode.startsWith("en"));
  if (native) return native.languageCode.split("-")[0];
  const asr = tracks.find((t) => t.kind === "asr");
  if (asr) return asr.languageCode.split("-")[0];
  if (tracks[0]) return tracks[0].languageCode.split("-")[0];
  return "und";
}

/** Pick the caption track for the spoken/video language (NOT forced English). */
export function pickCaptionTrack(
  tracks: YoutubeMeta["captionTracks"],
  languageCode: string
): YoutubeMeta["captionTracks"][0] | null {
  if (!tracks.length) return null;
  const lang = (languageCode || "").split("-")[0];
  return (
    tracks.find((t) => t.languageCode.startsWith(lang) && t.kind !== "asr") ||
    tracks.find((t) => t.languageCode.startsWith(lang)) ||
    tracks.find((t) => t.kind === "asr") ||
    tracks[0]
  );
}

export async function downloadTrack(
  baseUrl: string,
  translateTo?: string | null
): Promise<CaptionSegment[]> {
  let url = String(baseUrl);
  // YouTube can serve translated timedtext via tlang=
  if (translateTo && translateTo !== "auto") {
    const u = new URL(url);
    u.searchParams.set("tlang", translateTo);
    url = u.toString();
  }
  const jsonUrl = url.includes("fmt=") ? url : `${url}${url.includes("?") ? "&" : "?"}fmt=json3`;
  try {
    const json = await fetch(jsonUrl, { credentials: "include" }).then((r) => r.json());
    const parsed = parseJson3Captions(json);
    if (parsed.length) return parsed;
  } catch {
    /* xml */
  }
  try {
    const xml = await fetch(url, { credentials: "include" }).then((r) => r.text());
    return parseTimedText(xml);
  } catch {
    return [];
  }
}

/**
 * Parse YouTube description chapter lines like:
 * 0:00 Intro
 * 1:30 Main idea
 * 10:05 Summary
 */
export function parseDescriptionChapters(
  description: string
): { title: string; start_seconds: number }[] {
  if (!description) return [];
  const lines = description.split(/\r?\n/);
  const out: { title: string; start_seconds: number }[] = [];
  const re = /^\s*((?:\d{1,2}:)?\d{1,2}:\d{2})\s+(.+?)\s*$/;
  for (const line of lines) {
    const m = line.match(re);
    if (!m) continue;
    const title = m[2].replace(/^[-–—•]\s*/, "").trim();
    if (!title || title.length < 2) continue;
    out.push({ title: title.slice(0, 120), start_seconds: parseClock(m[1]) });
  }
  // Need at least 2 chapter markers to treat as a chapter list
  return out.length >= 2 ? out : [];
}

function parseClock(value: string): number {
  const parts = value.split(":").map((p) => Number(p));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
}
