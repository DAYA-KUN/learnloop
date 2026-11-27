export type PanelState = {
  status: string;
  video?: any;
  currentTime?: number;
};

type LangMode = "auto" | "en";

let cachedVideo: any = null;
let cachedTime = 0;
let liveSegments: { start_seconds: number; end_seconds: number; text: string }[] = [];
let detectedLang = "auto";
let langMode: LangMode = "auto";
let onLanguageChange: ((mode: LangMode) => void) | null = null;

export function setLanguageChangeHandler(handler: (mode: LangMode) => void) {
  onLanguageChange = handler;
}

export function setDetectedLanguage(code: string) {
  detectedLang = (code || "und").split("-")[0];
  const sel = document.getElementById("ll-lang") as HTMLSelectElement | null;
  if (!sel) return;
  const autoLabel = detectedLang && detectedLang !== "und" ? `Auto (${detectedLang})` : "Auto (video language)";
  const autoOpt = sel.querySelector('option[value="auto"]');
  if (autoOpt) autoOpt.textContent = autoLabel;
  if (langMode === "auto") sel.value = "auto";
}

export function ensurePanel() {
  let host = document.getElementById("learnloop-panel-host");
  if (host) return host;
  host = document.createElement("div");
  host.id = "learnloop-panel-host";
  host.innerHTML = `
    <button id="ll-panel-toggle" class="ll-fab" title="LearnLoop">LL</button>
    <aside id="ll-panel" class="ll-panel" hidden>
      <div class="ll-resize ll-resize-n" data-edge="n"></div>
      <div class="ll-resize ll-resize-s" data-edge="s"></div>
      <div class="ll-resize ll-resize-e" data-edge="e"></div>
      <div class="ll-resize ll-resize-w" data-edge="w"></div>
      <div class="ll-resize ll-resize-se" data-edge="se"></div>
      <div class="ll-panel-header">
        <div>
          <strong>LearnLoop</strong>
          <div id="ll-status" class="ll-status">Detecting video…</div>
        </div>
        <button id="ll-panel-close" class="ll-btn ll-btn-ghost">Close</button>
      </div>
      <div class="ll-lang-row">
        <label for="ll-lang">Language</label>
        <select id="ll-lang" title="Auto = video/caption language. English translates notes & summary.">
          <option value="auto" selected>Auto (video language)</option>
          <option value="en">English</option>
        </select>
      </div>
      <div class="ll-tabs">
        <button data-tab="summary" class="active">Summary</button>
        <button data-tab="notes">Notes</button>
        <button data-tab="transcript">Transcript</button>
        <button data-tab="topics">Topics</button>
      </div>
      <div id="ll-panel-body" class="ll-panel-body"></div>
    </aside>
  `;
  document.documentElement.appendChild(host);

  const panel = host.querySelector("#ll-panel") as HTMLElement;
  restorePanelSize(panel);

  host.querySelector("#ll-panel-toggle")!.addEventListener("click", () => {
    panel.hidden = !panel.hidden;
  });
  host.querySelector("#ll-panel-close")!.addEventListener("click", () => {
    panel.hidden = true;
  });

  host.querySelectorAll(".ll-tabs button").forEach((btn) => {
    btn.addEventListener("click", () => {
      host!.querySelectorAll(".ll-tabs button").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const tab = (btn as HTMLElement).dataset.tab!;
      renderPanelTab(tab);
    });
  });

  const lang = host.querySelector("#ll-lang") as HTMLSelectElement | null;
  lang?.addEventListener("change", () => {
    langMode = (lang.value === "en" ? "en" : "auto") as LangMode;
    void chrome.storage.local.set({ contentLanguage: langMode }).catch(() => undefined);
    updatePanelStatus(
      langMode === "en"
        ? "Language: English — regenerating notes/summary…"
        : `Language: Auto (${detectedLang}) — regenerating…`
    );
    onLanguageChange?.(langMode);
  });

  enablePanelResize(panel);
  return host;
}

function restorePanelSize(panel: HTMLElement) {
  try {
    const raw = localStorage.getItem("ll-panel-size");
    if (!raw) return;
    const size = JSON.parse(raw);
    if (size.width) panel.style.width = `${size.width}px`;
    if (size.height) panel.style.height = `${size.height}px`;
  } catch {
    /* ignore */
  }
}

