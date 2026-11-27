import {
  defaultPolicy,
  ExtensionContextInvalidatedError,
  extApi,
  getStoredAuth,
  LearningPolicy,
  savePolicy,
} from "../shared/api";
import { isExtensionContextValid } from "../shared/extensionContext";
import {
  clearPanelVideo,
  ensurePanel,
  ingestLiveCaption,
  setDetectedLanguage,
  setLanguageChangeHandler,
  setPanelTime,
  setPanelVideo,
  updatePanelStatus,
} from "./panel";
import { hideQuizOverlay, showQuizOverlay } from "./quizOverlay";
import { detectVideo, getVideoElement } from "./platform";
import { createOnscreenCaptionScanner, harvestTranscript } from "./transcribe";
import "./content.css";

type Checkpoint = {
  trigger: number;
  topicName: string;
  question: any;
  source?: "ai" | "teacher";
  fired: boolean;
};

let currentKey: string | null = null;
let learningVideo: any = null;
let sessionId: number | null = null;
let policy: LearningPolicy = defaultPolicy;
let checkpoints: Checkpoint[] = [];
let quizOpen = false;
let watchAccum = 0;
let lastTick = 0;
let pendingRetries: { question: any; topicName: string; dueAtMs: number }[] = [];
let monitorBound = false;
let dead = false;
let navTimer: ReturnType<typeof setInterval> | null = null;
let syncTimer: ReturnType<typeof setInterval> | null = null;
let quizTimer: ReturnType<typeof setInterval> | null = null;
let liveScanner: ReturnType<typeof createOnscreenCaptionScanner> | null = null;
let contentLanguage: "auto" | "en" = "auto";
let lastDetected: ReturnType<typeof detectVideo> = null;
let sourceLanguage = "und";
let activeStudentId = 0;
let lastCountdownLabel = "";
let checkpointDurationUsed = 0;

function normalizePolicy(raw: Partial<LearningPolicy> | null | undefined): LearningPolicy {
  const p = { ...defaultPolicy, ...(raw || {}) };
  p.quiz_interval_seconds = Math.max(60, Number(p.quiz_interval_seconds) || 300);
  p.retry_interval_seconds = Math.max(30, Number(p.retry_interval_seconds) || 180);
  p.interactive_enabled = p.interactive_enabled !== false;
  p.auto_pause = p.auto_pause !== false;
  p.allow_skip = p.allow_skip !== false;
  return p;
}

ensurePanel();
setLanguageChangeHandler((mode) => {
  contentLanguage = mode;
  if (lastDetected) {
    currentKey = null; // force reprocess with new language
    void handleVideoPage();
  }
});
boot().catch(handleBootError);

function markDead(message = "Extension was reloaded — refresh this YouTube tab.") {
  if (dead) return;
  dead = true;
  if (navTimer) clearInterval(navTimer);
  if (syncTimer) clearInterval(syncTimer);
  if (quizTimer) clearInterval(quizTimer);
  liveScanner?.stop();
  liveScanner = null;
  if (livePushTimer) clearInterval(livePushTimer);
  livePushTimer = null;
  navTimer = null;
  syncTimer = null;
  quizTimer = null;
  try {
    updatePanelStatus(message);
  } catch {
    /* panel may already be gone */
  }
}

function handleBootError(err: unknown) {
  if (err instanceof ExtensionContextInvalidatedError || !isExtensionContextValid()) {
    markDead();
    return;
  }
  console.warn("[LearnLoop]", err);
}

async function boot() {
  if (!isExtensionContextValid()) {
    markDead();
    return;
  }
  const auth = await getStoredAuth();
  policy = normalizePolicy(auth.policy);
  if (!auth.token) {
    updatePanelStatus("Sign in via the LearnLoop popup.");
  } else {
    try {
      policy = normalizePolicy(await extApi.learningPolicy());
      await savePolicy(policy);
    } catch (err) {
      if (err instanceof ExtensionContextInvalidatedError) {
        markDead();
        return;
      }
      /* use cached policy */
    }
  }
  observeNavigation();
  void handleVideoPage();
}

