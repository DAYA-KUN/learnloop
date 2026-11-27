"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  Select,
  statusTone,
} from "@/components/ui";

export default function StudentsPage() {
  const { token } = useAuth();
  const [students, setStudents] = useState<any[]>([]);
  const [classes, setClasses] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [classId, setClassId] = useState("");
  const [invite, setInvite] = useState({ email: "", full_name: "", class_id: "" });
  const [csvText, setCsvText] = useState("full_name,email\nAlex Rivera,alex.rivera@learnloop.edu");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function load() {
    if (!token) return;
    const params: Record<string, string> = {};
    if (q) params.q = q;
    if (status) params.status_filter = status;
    if (classId) params.class_id = classId;
    const [s, c] = await Promise.all([api.students(token, params), api.classes(token)]);
    setStudents(s);
    setClasses(c);
  }

  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, [token]);

  async function onInvite(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setError("");
    try {
      await api.inviteStudent(token, {
        ...invite,
        class_id: invite.class_id ? Number(invite.class_id) : null,
      });
      setMessage("Student invited.");
      setInvite({ email: "", full_name: "", class_id: "" });
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function onBulk() {
    if (!token || !invite.class_id) {
      setError("Select a class for bulk import.");
      return;
    }
    const lines = csvText.trim().split(/\r?\n/);
    const headers = lines[0].split(",").map((h) => h.trim());
    const rows = lines.slice(1).map((line) => {
      const cols = line.split(",").map((c) => c.trim());
      const row: Record<string, string> = {};
      headers.forEach((h, i) => (row[h] = cols[i]));
      return row;
    });
    const res = await api.bulkImport(token, { class_id: Number(invite.class_id), rows });
    setMessage(`Imported ${res.created} students (${res.skipped} skipped).`);
    await load();
  }

  return (
    <div>
      <PageHeader
        title="Student management"
        subtitle="Invite, import, filter, and open detailed learning profiles."
        actions={
          <Button
            variant="secondary"
            onClick={() => {
              window.open(
                `${process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000/api"}/students/export/csv`,
                "_blank"
              );
            }}
          >
            Export CSV
          </Button>
        }
      />

      <div className="mb-6 grid gap-3 md:grid-cols-4">
        <Input placeholder="Search name, email, ID" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option>Highly Active</option>
          <option>Active</option>
          <option>Needs Attention</option>
          <option>Inactive</option>
        </Select>
        <Select value={classId} onChange={(e) => setClassId(e.target.value)}>
          <option value="">All classes</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <Button onClick={() => load().catch((e) => setError(e.message))}>Apply filters</Button>
      </div>

      {error ? <p className="mb-3 text-sm text-rose-600">{error}</p> : null}
      {message ? <p className="mb-3 text-sm text-emerald-600">{message}</p> : null}

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Student</th>
                  <th className="px-4 py-3 font-medium">Class</th>
                  <th className="px-4 py-3 font-medium">Learning</th>
                  <th className="px-4 py-3 font-medium">Accuracy</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.id} className="border-t border-slate-100 hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <Link href={`/teacher/students/${s.id}`} className="font-medium text-indigo-700">
                        {s.full_name}
                      </Link>
                      <p className="text-xs text-slate-500">
                        {s.student_code} · {s.email}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{s.class_names?.join(", ") || "—"}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {(s.total_learning_seconds / 3600).toFixed(1)}h · {s.videos_completed} done
                    </td>
                    <td className="px-4 py-3">{s.quiz_accuracy != null ? `${s.quiz_accuracy}%` : "—"}</td>
                    <td className="px-4 py-3">
                      <Badge tone={statusTone(s.status)}>{s.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!students.length ? (
              <div className="p-6">
                <EmptyState title="No students found" description="Invite students or adjust filters." />
              </div>
            ) : null}
          </div>
        </Card>

        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="font-semibold text-slate-900">Invite student</h2>
            <form onSubmit={onInvite} className="mt-4 space-y-3">
              <Input
                placeholder="Full name"
                value={invite.full_name}
                onChange={(e) => setInvite({ ...invite, full_name: e.target.value })}
                required
              />
              <Input
                placeholder="Email"
                type="email"
                value={invite.email}
                onChange={(e) => setInvite({ ...invite, email: e.target.value })}
                required
              />
              <Select
                value={invite.class_id}
                onChange={(e) => setInvite({ ...invite, class_id: e.target.value })}
              >
                <option value="">Optional class</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
              <Button type="submit" className="w-full">Send invite</Button>
            </form>
          </Card>

          <Card className="p-5">
            <h2 className="font-semibold text-slate-900">Bulk CSV import</h2>
            <p className="mt-1 text-xs text-slate-500">Requires a selected class above.</p>
            <textarea
              className="mt-3 h-32 w-full rounded-xl border border-slate-200 p-3 text-sm"
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
            />
            <Button className="mt-3 w-full" variant="secondary" onClick={onBulk}>
              Import CSV rows
            </Button>
          </Card>
        </div>
      </div>
    </div>
  );
}
