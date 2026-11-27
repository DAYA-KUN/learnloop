"use client";

import { FormEvent, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";
import { Badge, Button, Card, Input, PageHeader } from "@/components/ui";

export default function AdminUsersPage() {
  const { token } = useAuth();
  const [users, setUsers] = useState<any[]>([]);
  const [form, setForm] = useState({ full_name: "", email: "", password: "password123" });
  const [message, setMessage] = useState("");

  async function load() {
    if (!token) return;
    setUsers(await api.adminUsers(token));
  }

  useEffect(() => {
    load();
  }, [token]);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    await api.createTeacher(token, form);
    setMessage("Teacher created.");
    setForm({ full_name: "", email: "", password: "password123" });
    await load();
  }

  async function toggle(userId: number, is_active: boolean) {
    if (!token) return;
    await api.setActivation(token, userId, !is_active);
    await load();
  }

  return (
    <div>
      <PageHeader title="User management" subtitle="Create teachers and manage account activation." />
      {message ? <p className="mb-3 text-sm text-emerald-600">{message}</p> : null}
      <div className="grid gap-6 xl:grid-cols-[1.4fr_0.6fr]">
        <Card className="overflow-hidden">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-t border-slate-100">
                  <td className="px-4 py-3">
                    <p className="font-medium">{u.full_name}</p>
                    <p className="text-xs text-slate-500">{u.email}</p>
                  </td>
                  <td className="px-4 py-3 capitalize">{u.role}</td>
                  <td className="px-4 py-3">
                    <Badge tone={u.is_active ? "green" : "red"}>
                      {u.is_active ? "Active" : "Inactive"}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <Button variant="secondary" onClick={() => toggle(u.id, u.is_active)}>
                      {u.is_active ? "Deactivate" : "Activate"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card className="h-fit p-5">
          <h2 className="font-semibold">Create teacher</h2>
          <form onSubmit={onCreate} className="mt-4 space-y-3">
            <Input
              placeholder="Full name"
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              required
            />
            <Input
              placeholder="Email"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
            />
            <Input
              placeholder="Password"
              type="password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required
            />
            <Button type="submit" className="w-full">Create teacher</Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
