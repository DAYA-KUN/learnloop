"use client";

import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";
import { Badge, Card, PageHeader, Select, StatCard } from "@/components/ui";

export default function TeacherOverviewPage() {
  const { token } = useAuth();
  const [range, setRange] = useState("7d");
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    api
      .teacherOverview(token, range)
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [token, range]);

  const totals = data?.totals || {};

  return (
    <div>
      <PageHeader
        title="Teacher overview"
        subtitle="Live learning engagement and quiz performance across your classes."
        actions={
          <Select value={range} onChange={(e) => setRange(e.target.value)} className="w-44">
            <option value="today">Today</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
          </Select>
        }
      />

      {error ? <p className="mb-4 text-sm text-rose-600">{error}</p> : null}
      {loading ? <p className="text-sm text-slate-500">Loading analytics…</p> : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total students" value={totals.total_students ?? "—"} />
        <StatCard label="Active students" value={totals.active_students ?? "—"} accent="green" />
        <StatCard
          label="Avg quiz score"
          value={totals.average_quiz_score != null ? `${totals.average_quiz_score}%` : "—"}
          accent="violet"
        />
        <StatCard
          label="Needs attention"
          value={totals.students_needing_attention ?? "—"}
          accent="amber"
          hint="Based on engagement & quiz signals"
        />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Videos watched"
          value={totals.total_videos_watched ?? "—"}
          accent="indigo"
        />
        <StatCard
          label="Learning hours"
          value={totals.total_learning_hours ?? "—"}
          accent="violet"
        />
        <StatCard
          label="Engagement score"
          value={totals.overall_engagement ?? "—"}
          accent="green"
        />
        <StatCard
          label="Inactive students"
          value={totals.inactive_students ?? "—"}
          accent="red"
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-4 text-sm font-semibold text-slate-900">Student activity over time</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.activity_over_time || []}>
                <defs>
                  <linearGradient id="hours" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#4F46E5" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area type="monotone" dataKey="hours" stroke="#4F46E5" fill="url(#hours)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="mb-4 text-sm font-semibold text-slate-900">Class-wise quiz performance</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.class_performance || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} domain={[0, 100]} />
                <Tooltip />
                <Bar dataKey="score" fill="#7C3AED" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <Card className="p-5">
          <h2 className="mb-4 text-sm font-semibold text-slate-900">Topic accuracy heatmap</h2>
          <div className="space-y-3">
            {(data?.topic_performance || []).slice(0, 8).map((t: any) => (
              <div key={t.topic_id} className="flex items-center gap-3">
                <div className="w-40 truncate text-sm text-slate-700">{t.title}</div>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${t.accuracy}%`,
                      background:
                        t.level === "strong"
                          ? "#10B981"
                          : t.level === "moderate"
                            ? "#F59E0B"
                            : "#F43F5E",
                    }}
                  />
                </div>
                <span className="w-12 text-right text-sm font-medium text-slate-700">
                  {t.accuracy}%
                </span>
              </div>
            ))}
            {!data?.topic_performance?.length ? (
              <p className="text-sm text-slate-500">No topic responses in this range yet.</p>
            ) : null}
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="mb-4 text-sm font-semibold text-slate-900">AI insights</h2>
          <p className="mb-4 text-xs text-slate-500">
            Every insight is derived from recorded quiz and session data.
          </p>
          <div className="space-y-3">
            {(data?.insights || []).map((insight: any, idx: number) => (
              <div key={idx} className="rounded-2xl border border-slate-100 bg-slate-50 p-3">
                <Badge tone="indigo">{insight.type}</Badge>
                <p className="mt-2 text-sm text-slate-700">{insight.message}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
