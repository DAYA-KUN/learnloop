export function getYouTubeVideoId(): string | null {
  const url = new URL(location.href);
  if (url.pathname.startsWith("/watch")) return url.searchParams.get("v");
  if (url.pathname.startsWith("/shorts/")) return url.pathname.split("/")[2] || null;
  return null;
}

export function getVideoElement(): HTMLVideoElement | null {
  return document.querySelector("video.html5-main-video") || document.querySelector("video");
}

export function getVideoMeta() {
  const title =
    document.querySelector("h1.ytd-watch-metadata yt-formatted-string")?.textContent?.trim() ||
    document.title.replace(" - YouTube", "").trim();
  const channel =
    document.querySelector("#channel-name a")?.textContent?.trim() ||
    document.querySelector("ytd-channel-name a")?.textContent?.trim() ||
    null;
  const video = getVideoElement();
  return {
    title,
    channel,
    duration_seconds: Math.round(video?.duration || 0),
    thumbnail_url: null as string | null,
  };
}

/** Fetch authorized timedtext tracks exposed by YouTube player response when available. */
export async function fetchCaptionSegments(videoId: string): Promise<listSegment[] | null> {
  try {
    const html = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
      credentials: "include",
    }).then((r) => r.text());
    const match = html.match(/ytInitialPlayerResponse\s*=\s*(\{.+?\})\s*;/s);
    if (!match) return null;
    const player = JSON.parse(match[1]);
    const tracks = player?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
    if (!Array.isArray(tracks) || !tracks.length) return null;
    const track =
      tracks.find((t: any) => t.languageCode?.startsWith("en")) || tracks[0];
    if (!track?.baseUrl) return null;
    const xml = await fetch(track.baseUrl).then((r) => r.text());
    return parseTimedText(xml);
  } catch {
    return null;
  }
}

export type listSegment = {
  start_seconds: number;
  end_seconds: number;
  text: string;
};

function parseTimedText(xml: string): listSegment[] {
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  const nodes = Array.from(doc.getElementsByTagName("text"));
  return nodes.map((node, i) => {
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
  }).filter((s) => s.text);
}
