"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";
import { Button, Card, Input, PageHeader, Select } from "@/components/ui";

export default function AdminSettingsPage() {
  const { token } = useAuth();
  const [plan, setPlan] = useState("pro");
  const [status, setStatus] = useState("active");
  const [policy, setPolicy] = useState({
    interactive_enabled: true,
    quiz_interval_seconds: 300,
    retry_interval_seconds: 180,
    auto_pause: true,
    difficulty: "medium",
    allow_skip: true,
  });
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) return;
    Promise.all([api.adminOverview(token), api.getLearningPolicy(token)]).then(([d, p]) => {
      setPlan(d.institution?.subscription_plan || "pro");
      setStatus(d.institution?.subscription_status || "active");
      setPolicy({ ...policy, ...p });
    });
  }, [token]);

  async function save() {
    if (!token) return;
    await api.updateSubscription(token, plan, status);
    await api.updateLearningPolicy(token, policy);
    setMessage("Saved. Extension students will use this quiz timer.");
  }

  return (
    <div>
      <PageHeader
        title="Organization settings"
        subtitle="Admin sets the quiz timer that the Chrome extension enforces on YouTube/Udemy."
      />
      {message ? <p className="mb-3 text-sm text-emerald-600">{message}</p> : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="font-semibold">Extension quiz timer (core)</h2>
          <p className="mt-1 text-sm text-slate-500">
            Students watch video → after this interval a question appears → they must answer, or
            tap small Skip (video resumes, question returns after retry interval).
          </p>
          <div className="mt-4 space-y-3">
            <label className="flex items-center justify-between text-sm">
              Interactive quizzes enabled
              <input
                type="checkbox"
                checked={policy.interactive_enabled}
                onChange={(e) => setPolicy({ ...policy, interactive_enabled: e.target.checked })}
              />
            </label>
            <label className="flex items-center justify-between text-sm">
              Auto-pause video for questions
              <input
                type="checkbox"
                checked={policy.auto_pause}
                onChange={(e) => setPolicy({ ...policy, auto_pause: e.target.checked })}
              />
            </label>
            <label className="flex items-center justify-between text-sm">
              Allow Skip button
              <input
                type="checkbox"
                checked={policy.allow_skip}
                onChange={(e) => setPolicy({ ...policy, allow_skip: e.target.checked })}
              />
            </label>
            <div>
              <label className="mb-1 block text-sm">Quiz every (seconds)</label>
              <Select
                value={String(policy.quiz_interval_seconds)}
                onChange={(e) =>
                  setPolicy({ ...policy, quiz_interval_seconds: Number(e.target.value) })
                }
              >
                <option value="60">Every 1 minute</option>
                <option value="120">Every 2 minutes</option>
                <option value="180">Every 3 minutes</option>
                <option value="300">Every 5 minutes</option>
                <option value="600">Every 10 minutes</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-sm">After Skip, ask again after (seconds)</label>
              <Select
                value={String(policy.retry_interval_seconds)}
                onChange={(e) =>
                  setPolicy({ ...policy, retry_interval_seconds: Number(e.target.value) })
                }
              >
                <option value="60">60 seconds</option>
                <option value="120">120 seconds</option>
                <option value="180">180 seconds</option>
                <option value="300">300 seconds</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-sm">Difficulty</label>
              <Select
                value={policy.difficulty}
                onChange={(e) => setPolicy({ ...policy, difficulty: e.target.value })}
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </Select>
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="font-semibold">Subscription</h2>
          <div className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-sm">Plan</label>
              <Select value={plan} onChange={(e) => setPlan(e.target.value)}>
                <option value="trial">Trial</option>
                <option value="starter">Starter</option>
                <option value="pro">Pro</option>
                <option value="enterprise">Enterprise</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-sm">Status</label>
              <Select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="active">Active</option>
                <option value="past_due">Past due</option>
                <option value="canceled">Canceled</option>
              </Select>
            </div>
          </div>
          <Button className="mt-6" onClick={save}>
            Save all settings
          </Button>
        </Card>
      </div>
    </div>
  );
}
