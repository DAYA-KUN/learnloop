"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";
import { Card, PageHeader } from "@/components/ui";

export default function AdminClassesPage() {
  const { token } = useAuth();
  const [classes, setClasses] = useState<any[]>([]);

  useEffect(() => {
    if (!token) return;
    api.classes(token).then(setClasses);
  }, [token]);

  return (
    <div>
      <PageHeader title="Institution classes" subtitle="All classes across your organization." />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {classes.map((c) => (
          <Card key={c.id} className="p-5">
            <h3 className="font-semibold">{c.name}</h3>
            <p className="mt-1 text-xs text-slate-500">{c.class_code}</p>
            <p className="mt-3 text-sm text-slate-600">{c.description || "No description"}</p>
            <p className="mt-4 text-sm font-medium">{c.student_count} students</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
