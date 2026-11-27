import { useEffect, useState } from "react";
import { extApi, getStoredAuth } from "../shared/api";

export function SidepanelApp() {
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [current, setCurrent] = useState<any>(null);
  const [tab, setTab] = useState<"profile" | "summary" | "notes" | "topics">("profile");

  useEffect(() => {
    getStoredAuth().then(async (auth) => {
      setUser(auth.user);
      if (auth.token) setProfile(await extApi.profile());
    });
    const load = () =>
      chrome.storage.local.get(["currentLearning"]).then((d) => setCurrent(d.currentLearning));
    load();
    const listener = (changes: any) => {
      if (changes.currentLearning) setCurrent(changes.currentLearning.newValue);
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  const video = current?.video;

  return (
    <div className="min-h-screen p-4">
      <div className="mb-4 flex items-center gap-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white">
          LL
        </div>
        <div>
          <p className="font-semibold">Learning panel</p>
          <p className="text-xs text-slate-500">{user?.full_name || "Not signed in"}</p>
        </div>
      </div>

      <div className="mb-4 grid grid-cols-4 gap-1 rounded-xl bg-white p-1 text-xs shadow-sm">
        {(["profile", "summary", "notes", "topics"] as const).map((t) => (
          <button
            key={t}
            className={`rounded-lg px-2 py-2 capitalize ${tab === t ? "bg-indigo-50 text-indigo-700 font-semibold" : "text-slate-500"}`}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "profile" ? (
        <div className="space-y-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-sm text-slate-500">Quiz accuracy</p>
            <p className="text-3xl font-semibold">{profile?.totals?.quiz_accuracy ?? "—"}%</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Videos</p>
              <p className="text-xl font-semibold">{profile?.totals?.videos_watched ?? 0}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Streak</p>
              <p className="text-xl font-semibold">{profile?.totals?.learning_streak_days ?? 0}d</p>
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm">
            <p className="font-medium">Current session</p>
            <p className="mt-1 text-slate-500">
              {video ? video.title : "Open a YouTube video with LearnLoop active."}
            </p>
            <p className="mt-2 text-xs text-slate-400">
              Watch time: {Math.round((current?.watchAccum || 0) / 60)} min
            </p>
          </div>
        </div>
      ) : null}

      {tab === "summary" ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm leading-6 text-slate-700">
          {video?.summary?.overview || "No summary yet."}
          <ul className="mt-3 list-disc space-y-1 pl-5">
            {(video?.summary?.key_takeaways || []).map((x: string) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {tab === "notes" ? (
        <div className="space-y-3">
          {(video?.notes || []).map((n: any) => (
            <article key={n.id} className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="font-medium">{n.title}</p>
              <pre className="mt-2 whitespace-pre-wrap font-sans text-sm text-slate-600">{n.content}</pre>
            </article>
          ))}
          {!video?.notes?.length ? <p className="text-sm text-slate-500">No notes yet.</p> : null}
        </div>
      ) : null}

      {tab === "topics" ? (
        <div className="space-y-2">
          {(video?.topics || []).map((t: any) => (
            <div key={t.id} className="rounded-2xl border border-slate-200 bg-white p-4 text-sm">
              <p className="font-medium">{t.title}</p>
              <p className="mt-1 text-xs text-slate-500">
                {Math.round(t.start_seconds / 60)}m – {Math.round(t.end_seconds / 60)}m
              </p>
              <p className="mt-2 text-slate-600">{t.summary}</p>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
