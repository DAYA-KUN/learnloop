"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";
import { Badge, Card, PageHeader } from "@/components/ui";

export default function TopicsPage() {
  const { token } = useAuth();
  const [topics, setTopics] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return;
    api
      .topicAnalytics(token)
      .then((rows) => {
        setTopics(rows);
        setSelected(rows[0] || null);
      })
      .catch((e) => setError(e.message));
  }, [token]);

  return (
    <div>
      <PageHeader
        title="Topic-wise analytics"
        subtitle="Identify concepts that are difficult for most students."
      />
      {error ? <p className="mb-3 text-sm text-rose-600">{error}</p> : null}

      <div className="grid gap-6 xl:grid-cols-[1.3fr_0.7fr]">
        <Card className="overflow-hidden">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-4 py-3">Topic</th>
                <th className="px-4 py-3">Attempted</th>
                <th className="px-4 py-3">Accuracy</th>
                <th className="px-4 py-3">Need revision</th>
                <th className="px-4 py-3">Level</th>
              </tr>
            </thead>
            <tbody>
              {topics.map((t) => (
                <tr
                  key={t.topic_id}
                  className="cursor-pointer border-t border-slate-100 hover:bg-indigo-50/40"
                  onClick={() => setSelected(t)}
                >
                  <td className="px-4 py-3 font-medium text-slate-800">{t.title}</td>
                  <td className="px-4 py-3">{t.attempted}</td>
                  <td className="px-4 py-3">{t.accuracy}%</td>
                  <td className="px-4 py-3">{t.students_needing_revision}</td>
                  <td className="px-4 py-3">
                    <Badge
                      tone={t.level === "strong" ? "green" : t.level === "moderate" ? "amber" : "red"}
                    >
                      {t.level}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card className="h-fit p-5">
          <h2 className="font-semibold">Topic detail</h2>
          {selected ? (
            <div className="mt-4 space-y-3 text-sm text-slate-700">
              <p className="text-lg font-medium text-slate-900">{selected.title}</p>
              <p>Students who attempted: {selected.attempted}</p>
              <p>Average accuracy: {selected.accuracy}%</p>
              <p>Correct responses: {selected.correct}</p>
              <p>Incorrect responses: {selected.incorrect}</p>
              <p>Students requiring revision: {selected.students_needing_revision}</p>
              <div
                className="mt-4 h-3 rounded-full"
                style={{
                  background:
                    selected.level === "strong"
                      ? "#10B981"
                      : selected.level === "moderate"
                        ? "#F59E0B"
                        : "#F43F5E",
                }}
              />
            </div>
          ) : (
            <p className="mt-3 text-sm text-slate-500">Select a topic to inspect.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