function observeNavigation() {
  let last = location.href;
  const check = () => {
    if (dead || !isExtensionContextValid()) {
      markDead();
      return;
    }
    if (location.href !== last) {
      last = location.href;
      void handleVideoPage();
    }
  };
  navTimer = setInterval(check, 800);
  window.addEventListener("yt-navigate-finish", check as EventListener);
}

async function handleVideoPage() {
  if (dead || !isExtensionContextValid()) {
    markDead();
    return;
  }

  const detected = detectVideo();
  if (!detected) {
    updatePanelStatus("Open a YouTube or Udemy video page.");
    return;
  }

  const key = `${detected.platform}:${detected.platform_video_id}`;
  if (key === currentKey && learningVideo) return;

  currentKey = key;
  learningVideo = null;
  sessionId = null;
  checkpoints = [];
  quizOpen = false;
  watchAccum = 0;
  lastTick = 0;
  pendingRetries = [];
  monitorBound = false; // re-bind timeupdate on the current video element
  hideQuizOverlay();
  // Wipe previous video’s notes immediately (prevents “hardcoded” look from stale panel)
  clearPanelVideo(`Running — detected “${detected.title.slice(0, 60)}”…`);

  let auth;
  try {
    auth = await getStoredAuth();
  } catch (err) {
    if (err instanceof ExtensionContextInvalidatedError) {
      markDead();
      return;
    }
    throw err;
  }
  if (!auth.token) {
    updatePanelStatus("Sign in via LearnLoop popup to start.");
    return;
  }

  try {
    policy = normalizePolicy(await extApi.learningPolicy());
    await savePolicy(policy);
  } catch (err) {
    if (err instanceof ExtensionContextInvalidatedError) {
      markDead();
      return;
    }
    policy = normalizePolicy(auth.policy);
  }

  lastDetected = detected;
  updatePanelStatus("Running — waiting for video player…");
  await waitForVideo();
  if (currentKey !== key) return;
  const videoEl = getVideoElement();
  if (videoEl?.duration) detected.duration_seconds = Math.round(videoEl.duration);

  // Full YouTube timedtext in video language (or English if user selected English)
  const harvest = await harvestTranscript(
    detected.platform,
    detected.platform_video_id,
    (msg) => {
      if (currentKey === key) updatePanelStatus(msg);
    },
    { translateTo: contentLanguage === "en" ? "en" : null }
  );
  if (currentKey !== key) return;

  sourceLanguage = harvest.languageCode || "und";
  setDetectedLanguage(sourceLanguage);

  const captions = harvest.segments;
  if (captions.length) {
    updatePanelStatus(
      `Processing — ${captions.length} caption lines (${harvest.source}, ${
        contentLanguage === "en" ? "en" : sourceLanguage
      })…`
    );
  } else {
    updatePanelStatus("Processing — no captions yet. Turn CC on and play.");
  }

  try {
    updatePanelStatus("Processing video — generating notes & quizzes…");
    const video = await extApi.processVideo({
      platform: detected.platform,
      platform_video_id: detected.platform_video_id,
      title: detected.title,
      channel: detected.channel,
      url: detected.url,
      duration_seconds: detected.duration_seconds || 1140,
      thumbnail_url:
        detected.platform === "youtube"
          ? `https://i.ytimg.com/vi/${detected.platform_video_id}/hqdefault.jpg`
          : null,
      caption_segments: captions.length ? captions : undefined,
      force_reprocess: true,
      difficulty: policy.difficulty || "medium",
      content_language: contentLanguage,
      source_language: sourceLanguage,
      description: harvest.description || undefined,
      description_chapters: harvest.chapters?.length ? harvest.chapters : undefined,
    });
    if (currentKey !== key) return;
    learningVideo = video;
    setPanelVideo(video);
    const teacherCount = (video.quizzes || []).filter((q: any) => q.source === "teacher").length;
    const aiCount = (video.quizzes || []).filter((q: any) => q.source !== "teacher").length;
    const src = video.transcript?.source || harvest.source;
    const langNote = contentLanguage === "en" ? "EN" : sourceLanguage.toUpperCase();
    const capNote = captions.length
      ? ` · ${captions.length} captions (${src})`
      : " · no captions";
    const session = await extApi.startSession(video.id);
    sessionId = session.session_id;
    const authNow = await getStoredAuth();
    activeStudentId = authNow.user?.id || 0;
    pendingRetries = [];
    buildCheckpoints(video, activeStudentId);
    const nextQuiz = checkpoints[0]?.trigger;
    const nextNote =
      nextQuiz != null
        ? ` · next quiz @ ${Math.floor(nextQuiz / 60)}:${String(Math.floor(nextQuiz % 60)).padStart(2, "0")} · ${checkpoints.length} quizzes`
        : " · no quiz checkpoints";
    updatePanelStatus(
      `Ready — AI ${aiCount} · teacher ${teacherCount} · every ${Math.round(
        policy.quiz_interval_seconds / 60
      )} min · ${langNote}${capNote}${nextNote}`
    );
    attachPlaybackMonitor();
    startLiveCaptionFeed();
  } catch (err: any) {
    if (err instanceof ExtensionContextInvalidatedError || !isExtensionContextValid()) {
      markDead();
      return;
    }
    updatePanelStatus(err.message || "Failed to process video");
  }
}

