"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";

export default function StudentHistoryPage() {
  const { token } = useAuth();
  const [profile, setProfile] = useState<any>(null);

  useEffect(() => {
    if (!token) return;
    api.learningProfile(token).then(setProfile);
  }, [token]);

  const activity = profile?.recent_activity || [];

  return (
    <div>
      <PageHeader title="Learning history" subtitle="Recent interactive video sessions." />
      <Card className="p-5">
        {activity.length ? (
          <div className="space-y-3">
            {activity.map((s: any) => (
              <div
                key={s.session_id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 px-3 py-3 text-sm"
              >
                <span>Video #{s.video_id}</span>
                <span>{new Date(s.started_at).toLocaleString()}</span>
                <span>{Math.round(s.watch_seconds / 60)} min</span>
                <span>{s.accuracy != null ? `${s.accuracy}% quiz` : "No quiz yet"}</span>
                <Badge tone={s.completed ? "green" : "amber"}>
                  {s.completed ? "Completed" : "Partial"}
                </Badge>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No sessions yet"
            description="Start watching with the LearnLoop extension to build history."
          />
        )}
      </Card>
    </div>
  );
}
