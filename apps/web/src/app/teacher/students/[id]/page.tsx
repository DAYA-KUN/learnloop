"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";
import { Badge, Card, PageHeader, StatCard, statusTone } from "@/components/ui";

export default function StudentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { token } = useAuth();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token || !id) return;
    api
      .studentDetail(token, Number(id))
      .then(setData)
      .catch((e) => setError(e.message));
  }, [token, id]);

  if (error) return <p className="text-sm text-rose-600">{error}</p>;
  if (!data) return <p className="text-sm text-slate-500">Loading student profile…</p>;

  const p = data.profile;
  const quiz = data.quiz_performance;
  const activity = data.learning_activity;

  return (
    <div>
      <PageHeader
        title={p.full_name}
        subtitle={`${p.student_code} · ${p.email}`}
        actions={<Badge tone={statusTone(p.status)}>{p.status}</Badge>}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Learning hours" value={(activity.total_time_seconds / 3600).toFixed(1)} />
        <StatCard label="Videos watched" value={activity.videos_watched} accent="violet" />
        <StatCard
          label="Quiz accuracy"
          value={quiz.average_score != null ? `${quiz.average_score}%` : "—"}
          accent="green"
        />
        <StatCard
          label="1st-attempt wrongs"
          value={quiz.first_attempt_wrong_count ?? 0}
          accent="amber"
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card className="p-5">
          <h2 className="font-semibold">Quiz performance</h2>
          <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-slate-50 p-3">Attempted: {quiz.attempted}</div>
            <div className="rounded-xl bg-emerald-50 p-3 text-emerald-700">Correct: {quiz.correct}</div>
            <div className="rounded-xl bg-rose-50 p-3 text-rose-700">Incorrect: {quiz.incorrect}</div>
            <div className="rounded-xl bg-amber-50 p-3 text-amber-700">Skipped: {quiz.skipped}</div>
            <div className="rounded-xl bg-slate-50 p-3">Unique questions: {quiz.unique_questions ?? "—"}</div>
            <div className="rounded-xl bg-slate-50 p-3">Sessions: {activity.total_sessions ?? "—"}</div>
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="font-semibold">Learning engagement insights</h2>
          <p className="mt-1 text-xs text-slate-500">
            Observed activity signals — not physical attentiveness.
          </p>
          <ul className="mt-4 space-y-2">
            {(data.attention_insights || []).length ? (
              data.attention_insights.map((item: string, i: number) => (
                <li key={i} className="rounded-xl border border-amber-100 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  {item}
                </li>
              ))
            ) : (
              <li className="text-sm text-slate-500">No attention flags for this student.</li>
            )}
          </ul>
        </Card>
      </div>

      <Card className="mt-6 p-5">
        <h2 className="font-semibold">Video watch stats</h2>
        <p className="mt-1 text-sm text-slate-500">How many times this student opened / watched each video.</p>
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="text-slate-500">
              <tr>
                <th className="py-2">Video</th>
                <th className="py-2">Watch sessions</th>
                <th className="py-2">Minutes</th>
                <th className="py-2">Accuracy</th>
              </tr>
            </thead>
            <tbody>
              {(data.video_watch_stats || []).map((v: any) => (
                <tr key={v.video_id} className="border-t border-slate-100">
                  <td className="py-2.5">{v.title}</td>
                  <td className="py-2.5">{v.watch_count}</td>
                  <td className="py-2.5">{Math.round((v.total_watch_seconds || 0) / 60)}</td>
                  <td className="py-2.5">{v.accuracy != null ? `${v.accuracy}%` : "—"}</td>
                </tr>
              ))}
              {!(data.video_watch_stats || []).length ? (
                <tr>
                  <td colSpan={4} className="py-3 text-slate-500">
                    No watch sessions yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="mt-6 p-5">
        <h2 className="font-semibold">First-attempt wrongs</h2>
        <p className="mt-1 text-sm text-slate-500">
          Questions this student missed on the first try (with total attempts until correct).
        </p>
        <div className="mt-4 space-y-2">
          {(data.first_attempt_wrongs || []).map((q: any) => (
            <div key={q.question_id} className="rounded-xl border border-slate-100 px-3 py-2 text-sm">
              <p className="font-medium">{q.prompt}</p>
              <p className="mt-1 text-slate-500">
                Attempts: {q.attempts} · Eventually correct: {q.eventually_correct ? "yes" : "no"}
              </p>
            </div>
          ))}
          {!(data.first_attempt_wrongs || []).length ? (
            <p className="text-sm text-slate-500">No first-attempt misses recorded.</p>
          ) : null}
        </div>
      </Card>

      <Card className="mt-6 p-5">
        <h2 className="font-semibold">Topic performance</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="text-slate-500">
              <tr>
                <th className="py-2">Topic</th>
                <th className="py-2">Attempted</th>
                <th className="py-2">Accuracy</th>
                <th className="py-2">Level</th>
              </tr>
            </thead>
            <tbody>
              {(data.topic_performance || []).map((t: any) => (
                <tr key={t.topic} className="border-t border-slate-100">
                  <td className="py-2.5">{t.topic}</td>
                  <td className="py-2.5">{t.attempted}</td>
                  <td className="py-2.5">{t.accuracy}%</td>
                  <td className="py-2.5">
                    <Badge
                      tone={
                        t.level === "strong" ? "green" : t.level === "average" ? "amber" : "red"
                      }
                    >
                      {t.level}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="mt-6 p-5">
        <h2 className="font-semibold">Recent sessions</h2>
        <div className="mt-4 space-y-2">
          {(data.recent_sessions || []).map((s: any) => (
            <div
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 px-3 py-2 text-sm"
            >
              <span>Video #{s.video_id}</span>
              <span>{new Date(s.started_at).toLocaleString()}</span>
              <span>{Math.round(s.watch_seconds / 60)} min</span>
              <span>
                Q {s.questions_correct}/{s.questions_attempted}
              </span>
              <Badge tone={s.completed ? "green" : "amber"}>
                {s.completed ? "Completed" : "In progress"}
              </Badge>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