let livePushTimer: ReturnType<typeof setInterval> | null = null;

function startLiveCaptionFeed() {
  liveScanner?.stop();
  if (livePushTimer) clearInterval(livePushTimer);
  liveScanner = createOnscreenCaptionScanner();
  const push = () => {
    if (dead || !liveScanner) return;
    const snap = liveScanner.snapshot();
    for (const seg of snap.slice(-12)) ingestLiveCaption(seg);
  };
  push();
  livePushTimer = setInterval(push, 900);
}

function resolveDuration(video: any) {
  const liveDur = getVideoElement()?.duration;
  if (Number.isFinite(liveDur) && (liveDur as number) > 30) return Math.round(liveDur as number);
  if (video?.duration_seconds && video.duration_seconds > 30) return Number(video.duration_seconds);
  return 1200;
}

function buildCheckpoints(video: any, studentId = 0) {
  checkpoints = [];
  if (!policy.interactive_enabled) return;

  const quizzes = video.quizzes || [];
  const topics = video.topics || [];
  const topicName = (topicId: number | null) =>
    topics.find((t: any) => t.id === topicId)?.title || "This section";

  const teacherQuizzes = quizzes.filter((q: any) => q.source === "teacher");
  const aiQuizzes = quizzes.filter((q: any) => q.source !== "teacher");
  const duration = resolveDuration(video);
  checkpointDurationUsed = duration;

  // Teacher bank: shuffle per student; keep near topic / teacher trigger time
  const shuffledTeacher = seededShuffle(
    teacherQuizzes,
    `${studentId}:${video.id || video.platform_video_id}`
  );
  for (const qz of shuffledTeacher) {
    const question = qz.questions?.[0];
    if (!question?.id || !question?.options?.length) continue;
    let trigger = Number(qz.trigger_seconds) || 0;
    if (trigger <= 0 && topics.length) {
      const topic = topics.find((t: any) => t.id === qz.topic_id) || topics[0];
      trigger = Math.min(duration - 5, Math.max(30, (topic.start_seconds + topic.end_seconds) / 2));
    }
    checkpoints.push({
      trigger,
      topicName: `Teacher · ${topicName(qz.topic_id)}`,
      question,
      source: "teacher",
      fired: false,
    });
  }

  // AI quizzes on admin/teacher interval — schedule across the FULL video length
  const interval = normalizePolicy(policy).quiz_interval_seconds;
  let t = interval;
  let i = 0;
  while (t < duration && aiQuizzes.length) {
    const qz = aiQuizzes[i % aiQuizzes.length];
    const question = qz.questions?.[0];
    if (question?.id && question?.options?.length) {
      const clash = checkpoints.some((c) => Math.abs(c.trigger - t) < 15);
      if (!clash) {
        checkpoints.push({
          trigger: t,
          topicName: topicName(qz.topic_id),
          question,
          source: "ai",
          fired: false,
        });
      }
    }
    t += interval;
    i += 1;
    if (i > 200) break;
  }

  checkpoints.sort((a, b) => a.trigger - b.trigger);
  console.info(
    "[LearnLoop] checkpoints",
    checkpoints.map((c) => ({ t: c.trigger, id: c.question?.id, src: c.source })),
    "interval",
    interval,
    "duration",
    duration
  );
}

