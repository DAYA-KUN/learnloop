/**
 * Live YouTube / player transcription.
 * Prefers full timedtext for the video’s own language (not forced English).
 */

import { CaptionSegment, getVideoElement } from "./platform";
import { downloadTrack, getYoutubeMeta, pickCaptionTrack } from "./youtubeMeta";

export type TranscriptHarvest = {
  segments: CaptionSegment[];
  source: "timedtext" | "textTracks" | "onscreen" | "mixed" | "none";
  detail: string;
  languageCode: string;
  chapters: { title: string; start_seconds: number }[];
  description: string;
};

/** Ask the background worker to read YouTube's player response in the page MAIN world. */
export async function fetchMainWorldPlayerResponse(): Promise<any | null> {
  try {
    if (!chrome?.runtime?.id) return null;
    const res = await chrome.runtime.sendMessage({ type: "YT_PLAYER_RESPONSE" });
    if (!res?.ok) return null;
    return res.data || null;
  } catch {
    return null;
  }
}

export function parseJson3Captions(json: any): CaptionSegment[] {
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

export function parseTimedText(xml: string): CaptionSegment[] {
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

export async function readPlayerTextTracks(): Promise<CaptionSegment[] | null> {
  const video = getVideoElement();
  if (!video || !video.textTracks || video.textTracks.length === 0) return null;

  for (let i = 0; i < video.textTracks.length; i++) {
    const track = video.textTracks[i];
    if (track.kind === "metadata") continue;
    try {
      track.mode = "hidden";
    } catch {
      /* ignore */
    }
  }

  await sleep(600);

  const segments: CaptionSegment[] = [];
  for (let i = 0; i < video.textTracks.length; i++) {
    const track = video.textTracks[i];
    const cues = track.cues;
    if (!cues || cues.length === 0) continue;
    for (let c = 0; c < cues.length; c++) {
      const cue = cues[c] as VTTCue;
      const text = String(cue.text || "")
        .replace(/<[^>]+>/g, "")
        .replace(/\n/g, " ")
        .trim();
      if (!text) continue;
      segments.push({
        start_seconds: cue.startTime,
        end_seconds: cue.endTime,
        text,
      });
    }
    if (segments.length) break;
  }
  return segments.length ? segments : null;
}

export function createOnscreenCaptionScanner() {
  const byKey = new Map<string, CaptionSegment>();

  const capture = () => {
    const video = getVideoElement();
    const t = video?.currentTime ?? 0;
    const nodes = document.querySelectorAll(
      [
        ".ytp-caption-segment",
        ".captions-text",
        ".ytp-caption-window-container span",
        "[class*='caption-cue']",
        "[data-purpose='captions-cue-text']",
        ".vjs-text-track-display > div > div",
      ].join(",")
    );
    if (!nodes.length) return;
    const text = Array.from(nodes)
      .map((n) => (n.textContent || "").replace(/\s+/g, " ").trim())
      .filter(Boolean)
      .join(" ")
      .trim();
    if (!text || text.length < 2) return;
    // Key by rounded time + text so the same caption line updates end time
    const key = `${Math.floor(t)}|${text.toLowerCase().slice(0, 80)}`;
    const existing = byKey.get(key);
    if (existing) {
      existing.end_seconds = Math.max(existing.end_seconds, t + 0.4);
      return;
    }
    byKey.set(key, {
      start_seconds: Math.max(0, t - 0.4),
      end_seconds: t + 1.2,
      text,
    });
  };

  const observer = new MutationObserver(() => capture());
  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    characterData: true,
  });
  const interval = window.setInterval(capture, 400);
  capture();

  return {
    snapshot(): CaptionSegment[] {
      return Array.from(byKey.values()).sort((a, b) => a.start_seconds - b.start_seconds);
    },
    stop() {
      observer.disconnect();
      window.clearInterval(interval);
    },
  };
}

export async function harvestTranscript(
  platform: string,
  videoId: string,
  onStatus?: (msg: string) => void,
  options?: { translateTo?: string | null }
): Promise<TranscriptHarvest> {
  const status = onStatus || (() => undefined);
  let languageCode = "und";
  let chapters: { title: string; start_seconds: number }[] = [];
  let description = "";
  const buckets: CaptionSegment[][] = [];
  let source: TranscriptHarvest["source"] = "none";
  const translateTo = options?.translateTo && options.translateTo !== "auto" ? options.translateTo : null;

  if (platform === "youtube") {
    status("Running — fetching YouTube caption track…");
    const meta = await getYoutubeMeta(videoId);
    if (meta) {
      languageCode = meta.languageCode || "und";
      chapters = meta.chapters;
      description = meta.description;
      const track = pickCaptionTrack(meta.captionTracks, languageCode);
      if (track) {
        status(
          `Running — downloading ${translateTo || languageCode} captions (${meta.captionTracks.length} tracks)…`
        );
        const timed = await downloadTrack(track.baseUrl, translateTo);
        if (timed.length) {
          buckets.push(timed);
          source = "timedtext";
          status(`Running — full timedtext: ${timed.length} caption lines`);
        }
      }
    }
  }

  // Only use textTracks / onscreen as fill if timedtext missing or very thin
  const soFar = mergeSegments(buckets);
  if (soFar.length < 12) {
    status("Running — reading player text tracks…");
    const tracks = await readPlayerTextTracks();
    if (tracks?.length) {
      buckets.push(tracks);
      source = source === "none" ? "textTracks" : "mixed";
    }
  }

  const afterTracks = mergeSegments(buckets);
  // Brief on-screen capture only if we still lack a real transcript
  if (afterTracks.length < 8) {
    const video = getVideoElement();
    if (video && !video.paused) {
      status("Running — capturing on-screen CC briefly…");
      const scanner = createOnscreenCaptionScanner();
      await sleep(8000);
      const live = scanner.snapshot();
      scanner.stop();
      if (live.length) {
        buckets.push(live);
        source = source === "none" ? "onscreen" : "mixed";
      }
    } else {
      status("Running — play with CC on if captions are missing…");
    }
  }

  const segments = mergeSegments(buckets);
  if (!segments.length) {
    return {
      segments: [],
      source: "none",
      detail: "No YouTube captions found. Turn CC on for this video.",
      languageCode,
      chapters,
      description,
    };
  }
  return {
    segments,
    source,
    detail: `${segments.length} caption lines (${source}) · lang ${languageCode}`,
    languageCode,
    chapters,
    description,
  };
}

function mergeSegments(groups: CaptionSegment[][]): CaptionSegment[] {
  const map = new Map<string, CaptionSegment>();
  for (const group of groups) {
    for (const s of group) {
      const key = `${s.start_seconds.toFixed(1)}|${s.text.toLowerCase().slice(0, 60)}`;
      if (!map.has(key)) map.set(key, { ...s });
      else {
        const prev = map.get(key)!;
        prev.end_seconds = Math.max(prev.end_seconds, s.end_seconds);
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => a.start_seconds - b.start_seconds);
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
