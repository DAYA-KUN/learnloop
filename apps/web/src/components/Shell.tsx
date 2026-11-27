"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { clsx } from "clsx";
import {
  BarChart3,
  BookOpen,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Settings,
  Users,
  Video,
  Building2,
  Layers3,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useEffect } from "react";

const teacherNav = [
  { href: "/teacher", label: "Overview", icon: LayoutDashboard },
  { href: "/teacher/students", label: "Students", icon: Users },
  { href: "/teacher/classes", label: "Classes", icon: GraduationCap },
  { href: "/teacher/topics", label: "Topics", icon: Layers3 },
  { href: "/teacher/videos", label: "Videos", icon: Video },
  { href: "/teacher/reports", label: "Reports", icon: BarChart3 },
];

const adminNav = [
  { href: "/admin", label: "Institution", icon: Building2 },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/classes", label: "Classes", icon: GraduationCap },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

const studentNav = [
  { href: "/student", label: "My Learning", icon: BookOpen },
  { href: "/student/history", label: "History", icon: BarChart3 },
];

export function Shell({
  children,
  area,
}: {
  children: React.ReactNode;
  area: "teacher" | "admin" | "student";
}) {
  const { user, logout, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const nav = area === "teacher" ? teacherNav : area === "admin" ? adminNav : studentNav;

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (area === "teacher" && user.role === "student") router.replace("/student");
    if (area === "admin" && user.role !== "admin") {
      router.replace(user.role === "teacher" ? "/teacher" : "/student");
    }
  }, [user, loading, area, router]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
        Loading LearnLoop…
      </div>
    );
  }

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[260px_1fr]">
      <aside className="border-b border-slate-200 bg-white lg:border-b-0 lg:border-r">
        <div className="flex h-full flex-col px-4 py-5">
          <Link href={`/${area}`} className="mb-8 flex items-center gap-2 px-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white">
              LL
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">LearnLoop</p>
              <p className="text-xs capitalize text-slate-500">{area} portal</p>
            </div>
          </Link>
          <nav className="flex flex-1 flex-col gap-1">
            {nav.map((item) => {
              const active = pathname === item.href;
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={clsx(
                    "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                    active
                      ? "bg-indigo-50 text-indigo-700"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  )}
                >
                  <Icon size={18} />
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-sm font-medium text-slate-900">{user.full_name}</p>
            <p className="text-xs text-slate-500">{user.email}</p>
            <button
              onClick={() => {
                logout();
                router.push("/login");
              }}
              className="mt-3 inline-flex items-center gap-2 text-xs font-medium text-slate-600 hover:text-rose-600"
            >
              <LogOut size={14} /> Sign out
            </button>
          </div>
        </div>
      </aside>
      <main className="px-4 py-6 sm:px-8 lg:px-10 lg:py-8">{children}</main>
    </div>
  );
}
