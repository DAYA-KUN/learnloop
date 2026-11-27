"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";
import { Badge, Card, PageHeader, StatCard } from "@/components/ui";

export default function AdminOverviewPage() {
  const { token } = useAuth();
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    if (!token) return;
    api.adminOverview(token).then(setData);
  }, [token]);

  return (
    <div>
      <PageHeader
        title="Institution overview"
        subtitle={data?.institution?.name || "Loading…"}
      />
      <div className="mb-4 flex gap-2">
        <Badge tone="indigo">{data?.institution?.subscription_plan}</Badge>
        <Badge tone="green">{data?.institution?.subscription_status}</Badge>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Teachers" value={data?.counts?.teachers ?? "—"} />
        <StatCard label="Students" value={data?.counts?.students ?? "—"} accent="violet" />
        <StatCard label="Classes" value={data?.counts?.classes ?? "—"} accent="green" />
        <StatCard label="Videos" value={data?.counts?.videos ?? "—"} accent="amber" />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="font-semibold">Usage (30 days)</h2>
          <div className="mt-4 space-y-2 text-sm">
            <p>Learning hours: {data?.usage?.total_learning_hours}</p>
            <p>Videos watched: {data?.usage?.total_videos_watched}</p>
            <p>Avg quiz score: {data?.usage?.average_quiz_score}%</p>
            <p>Engagement: {data?.usage?.overall_engagement}</p>
          </div>
        </Card>
        <Card className="p-5">
          <h2 className="font-semibold">Institution insights</h2>
          <div className="mt-4 space-y-3">
            {(data?.insights || []).map((i: any, idx: number) => (
              <div key={idx} className="rounded-xl bg-slate-50 p-3 text-sm">
                {i.message}
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
