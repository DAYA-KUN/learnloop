export type DetectedVideo = {
  platform: "youtube" | "udemy" | "coursera";
  platform_video_id: string;
  title: string;
  channel: string | null;
  url: string;
  duration_seconds: number;
};

export type CaptionSegment = {
  start_seconds: number;
  end_seconds: number;
  text: string;
};

export function getVideoElement(): HTMLVideoElement | null {
  return (
    document.querySelector("video.html5-main-video") ||
    document.querySelector(".video-player video") ||
    document.querySelector("video[src]") ||
    document.querySelector("video")
  );
}

export function detectVideo(): DetectedVideo | null {
  const host = location.hostname;
  if (host.includes("youtube.com") || host.includes("youtu.be")) return detectYouTube();
  if (host.includes("udemy.com")) return detectUdemy();
  if (host.includes("coursera.org")) return detectCoursera();
  return null;
}

function detectYouTube(): DetectedVideo | null {
  const url = new URL(location.href);
  let id: string | null = null;
  if (url.pathname.startsWith("/watch")) id = url.searchParams.get("v");
  else if (url.pathname.startsWith("/shorts/")) id = url.pathname.split("/")[2] || null;
  else if (url.pathname.startsWith("/embed/")) id = url.pathname.split("/")[2] || null;
  else if (location.hostname.includes("youtu.be")) id = url.pathname.replace("/", "") || null;
  if (!id) return null;

  const title =
    document.querySelector("h1.ytd-watch-metadata yt-formatted-string")?.textContent?.trim() ||
    document.querySelector("h1 yt-formatted-string")?.textContent?.trim() ||
    document.title.replace(/ - YouTube$/i, "").trim();
  const channel =
    document.querySelector("#channel-name a")?.textContent?.trim() ||
    document.querySelector("ytd-channel-name a")?.textContent?.trim() ||
    null;
  const video = getVideoElement();
  return {
    platform: "youtube",
    platform_video_id: id,
    title: title || `YouTube ${id}`,
    channel,
    url: `https://www.youtube.com/watch?v=${id}`,
    duration_seconds: Math.round(video?.duration || 0),
  };
}

function detectUdemy(): DetectedVideo | null {
  const match = location.pathname.match(/\/lecture\/(\d+)/);
  const video = getVideoElement();
  if (!match && !video) return null;
  const lectureId = match?.[1] || hashId(location.pathname + (video?.currentSrc || ""));
  const title =
    document.querySelector("[data-purpose='lecture-title']")?.textContent?.trim() ||
    document.querySelector("h1")?.textContent?.trim() ||
    document.title.replace(/\s*\|\s*Udemy$/i, "").trim();
  const channel =
    document.querySelector("[data-purpose='instructor-name']")?.textContent?.trim() || "Udemy";
  return {
    platform: "udemy",
    platform_video_id: `udemy-${lectureId}`,
    title: title || `Udemy lecture ${lectureId}`,
    channel,
    url: location.href,
    duration_seconds: Math.round(video?.duration || 0),
  };
}

function detectCoursera(): DetectedVideo | null {
  const video = getVideoElement();
  if (!video && !location.pathname.includes("/lecture") && !location.pathname.includes("/learn/")) {
    return null;
  }
  const itemMatch =
    location.pathname.match(/\/item\/([^/]+)/) ||
    location.pathname.match(/\/lecture\/([^/]+)/) ||
    location.pathname.match(/\/([a-zA-Z0-9_-]{6,})\/?$/);
  const id = itemMatch?.[1] || hashId(location.pathname);
  const title =
    document.querySelector('[data-testid="lecture-title"], h1')?.textContent?.trim() ||
    document.title.replace(/\s*\|\s*Coursera$/i, "").trim();
  return {
    platform: "coursera",
    platform_video_id: `coursera-${id}`,
    title: title || `Coursera ${id}`,
    channel: "Coursera",
    url: location.href,
    duration_seconds: Math.round(video?.duration || 0),
  };
}

function hashId(input: string) {
  let h = 0;
  for (let i = 0; i < input.length; i++) h = (h * 31 + input.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/** @deprecated use harvestTranscript from ./transcribe */
export async function fetchCaptionSegments(
  platform: string,
  videoId: string
): Promise<CaptionSegment[] | null> {
  const { harvestTranscript } = await import("./transcribe");
  const result = await harvestTranscript(platform, videoId);
  return result.segments.length ? result.segments : null;
}
