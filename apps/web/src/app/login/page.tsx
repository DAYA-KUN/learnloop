"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth, roleHome } from "@/lib/auth";
import { Button, Card, Input } from "@/components/ui";

const demos = [
  { role: "Admin", email: "admin@learnloop.edu" },
  { role: "Teacher", email: "teacher@learnloop.edu" },
  { role: "Student", email: "student@learnloop.edu" },
];

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("teacher@learnloop.edu");
  const [password, setPassword] = useState("password123");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const user = await login(email, password);
      router.push(roleHome(user.role));
    } catch (err: any) {
      setError(err.message || "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(circle_at_top,#e0e7ff,transparent_45%),#f7f7fb] px-4 py-10">
      <div className="grid w-full max-w-4xl gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <Card className="p-8">
          <h1 className="text-2xl font-semibold text-slate-900">Sign in to LearnLoop</h1>
          <p className="mt-2 text-sm text-slate-500">Use your institution account.</p>
          <form onSubmit={onSubmit} className="mt-8 space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Email</label>
              <Input value={email} onChange={(e) => setEmail(e.target.value)} type="email" required />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Password</label>
              <Input
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                type="password"
                required
              />
            </div>
            {error ? <p className="text-sm text-rose-600">{error}</p> : null}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Signing in…" : "Sign in"}
            </Button>
          </form>
          <p className="mt-6 text-sm text-slate-500">
            New institution?{" "}
            <Link href="/register" className="font-medium text-indigo-600">
              Create an account
            </Link>
          </p>
        </Card>
        <Card className="p-8">
          <h2 className="text-lg font-semibold">Demo accounts</h2>
          <p className="mt-1 text-sm text-slate-500">Password for all: password123</p>
          <div className="mt-6 space-y-3">
            {demos.map((d) => (
              <button
                key={d.email}
                type="button"
                onClick={() => setEmail(d.email)}
                className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-left hover:border-indigo-300 hover:bg-indigo-50/50"
              >
                <p className="text-sm font-medium text-slate-900">{d.role}</p>
                <p className="text-xs text-slate-500">{d.email}</p>
              </button>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
