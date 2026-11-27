"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";
import { Badge, Button, Card, PageHeader } from "@/components/ui";

export default function ReportsPage() {
  const { token } = useAuth();
  const [overview, setOverview] = useState<any>(null);
  const [students, setStudents] = useState<any[]>([]);

  useEffect(() => {
    if (!token) return;
    Promise.all([api.teacherOverview(token, "30d"), api.students(token)]).then(([o, s]) => {
      setOverview(o);
      setStudents(s);
    });
  }, [token]);

  function downloadLocalReport() {
    const lines = [
      "LearnLoop Class Report",
      `Generated: ${new Date().toISOString()}`,
      "",
      "Totals",
      JSON.stringify(overview?.totals || {}, null, 2),
      "",
      "Insights",
      ...(overview?.insights || []).map((i: any) => `- ${i.message}`),
      "",
      "Students",
      ...students.map(
        (s) =>
          `${s.full_name},${s.student_code},${s.status},${s.quiz_accuracy ?? "n/a"},${(
            s.total_learning_seconds / 3600
          ).toFixed(2)}h`
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "learnloop-report.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <PageHeader
        title="Reports & insights"
        subtitle="Export performance summaries grounded in recorded learning data."
        actions={<Button onClick={downloadLocalReport}>Download report</Button>}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="font-semibold">Engagement snapshot</h2>
          <div className="mt-4 space-y-2 text-sm text-slate-700">
            <p>Total students: {overview?.totals?.total_students}</p>
            <p>Active students: {overview?.totals?.active_students}</p>
            <p>Learning hours: {overview?.totals?.total_learning_hours}</p>
            <p>Average quiz score: {overview?.totals?.average_quiz_score}%</p>
          </div>
        </Card>
        <Card className="p-5">
          <h2 className="font-semibold">Actionable insights</h2>
          <div className="mt-4 space-y-3">
            {(overview?.insights || []).map((insight: any, i: number) => (
              <div key={i} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                <Badge tone="violet">{insight.type}</Badge>
                <p className="mt-2 text-sm">{insight.message}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