/** If YouTube duration loads late, extend the quiz schedule so 10m / 15m quizzes exist. */
function maybeExtendCheckpoints() {
  if (!learningVideo || !policy.interactive_enabled) return;
  const duration = resolveDuration(learningVideo);
  if (duration <= checkpointDurationUsed + 30) return;
  const firedMap = new Map(checkpoints.filter((c) => c.fired).map((c) => [c.trigger, true]));
  buildCheckpoints(learningVideo, activeStudentId);
  for (const cp of checkpoints) {
    if (firedMap.has(cp.trigger)) cp.fired = true;
    // Also mark earlier times as fired if we already passed them without a quiz open
  }
  checkpointDurationUsed = duration;
}

/** Deterministic shuffle so the same student gets a stable personal order. */
function seededShuffle<T>(items: T[], seed: string): T[] {
  const arr = [...items];
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  for (let i = arr.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    const j = Math.abs(h) % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
function setCountdownStatus(label: string) {
  if (label === lastCountdownLabel) return;
  lastCountdownLabel = label;
  updatePanelStatus(label);
}

function attachPlaybackMonitor() {
  // Polling is required: YouTube often replaces <video> and drops timeupdate listeners.
  if (quizTimer) clearInterval(quizTimer);
  monitorBound = true;
  lastCountdownLabel = "";

  const tick = () => {
    if (dead || !learningVideo) return;
    if (!isExtensionContextValid()) {
      markDead();
      return;
    }

    const el = getVideoElement();
    if (!el) return;
    const now = el.currentTime || 0;
    setPanelTime(now);
    maybeExtendCheckpoints();

    if (quizOpen) {
      if (!el.paused) el.pause();
      return;
    }

    if (!el.paused) {
      if (lastTick > 0) {
        const delta = Math.max(0, Math.min(1.25, now - lastTick));
        if (delta > 0 && delta < 1.25) watchAccum += delta;
      }
      lastTick = now;
    } else {
      lastTick = now;
    }

    if (sessionId && Math.floor(watchAccum) % 15 === 0) {
      void extApi
        .updateSession(sessionId, {
          watch_seconds: watchAccum,
          video_position: now,
          event_type: "heartbeat",
        })
        .catch((err) => {
          if (err instanceof ExtensionContextInvalidatedError) markDead();
        });
    }

    if (!policy.interactive_enabled) return;

    // Skip-retry: wall-clock seconds after Skip (updates every second in status)
    const nextRetry = pendingRetries.slice().sort((a, b) => a.dueAtMs - b.dueAtMs)[0];
    if (nextRetry) {
      const left = Math.max(0, Math.ceil((nextRetry.dueAtMs - Date.now()) / 1000));
      setCountdownStatus(`Skipped quiz returns in ${left}s`);
      if (left <= 0) {
        pendingRetries = pendingRetries.filter((r) => r !== nextRetry);
        lastCountdownLabel = "";
        void openQuestion(nextRetry.question, nextRetry.topicName, checkpoints.length || 1, 1);
        return;
      }
      // While a skip-retry is pending, still allow later scheduled quizzes if user seeked ahead
    }

    // Scheduled quizzes due at/before current playback time
    const due = checkpoints.filter((c) => !c.fired && now + 0.2 >= c.trigger);
    if (due.length) {
      // If user seeked past several quiz times, show the latest due one;
      // mark earlier missed ones fired so the 10-min quiz can appear at 10 min.
      const latest = due[due.length - 1];
      for (const c of due) {
        if (c !== latest) c.fired = true;
      }
      latest.fired = true;
      lastCountdownLabel = "";
      const qNum = checkpoints.indexOf(latest) + 1;
      updatePanelStatus(
        `Quiz ${qNum}/${checkpoints.length} — at ${Math.round(latest.trigger / 60)} min`
      );
      void openQuestion(latest.question, latest.topicName, checkpoints.length, qNum);
      return;
    }

    const nextCp = checkpoints.find((c) => !c.fired);
    if (nextCp && !nextRetry) {
      const left = Math.max(0, Math.ceil(nextCp.trigger - now));
      const mm = Math.floor(left / 60);
      const ss = String(left % 60).padStart(2, "0");
      const qNum = checkpoints.indexOf(nextCp) + 1;
      setCountdownStatus(
        `Next quiz ${qNum}/${checkpoints.length} in ${mm}:${ss} (every ${Math.round(policy.quiz_interval_seconds / 60)} min)`
      );
    }

    if (el.duration && now / el.duration > 0.95 && sessionId) {
      void extApi
        .updateSession(sessionId, { watch_seconds: watchAccum, completed: true })
        .catch((err) => {
          if (err instanceof ExtensionContextInvalidatedError) markDead();
        });
    }
  };

  quizTimer = setInterval(tick, 400);
  tick();

  const video = getVideoElement();
  if (video) {
    video.addEventListener("play", () => {
      if (quizOpen) video.pause();
    });
    video.addEventListener("seeked", () => {
      // Re-evaluate quizzes immediately after scrubbing the timeline
      if (!quizOpen) tick();
    });
  }
}

async function openQuestion(question: any, topicName: string, total: number, number: number) {
  if (!question?.id) {
    console.warn("[LearnLoop] openQuestion skipped — missing question id", question);
    quizOpen = false;
    return;
  }
  if (!question.options?.length) {
    console.warn("[LearnLoop] openQuestion skipped — no options", question);
    quizOpen = false;
    return;
  }

  const video = getVideoElement();
  quizOpen = true;
  if (policy.auto_pause !== false && video) {
    try {
      video.pause();
    } catch {
      /* ignore */
    }
  }

  showQuizOverlay({
    topicName,
    questionNumber: number,
    totalQuestions: total,
    question,
    allowSkip: policy.allow_skip !== false,
    requireCorrect: true,
    onSubmit: async (optionId) => {
      return extApi.submitAnswer({
        question_id: question.id,
        session_id: sessionId,
        selected_option_id: optionId,
        was_skipped: false,
      });
    },
    onSkip: async () => {
      const retrySec = normalizePolicy(policy).retry_interval_seconds;
      await extApi.submitAnswer({
        question_id: question.id,
        session_id: sessionId,
        was_skipped: true,
      });
      pendingRetries.push({
        question,
        topicName,
        dueAtMs: Date.now() + retrySec * 1000,
      });
      lastCountdownLabel = "";
      updatePanelStatus(`Skipped — quiz returns in ${retrySec}s`);
    },
    onContinue: () => {
      quizOpen = false;
      lastCountdownLabel = "";
      const el = getVideoElement() || video;
      if (policy.auto_pause !== false && el) {
        void el.play().catch(() => undefined);
      }
      // Immediately check for the next due quiz (e.g. 10-min after finishing 5-min)
      setTimeout(() => {
        const v = getVideoElement();
        if (!v || quizOpen || dead) return;
        const now = v.currentTime || 0;
        const due = checkpoints.filter((c) => !c.fired && now + 0.2 >= c.trigger);
        if (due.length) {
          const latest = due[due.length - 1];
          for (const c of due) if (c !== latest) c.fired = true;
          latest.fired = true;
          const qNum = checkpoints.indexOf(latest) + 1;
          void openQuestion(latest.question, latest.topicName, checkpoints.length, qNum);
        }
      }, 300);
    },
  });
}

function waitForVideo() {
  return new Promise<void>((resolve) => {
    const start = Date.now();
    const tick = () => {
      if (getVideoElement()) return resolve();
      if (Date.now() - start > 10000) return resolve();
      requestAnimationFrame(tick);
    };
    tick();
  });
}

syncTimer = setInterval(() => {
  if (dead) return;
  if (!isExtensionContextValid()) {
    markDead();
    return;
  }
  if (!learningVideo) return;
  void chrome.storage.local
    .set({
      currentLearning: {
        video: learningVideo,
        sessionId,
        watchAccum,
        policy,
        status: "ready",
        updatedAt: Date.now(),
      },
    })
    .catch(() => markDead());
}, 2000);