function enablePanelResize(panel: HTMLElement) {
  const handles = panel.querySelectorAll(".ll-resize");
  handles.forEach((handle) => {
    handle.addEventListener("mousedown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const edge = (handle as HTMLElement).dataset.edge || "se";
      const startX = (ev as MouseEvent).clientX;
      const startY = (ev as MouseEvent).clientY;
      const rect = panel.getBoundingClientRect();
      const startW = rect.width;
      const startH = rect.height;

      const onMove = (e: MouseEvent) => {
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        let w = startW;
        let h = startH;
        if (edge.includes("e") || edge === "se") w = startW + dx;
        if (edge.includes("w")) w = startW - dx;
        if (edge.includes("s") || edge === "se") h = startH + dy;
        if (edge.includes("n")) h = startH - dy;
        w = Math.max(280, Math.min(window.innerWidth - 24, w));
        h = Math.max(280, Math.min(window.innerHeight - 24, h));
        panel.style.width = `${w}px`;
        panel.style.height = `${h}px`;
        panel.style.maxHeight = "none";
      };
      const onUp = () => {
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
        const r = panel.getBoundingClientRect();
        try {
          localStorage.setItem(
            "ll-panel-size",
            JSON.stringify({ width: Math.round(r.width), height: Math.round(r.height) })
          );
        } catch {
          /* ignore */
        }
      };
      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
    });
  });
}

export function updatePanelStatus(status: string) {
  ensurePanel();
  const el = document.getElementById("ll-status");
  if (el) el.textContent = status;
  try {
    if (!chrome?.runtime?.id) return;
    void chrome.storage.local
      .set({
        pageStatus: status,
        pageStatusAt: Date.now(),
      })
      .catch(() => undefined);
  } catch {
    /* invalidated */
  }
}

export function setPanelVideo(video: any) {
  cachedVideo = video;
  // Seed live transcript from full timedtext
  liveSegments = [...(video?.transcript?.segments || [])];
  const active = document.querySelector(".ll-tabs button.active") as HTMLElement | null;
  renderPanelTab(active?.dataset.tab || "summary");
}

export function clearPanelVideo(status = "Running — processing this video…") {
  cachedVideo = null;
  cachedTime = 0;
  liveSegments = [];
  updatePanelStatus(status);
  const body = document.getElementById("ll-panel-body");
  if (body) body.innerHTML = `<p class="ll-muted">${status}</p>`;
}

/** Merge a live on-screen caption into the transcript list while the video plays. */
export function ingestLiveCaption(seg: { start_seconds: number; end_seconds: number; text: string }) {
  if (!seg?.text) return;
  const key = seg.text.toLowerCase().trim();
  const existing = liveSegments.find(
    (s) => Math.abs(s.start_seconds - seg.start_seconds) < 1.2 && s.text.toLowerCase().trim() === key
  );
  if (existing) {
    existing.end_seconds = Math.max(existing.end_seconds, seg.end_seconds);
  } else {
    // Avoid near-duplicates of the same line a second later
    const near = liveSegments.find(
      (s) => Math.abs(s.start_seconds - seg.start_seconds) < 2 && s.text.toLowerCase().includes(key.slice(0, 24))
    );
    if (near) {
      near.end_seconds = Math.max(near.end_seconds, seg.end_seconds);
    } else {
      liveSegments.push({ ...seg });
      liveSegments.sort((a, b) => a.start_seconds - b.start_seconds);
    }
  }
  if (cachedVideo) {
    cachedVideo.transcript = cachedVideo.transcript || { segments: [] };
    cachedVideo.transcript.segments = liveSegments;
  }
  const active = document.querySelector(".ll-tabs button.active") as HTMLElement | null;
  if (active?.dataset.tab === "transcript") renderPanelTab("transcript");
}

export function setPanelTime(time: number) {
  cachedTime = time;
  const active = document.querySelector(".ll-tabs button.active") as HTMLElement | null;
  if (active?.dataset.tab === "transcript") renderPanelTab("transcript");
}

