"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { Button, Card, Input } from "@/components/ui";

export default function RegisterPage() {
  const { register } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState({
    institution_name: "",
    admin_full_name: "",
    admin_email: "",
    password: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await register(form);
      router.push("/admin");
    } catch (err: any) {
      setError(err.message || "Registration failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(circle_at_top,#ede9fe,transparent_40%),#f7f7fb] px-4 py-10">
      <Card className="w-full max-w-lg p-8">
        <h1 className="text-2xl font-semibold">Register your institution</h1>
        <p className="mt-2 text-sm text-slate-500">
          Creates an admin account with tenant-isolated workspace.
        </p>
        <form onSubmit={onSubmit} className="mt-8 space-y-4">
          {(
            [
              ["institution_name", "Institution name"],
              ["admin_full_name", "Admin full name"],
              ["admin_email", "Admin email"],
              ["password", "Password"],
            ] as const
          ).map(([key, label]) => (
            <div key={key}>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">{label}</label>
              <Input
                type={key === "password" ? "password" : key === "admin_email" ? "email" : "text"}
                required
                minLength={key === "password" ? 8 : undefined}
                value={form[key]}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              />
            </div>
          ))}
          {error ? <p className="text-sm text-rose-600">{error}</p> : null}
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Creating…" : "Create institution"}
          </Button>
        </form>
        <p className="mt-6 text-sm text-slate-500">
          Already registered?{" "}
          <Link href="/login" className="font-medium text-indigo-600">
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}
