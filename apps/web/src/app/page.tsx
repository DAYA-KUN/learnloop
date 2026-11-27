"use client";

import Link from "next/link";
import { useAuth, roleHome } from "@/lib/auth";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";

export default function HomePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user) router.replace(roleHome(user.role));
  }, [user, loading, router]);

  return (
    <div className="relative min-h-screen overflow-hidden bg-[radial-gradient(circle_at_top_left,#e0e7ff,transparent_40%),radial-gradient(circle_at_bottom_right,#ede9fe,transparent_35%),#f7f7fb]">
      <div className="mx-auto flex max-w-6xl flex-col gap-16 px-6 py-16 lg:py-24">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 font-bold text-white">
              LL
            </div>
            <span className="text-lg font-semibold">LearnLoop</span>
          </div>
          <div className="flex gap-3">
            <Link href="/login">
              <Button variant="secondary">Sign in</Button>
            </Link>
            <Link href="/register">
              <Button>Start free trial</Button>
            </Link>
          </div>
        </header>

        <section className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <p className="mb-3 text-sm font-medium uppercase tracking-wider text-indigo-600">
              EdTech SaaS
            </p>
            <h1 className="text-4xl font-semibold tracking-tight text-slate-900 sm:text-5xl">
              Turn passive video watching into measurable learning.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-slate-600">
              Students learn with an interactive Chrome extension. Teachers and institutions
              monitor engagement, quiz performance, and topic-level knowledge gaps from one
              dashboard.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/register">
                <Button className="px-5 py-3">Register your institution</Button>
              </Link>
              <Link href="/login">
                <Button variant="secondary" className="px-5 py-3">
                  Use demo accounts
                </Button>
              </Link>
            </div>
          </div>
          <div className="rounded-3xl border border-slate-200 bg-white/80 p-6 shadow-card backdrop-blur">
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                ["Interactive quizzes", "Pause video at smart checkpoints"],
                ["AI notes & summaries", "Topic-wise study materials"],
                ["Teacher analytics", "Spot students needing attention"],
                ["Institution control", "Roles, classes, and isolation"],
              ].map(([title, body]) => (
                <div key={title} className="rounded-2xl bg-slate-50 p-4">
                  <p className="font-medium text-slate-900">{title}</p>
                  <p className="mt-1 text-sm text-slate-500">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