function renderPanelTab(tab: string) {
  const body = document.getElementById("ll-panel-body");
  if (!body) return;
  if (!cachedVideo) {
    body.innerHTML = `<p class="ll-muted">Waiting for video processing…</p>`;
    return;
  }

  if (tab === "summary") {
    const s = cachedVideo.summary;
    const takeaways = (s?.key_takeaways || []).filter((x: string) => String(x || "").trim());
    const concepts = (s?.concepts || []).filter((x: string) => String(x || "").trim());
    body.innerHTML = `
      <div class="ll-summary">
        <p class="ll-summary-lead">${escape(s?.overview || "No summary yet.")}</p>
        ${
          takeaways.length
            ? `<div class="ll-summary-block"><h4>Key points</h4><ol class="ll-summary-list">${takeaways
                .map((x: string) => `<li>${escape(x)}</li>`)
                .join("")}</ol></div>`
            : ""
        }
        ${
          concepts.length
            ? `<div class="ll-summary-block"><h4>Topics covered</h4><div class="ll-chip-row">${concepts
                .map((x: string) => `<span class="ll-chip">${escape(x)}</span>`)
                .join("")}</div></div>`
            : ""
        }
      </div>
    `;
    return;
  }

  if (tab === "notes") {
    body.innerHTML =
      (cachedVideo.notes || [])
        .map(
          (n: any) => `
      <article class="ll-note" data-note-id="${n.id}">
        <div class="ll-note-top">
          <strong>${escape(n.title)}</strong>
          <button class="ll-copy" data-copy="${n.id}">Copy</button>
        </div>
        <div class="ll-note-body">${formatNoteHtml(n.content)}</div>
      </article>`
        )
        .join("") || `<p class="ll-muted">No notes generated.</p>`;
    body.querySelectorAll(".ll-copy").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = Number((btn as HTMLElement).dataset.copy);
        const note = cachedVideo.notes.find((n: any) => n.id === id);
        if (note) navigator.clipboard.writeText(note.content);
      });
    });
    return;
  }

  if (tab === "transcript") {
    const segs = liveSegments.length ? liveSegments : cachedVideo.transcript?.segments || [];
    if (!segs.length) {
      body.innerHTML = `<p class="ll-muted">No captions yet. Turn CC on and play — lines appear here live.</p>`;
      return;
    }
    body.innerHTML = segs
      .map((s: any) => {
        const active = cachedTime >= s.start_seconds - 0.15 && cachedTime <= s.end_seconds + 0.35;
        return `<button class="ll-seg ${active ? "active" : ""}" data-start="${s.start_seconds}">
          <span class="ll-ts">${formatTime(s.start_seconds)}</span>
          <span>${escape(s.text)}</span>
        </button>`;
      })
      .join("");
    body.querySelectorAll(".ll-seg").forEach((btn) => {
      btn.addEventListener("click", () => {
        const start = Number((btn as HTMLElement).dataset.start);
        const video = document.querySelector("video") as HTMLVideoElement | null;
        if (video) {
          video.currentTime = start;
          video.play();
        }
      });
    });
    const activeEl = body.querySelector(".ll-seg.active") as HTMLElement | null;
    activeEl?.scrollIntoView({ block: "nearest" });
    return;
  }

  if (tab === "topics") {
    body.innerHTML =
      (cachedVideo.topics || [])
        .map(
          (t: any) => `
      <button class="ll-topic-row" data-start="${t.start_seconds}">
        <div>
          <strong>${escape(t.title)}</strong>
          <p>${escape(t.summary || "")}</p>
        </div>
        <span>${formatTime(t.start_seconds)} – ${formatTime(t.end_seconds)}</span>
      </button>`
        )
        .join("") || `<p class="ll-muted">No topics yet.</p>`;
    body.querySelectorAll(".ll-topic-row").forEach((btn) => {
      btn.addEventListener("click", () => {
        const start = Number((btn as HTMLElement).dataset.start);
        const video = document.querySelector("video") as HTMLVideoElement | null;
        if (video) {
          video.currentTime = start;
          video.play();
        }
      });
    });
  }
}

/** Clean note HTML — no language banners / repeated labels. */
function formatNoteHtml(content: string) {
  const cleaned = String(content || "")
    .replace(/\*\*Language:\*\*[^\n]*/gi, "")
    .replace(/\*\*From the video transcript\*\*/gi, "")
    .replace(/^##\s+/gm, "")
    .replace(/\*\*/g, "")
    .trim();
  return cleaned
    .split(/\n+/)
    .filter(Boolean)
    .map((line) => {
      if (line.startsWith("•") || line.startsWith("-")) {
        return `<p class="ll-note-line">${escape(line.replace(/^[-•]\s*/, "• "))}</p>`;
      }
      return `<p class="ll-note-line">${escape(line)}</p>`;
    })
    .join("");
}

function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function escape(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
