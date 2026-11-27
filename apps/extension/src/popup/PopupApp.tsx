import { FormEvent, useEffect, useState } from "react";
import {
  clearStoredAuth,
  defaultPolicy,
  extApi,
  getStoredAuth,
  LearningPolicy,
  savePolicy,
  setStoredAuth,
} from "../shared/api";

export function PopupApp() {
  const [email, setEmail] = useState("student@learnloop.edu");
  const [password, setPassword] = useState("password123");
  const [user, setUser] = useState<any>(null);
  const [policy, setPolicy] = useState<LearningPolicy>(defaultPolicy);
  const [profile, setProfile] = useState<any>(null);
  const [error, setError] = useState("");
  const [pageStatus, setPageStatus] = useState("Open a YouTube/Udemy video tab, then refresh that page.");
  const [videoTitle, setVideoTitle] = useState<string | null>(null);

  useEffect(() => {
    getStoredAuth().then(async (auth) => {
      setUser(auth.user);
      setPolicy(auth.policy);
      if (auth.token) {
        try {
          const p = await extApi.learningPolicy();
          setPolicy(p);
          await savePolicy(p);
          setProfile(await extApi.profile());
        } catch {
          /* ignore */
        }
      }
    });

    const loadStatus = () => {
      chrome.storage.local.get(["pageStatus", "currentLearning"]).then((data) => {
        if (data.pageStatus) setPageStatus(String(data.pageStatus));
        const title = data.currentLearning?.video?.title;
        setVideoTitle(title || null);
      });
    };
    loadStatus();
    const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
      if (changes.pageStatus) setPageStatus(String(changes.pageStatus.newValue || ""));
      if (changes.currentLearning) {
        setVideoTitle(changes.currentLearning.newValue?.video?.title || null);
        if (changes.currentLearning.newValue?.status) {
          setPageStatus(String(changes.currentLearning.newValue.status));
        }
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  async function onLogin(e: FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const res = await extApi.login(email, password);
      await setStoredAuth(res.access_token, res.user);
      setUser(res.user);
      const p = await extApi.learningPolicy();
      setPolicy(p);
      await savePolicy(p);
      setProfile(await extApi.profile());
      setPageStatus("Signed in. Refresh your YouTube/Udemy tab to activate.");
    } catch (err: any) {
      setError(err.message || "Login failed");
    }
  }

  async function onLogout() {
    await clearStoredAuth();
    setUser(null);
    setProfile(null);
    setPageStatus("Signed out");
  }

  return (
    <div className="p-4">
      <div className="mb-4 flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-xs font-bold text-white">
          LL
        </div>
        <div>
          <p className="text-sm font-semibold">LearnLoop Extension</p>
          <p className="text-[11px] text-slate-500">YouTube + Udemy quiz checkpoints</p>
        </div>
      </div>

      {!user ? (
        <form onSubmit={onLogin} className="space-y-3">
          <input
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
          />
          <input
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
          />
          {error ? <p className="text-xs text-rose-600">{error}</p> : null}
          <button className="w-full rounded-xl bg-indigo-600 py-2 text-sm font-medium text-white">
            Sign in
          </button>
        </form>
      ) : (
        <div className="space-y-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-3">
            <p className="text-sm font-medium">{user.full_name}</p>
            <p className="text-xs text-slate-500">{user.email}</p>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
              Live status
            </p>
            <p className="mt-1 text-sm font-medium text-slate-900">{pageStatus}</p>
            {videoTitle ? (
              <p className="mt-1 truncate text-xs text-slate-500">{videoTitle}</p>
            ) : (
              <p className="mt-1 text-xs text-slate-500">
                Tip: look for the purple <strong>LL</strong> button at the bottom-right of the video
                page and click it.
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-indigo-100 bg-indigo-50 p-3 text-xs text-indigo-900">
            <p className="font-semibold">Admin quiz timer</p>
            <p className="mt-1">
              Every {Math.round(policy.quiz_interval_seconds / 60)} min → question pauses video
            </p>
            <p>
              Skip → ask again after {Math.round(policy.retry_interval_seconds / 60)} min watch
            </p>
            <p className="mt-1 text-indigo-700">
              Timer is set by admin in the dashboard. Students cannot change it.
            </p>
          </div>

          {profile ? (
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-slate-500">Accuracy</p>
                <p className="mt-1 text-lg font-semibold">
                  {profile.totals.quiz_accuracy ?? "—"}%
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-slate-500">Streak</p>
                <p className="mt-1 text-lg font-semibold">
                  {profile.totals.learning_streak_days}d
                </p>
              </div>
            </div>
          ) : null}

          <ol className="list-decimal space-y-1 pl-4 text-xs text-slate-600">
            <li>Open a YouTube or Udemy video</li>
            <li>Refresh that tab after signing in</li>
            <li>Click the purple LL button → see status</li>
            <li>Play until the admin timer ends → question appears</li>
          </ol>

          <button
            className="w-full rounded-xl border border-slate-200 bg-white py-2 text-sm"
            onClick={() => chrome.runtime.sendMessage({ type: "OPEN_SIDEPANEL" })}
          >
            Open learning panel
          </button>
          <button className="w-full rounded-xl py-2 text-sm text-rose-600" onClick={onLogout}>
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
