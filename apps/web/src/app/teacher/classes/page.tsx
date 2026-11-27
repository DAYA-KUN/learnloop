"use client";

import { FormEvent, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";
import { Button, Card, EmptyState, Input, PageHeader, Textarea } from "@/components/ui";

export default function ClassesPage() {
  const { token } = useAuth();
  const [classes, setClasses] = useState<any[]>([]);
  const [overview, setOverview] = useState<any>(null);
  const [form, setForm] = useState({ name: "", description: "" });
  const [error, setError] = useState("");

  async function load() {
    if (!token) return;
    const [c, o] = await Promise.all([api.classes(token), api.teacherOverview(token, "30d")]);
    setClasses(c);
    setOverview(o);
  }

  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, [token]);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    try {
      await api.createClass(token, form);
      setForm({ name: "", description: "" });
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <div>
      <PageHeader
        title="Class management"
        subtitle="Create classes, track membership, and compare performance."
      />
      {error ? <p className="mb-3 text-sm text-rose-600">{error}</p> : null}

      <div className="grid gap-6 xl:grid-cols-[1.3fr_0.7fr]">
        <div className="grid gap-4 md:grid-cols-2">
          {classes.map((c) => {
            const score =
              overview?.class_performance?.find((x: any) => x.name === c.name)?.score ?? null;
            return (
              <Card key={c.id} className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-slate-900">{c.name}</h3>
                    <p className="mt-1 text-xs text-slate-500">{c.class_code}</p>
                  </div>
                  <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700">
                    {c.student_count} students
                  </span>
                </div>
                <p className="mt-3 text-sm text-slate-600">{c.description || "No description"}</p>
                <p className="mt-4 text-sm font-medium text-slate-800">
                  Avg quiz score: {score != null ? `${score}%` : "—"}
                </p>
              </Card>
            );
          })}
          {!classes.length ? (
            <EmptyState title="No classes yet" description="Create your first class to get started." />
          ) : null}
        </div>

        <Card className="h-fit p-5">
          <h2 className="font-semibold">Create class</h2>
          <form onSubmit={onCreate} className="mt-4 space-y-3">
            <Input
              placeholder="Class name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
            <Textarea
              placeholder="Description"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
            <Button type="submit" className="w-full">Create class</Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
