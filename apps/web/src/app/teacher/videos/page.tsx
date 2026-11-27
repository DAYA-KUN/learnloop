"use client";

import { FormEvent, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";
import { Badge, Button, Card, Input, PageHeader, Select, Textarea } from "@/components/ui";

export default function VideosPage() {
  const { token } = useAuth();
  const [videos, setVideos] = useState<any[]>([]);
  const [classes, setClasses] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [assign, setAssign] = useState({ class_id: "", video_id: "", title: "" });
  const [customQ, setCustomQ] = useState({
    video_url: "",
    video_title: "",
    prompt: "",
    trigger_seconds: "180",
    difficulty: "medium",
    correct: "A",
    a: "",
    b: "",
    c: "",
    d: "",
    explanation: "",
  });
  const [bulkUrl, setBulkUrl] = useState("");
  const [bulkTitle, setBulkTitle] = useState("");
  const [bulkDifficulty, setBulkDifficulty] = useState("medium");
  const [bulkJson, setBulkJson] = useState(`[
  {
    "prompt": "What is the main idea of the opening section?",
    "trigger_seconds": 120,
    "options": [
      { "label": "A", "text": "Option A", "is_correct": true },
      { "label": "B", "text": "Option B", "is_correct": false },
      { "label": "C", "text": "Option C", "is_correct": false },
      { "label": "D", "text": "Option D", "is_correct": false }
    ]
  }
]`);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function load() {
    if (!token) return;
    const [v, c, a] = await Promise.all([
      api.videos(token),
      api.classes(token),
      api.assignments(token),
    ]);
    setVideos(v);
    setClasses(c);
    setAssignments(a);
  }

  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, [token]);

  async function openVideo(id: number) {
    if (!token) return;
    const video = await api.video(token, id);
    setSelected(video);
  }

  async function onAssign(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    await api.createAssignment(token, {
      class_id: Number(assign.class_id),
      video_id: Number(assign.video_id),
      title: assign.title,
      instructions: "Complete with LearnLoop interactive quizzes enabled.",
    });
    setMessage("Assignment created.");
    await load();
  }

  return (
    <div>
      <PageHeader
        title="Videos & teacher questions"
        subtitle="Schedule your own questions by pasting a YouTube / Udemy / Coursera URL. AI notes & quizzes are generated live when a student opens that video with the extension."
      />
      {error ? <p className="mb-3 text-sm text-rose-600">{error}</p> : null}
      {message ? <p className="mb-3 text-sm text-emerald-600">{message}</p> : null}

      <Card className="p-5">
        <h2 className="font-semibold">Schedule teacher question by video URL</h2>
        <p className="mt-1 text-sm text-slate-500">
          Paste the exact course/video link students will open. When a student with your institution
          account enables the extension on that page, this question appears at the time you set —
          alongside auto-generated AI quizzes from the live captions.
        </p>
        <form
          className="mt-4 space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!token) return;
            if (!customQ.video_url.trim() && !selected?.id) {
              setError("Paste a video URL, or select a video from the library.");
              return;
            }
            setError("");
            try {
              const result = await api.addTeacherQuestion(token, {
                video_id: customQ.video_url.trim() ? undefined : selected?.id,
                video_url: customQ.video_url.trim() || undefined,
                video_title: customQ.video_title.trim() || undefined,
                trigger_seconds: Number(customQ.trigger_seconds) || 180,
                prompt: customQ.prompt,
                explanation: customQ.explanation,
                difficulty: customQ.difficulty,
                question_type: "multiple_choice",
                options: [
                  { label: "A", text: customQ.a, is_correct: customQ.correct === "A" },
                  { label: "B", text: customQ.b, is_correct: customQ.correct === "B" },
                  { label: "C", text: customQ.c, is_correct: customQ.correct === "C" },
                  { label: "D", text: customQ.d, is_correct: customQ.correct === "D" },
                ],
              });
              setMessage(
                `Teacher question saved for video #${result.video_id} (${result.platform_video_id}) @ ${customQ.trigger_seconds}s · ${customQ.difficulty}`
              );
              await load();
              if (result.video_id) {
                const refreshed = await api.video(token, result.video_id);
                setSelected(refreshed);
              }
            } catch (err: any) {
              setError(err.message);
            }
          }}
        >
          <Input
            placeholder="Video / lecture URL (YouTube, Udemy, Coursera)"
            value={customQ.video_url}
            onChange={(e) => setCustomQ({ ...customQ, video_url: e.target.value })}
          />
          <Input
            placeholder="Optional display title (if video not processed yet)"
            value={customQ.video_title}
            onChange={(e) => setCustomQ({ ...customQ, video_title: e.target.value })}
          />
          <Input
            placeholder="Question prompt"
            value={customQ.prompt}
            onChange={(e) => setCustomQ({ ...customQ, prompt: e.target.value })}
            required
          />
          <div className="grid gap-3 md:grid-cols-3">
            <Input
              placeholder="Trigger at seconds (e.g. 180)"
              value={customQ.trigger_seconds}
              onChange={(e) => setCustomQ({ ...customQ, trigger_seconds: e.target.value })}
            />
            <Select
              value={customQ.difficulty}
              onChange={(e) => setCustomQ({ ...customQ, difficulty: e.target.value })}
            >
              <option value="easy">Difficulty: easy</option>
              <option value="medium">Difficulty: medium</option>
              <option value="hard">Difficulty: hard</option>
            </Select>
            <Select
              value={customQ.correct}
              onChange={(e) => setCustomQ({ ...customQ, correct: e.target.value })}
            >
              <option value="A">Correct = A</option>
              <option value="B">Correct = B</option>
              <option value="C">Correct = C</option>
              <option value="D">Correct = D</option>
            </Select>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <Input placeholder="Option A" value={customQ.a} onChange={(e) => setCustomQ({ ...customQ, a: e.target.value })} required />
            <Input placeholder="Option B" value={customQ.b} onChange={(e) => setCustomQ({ ...customQ, b: e.target.value })} required />
            <Input placeholder="Option C" value={customQ.c} onChange={(e) => setCustomQ({ ...customQ, c: e.target.value })} required />
            <Input placeholder="Option D" value={customQ.d} onChange={(e) => setCustomQ({ ...customQ, d: e.target.value })} required />
          </div>
          <Textarea
            placeholder="Explanation (optional)"
            value={customQ.explanation}
            onChange={(e) => setCustomQ({ ...customQ, explanation: e.target.value })}
          />
          <Button type="submit">Save teacher question</Button>
        </form>
      </Card>

      <Card className="mt-6 p-5">
        <h2 className="font-semibold">Bulk question bank (10–20 questions)</h2>
        <p className="mt-1 text-sm text-slate-500">
          Paste a video URL and a JSON list of questions. Each student gets a shuffled order; questions
          still fire at the topic times you set (`trigger_seconds`). Keep AI interval quizzes for any
          other videos as usual.
        </p>
        <form
          className="mt-4 space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!token) return;
            if (!bulkUrl.trim() && !selected?.id) {
              setError("Paste a video URL for the bulk bank.");
              return;
            }
            try {
              const questions = JSON.parse(bulkJson);
              if (!Array.isArray(questions) || !questions.length) {
                setError("Bulk JSON must be a non-empty array.");
                return;
              }
              setError("");
              const result = await api.addTeacherQuestionsBulk(token, {
                video_url: bulkUrl.trim() || undefined,
                video_id: bulkUrl.trim() ? undefined : selected?.id,
                video_title: bulkTitle.trim() || undefined,
                difficulty: bulkDifficulty,
                questions,
              });
              setMessage(
                `Saved ${result.created_count} teacher questions for video #${result.video_id} (${result.platform_video_id}). Students will see a shuffled order.`
              );
              await load();
              if (result.video_id) {
                const refreshed = await api.video(token, result.video_id);
                setSelected(refreshed);
              }
            } catch (err: any) {
              setError(err.message || "Invalid bulk JSON / save failed");
            }
          }}
        >
          <Input
            placeholder="Video / lecture URL"
            value={bulkUrl}
            onChange={(e) => setBulkUrl(e.target.value)}
          />
          <Input
            placeholder="Optional title"
            value={bulkTitle}
            onChange={(e) => setBulkTitle(e.target.value)}
          />
          <Select value={bulkDifficulty} onChange={(e) => setBulkDifficulty(e.target.value)}>
            <option value="easy">Difficulty: easy</option>
            <option value="medium">Difficulty: medium</option>
            <option value="hard">Difficulty: hard</option>
          </Select>
          <Textarea
            className="min-h-[220px] font-mono text-xs"
            value={bulkJson}
            onChange={(e) => setBulkJson(e.target.value)}
          />
          <Button type="submit">Upload question bank</Button>
        </form>
      </Card>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card className="p-5">
          <h2 className="font-semibold">Institution video library</h2>
          <p className="mt-1 text-sm text-slate-500">
            Videos appear here after a student opens them with the extension, or after you schedule a question by URL.
          </p>
          <div className="mt-4 space-y-2">
            {videos.map((v) => (
              <button
                key={v.id}
                onClick={() => openVideo(v.id)}
                className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-left hover:bg-slate-50"
              >
                <div>
                  <p className="text-sm font-medium">{v.title}</p>
                  <p className="text-xs text-slate-500">
                    {v.platform} · {v.platform_video_id}
                  </p>
                </div>
                <Badge tone={v.processing_status === "ready" ? "green" : "amber"}>
                  {v.processing_status}
                </Badge>
              </button>
            ))}
            {!videos.length ? (
              <p className="text-sm text-slate-500">No videos yet.</p>
            ) : null}
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="font-semibold">Content preview</h2>
          {selected ? (
            <div className="mt-4 space-y-4 text-sm">
              <p className="text-lg font-medium">{selected.title}</p>
              <p className="text-xs text-slate-500">
                Transcript: {selected.transcript?.source || "n/a"} ·{" "}
                {(selected.transcript?.segments || []).length} segments
              </p>
              <div>
                <p className="font-medium text-slate-700">Topics</p>
                <ul className="mt-2 space-y-1 text-slate-600">
                  {(selected.topics || []).map((t: any) => (
                    <li key={t.id}>
                      {t.title} ({Math.round(t.start_seconds / 60)}–{Math.round(t.end_seconds / 60)}m)
                    </li>
                  ))}
                  {!(selected.topics || []).length ? (
                    <li className="text-slate-400">None yet — student must open the video with captions on.</li>
                  ) : null}
                </ul>
              </div>
              <div>
                <p className="font-medium text-slate-700">Quizzes</p>
                <ul className="mt-2 space-y-1 text-slate-600">
                  {(selected.quizzes || []).map((q: any) => (
                    <li key={q.id}>
                      <Badge tone={q.source === "teacher" ? "amber" : "green"}>
                        {q.source || "ai"}
                      </Badge>{" "}
                      {q.title} @ {Math.round(q.trigger_seconds)}s
                      {q.questions?.[0]?.difficulty ? ` · ${q.questions[0].difficulty}` : ""}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-sm text-slate-500">Select a video to preview topics and quizzes.</p>
          )}
        </Card>
      </div>

      <Card className="mt-6 p-5">
        <h2 className="font-semibold">Assign video to class</h2>
        <form onSubmit={onAssign} className="mt-4 grid gap-3 md:grid-cols-4">
          <Select
            value={assign.class_id}
            onChange={(e) => setAssign({ ...assign, class_id: e.target.value })}
            required
          >
            <option value="">Select class</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Select
            value={assign.video_id}
            onChange={(e) => setAssign({ ...assign, video_id: e.target.value })}
            required
          >
            <option value="">Select video</option>
            {videos.map((v) => (
              <option key={v.id} value={v.id}>
                {v.title}
              </option>
            ))}
          </Select>
          <Input
            placeholder="Assignment title"
            value={assign.title}
            onChange={(e) => setAssign({ ...assign, title: e.target.value })}
            required
          />
          <Button type="submit">Assign</Button>
        </form>
        <div className="mt-4 space-y-2">
          {assignments.map((a) => (
            <div key={a.id} className="rounded-xl bg-slate-50 px-3 py-2 text-sm">
              {a.title} · class #{a.class_id} · video #{a.video_id}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
