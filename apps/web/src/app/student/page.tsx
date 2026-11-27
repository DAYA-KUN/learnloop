"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";
import { Badge, Card, PageHeader, StatCard } from "@/components/ui";

export default function StudentHomePage() {
  const { token, user } = useAuth();
  const [profile, setProfile] = useState<any>(null);

  useEffect(() => {
    if (!token) return;
    api.learningProfile(token).then(setProfile);
  }, [token]);

  const t = profile?.totals || {};

  return (
    <div>
      <PageHeader
        title={`Welcome, ${user?.full_name?.split(" ")[0] || "learner"}`}
        subtitle="Your personal learning profile from the Chrome extension and web sessions."
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Videos watched" value={t.videos_watched ?? "—"} />
        <StatCard
          label="Learning time"
          value={t.total_learning_seconds != null ? `${(t.total_learning_seconds / 3600).toFixed(1)}h` : "—"}
          accent="violet"
        />
        <StatCard
          label="Quiz accuracy"
          value={t.quiz_accuracy != null ? `${t.quiz_accuracy}%` : "—"}
          accent="green"
        />
        <StatCard label="Learning streak" value={`${t.learning_streak_days ?? 0} days`} accent="amber" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="font-semibold">Profile snapshot</h2>
          <div className="mt-4 space-y-2 text-sm">
            <p>Completed videos: {t.videos_completed}</p>
            <p>Questions attempted: {t.questions_attempted}</p>
            <p>Skipped questions: {t.skipped_questions}</p>
            <p>
              Status: <Badge tone="indigo">{t.status}</Badge>
            </p>
          </div>
        </Card>
        <Card className="p-5">
          <h2 className="font-semibold">Use the Chrome extension</h2>
          <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-slate-600">
            <li>Build and load `apps/extension/dist` in chrome://extensions</li>
            <li>Sign in with your student account</li>
            <li>Open a YouTube educational video</li>
            <li>Watch interactive quizzes, notes, and transcript sync</li>
          </ol>
        </Card>
      </div>
    </div>
  );
}
