# LearnLoop

Extension-first EdTech SaaS: students learn on **YouTube / Udemy / Coursera** with live captions → AI notes & quizzes. Teachers and admins manage timers, custom questions, and analytics on the web dashboard.

| App | Folder | Role |
|-----|--------|------|
| **API** | `apps/api` | Auth, video processing, quizzes, analytics (FastAPI + SQLite) |
| **Web** | `apps/web` | Admin / teacher / student dashboard (Next.js) |
| **Extension** | `apps/extension` | Chrome learner experience on video pages |

---

## Prerequisites

- **Python 3.11+**
- **Node.js 18+** and npm
- **Google Chrome** (for the extension)

---

## First-time setup

From the repo root:

### 1. API

```powershell
cd apps/api
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
```

Edit `apps/api/.env` if needed:

```env
AI_PROVIDER=auto
OPENAI_API_KEY=          # optional — leave empty for local caption-based AI
SECRET_KEY=learnloop-dev-secret-change-in-production
DATABASE_URL=sqlite:///./learnloop.db
DEMO_MODE=true
```

### 2. Web dashboard

```powershell
cd apps/web
npm install
```

### 3. Chrome extension

```powershell
cd apps/extension
npm install
npm run build
```

---

## How to run (every time)

Start **API** and **Web** in two terminals. Rebuild/reload the extension when you change extension code.

### Terminal A — API (port 8000)

```powershell
cd apps/api
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --port 8000
```

- API docs: http://127.0.0.1:8000/docs  
- Health: http://127.0.0.1:8000/api/health (if exposed)

Keep this running whenever you use the extension or dashboard.

### Terminal B — Web dashboard (port 3000)

```powershell
cd apps/web
npx next dev -p 3000
```

Open http://localhost:3000

### Extension — build & load in Chrome

```powershell
cd apps/extension
npm run build
```

**Load / reload the unpacked extension:**

1. Open Chrome → go to `chrome://extensions`
2. Turn on **Developer mode** (top right)
3. Click **Load unpacked**
4. Select the folder: `apps/extension/dist`
5. Pin the LearnLoop icon from the extensions puzzle menu

After any extension code change: run `npm run build` again, then click the **reload** icon on the LearnLoop card in `chrome://extensions`, and **refresh** any open video tabs.

**Watch mode (optional):** `npm run dev` rebuilds on save; still reload the extension + tab after big changes.

---

## How to use the extension (student)

1. Ensure the API is running on port **8000**
2. Click the LearnLoop extension icon → sign in as a **student**
3. Confirm API base URL is `http://127.0.0.1:8000/api` (default for local)
4. Open a **YouTube**, **Udemy**, or **Coursera** video
5. Turn **captions / CC ON** (required for good notes & quizzes)
6. Play the video — the on-page LearnLoop panel appears
7. At each admin quiz interval (e.g. 5 / 10 / 15 min), the video **pauses** and a quiz overlay appears
8. **Answer correctly** to continue, or tap **Skip** (video resumes; the quiz returns after the retry interval)

**Tips**

- If the panel looks stale or you see “Extension context invalidated”, reload the tab (and reload the extension if you just rebuilt).
- Live status should show captions found and quizzes ready for **this** video URL.
- Panel is **resizable** by dragging its edges.
- Language: **Auto** detects from the video; pick **English** only when you want translated captions/notes.

---

## Demo accounts

Seeded when `DEMO_MODE=true` (default).

| Role | Email | Password | Where to use |
|------|-------|----------|--------------|
| Admin | `admin@learnloop.edu` | `password123` | Web → Settings, users, classes |
| Teacher | `teacher@learnloop.edu` | `password123` | Web → Videos, students, analytics |
| Student | `student@learnloop.edu` | `password123` | Extension (and optional student web pages) |

---

## Apps workflow (what each part does)

### `apps/api` — backend

**Job:** Auth (JWT), institutions, learning policy, video ingest, AI notes/quizzes, teacher questions, student attempts, analytics.

**Typical flow**

1. Extension or web logs in → `/api/auth/...`
2. Student opens a video → extension scrapes **live captions** + metadata
3. `POST /api/videos/process` builds topics, notes, and AI quizzes from **that** transcript
4. Teacher-scheduled questions for the same URL are merged in
5. Extension fetches policy + quizzes; student answers → learning/analytics endpoints

**Optional OpenAI:** set `OPENAI_API_KEY` in `.env`, keep `AI_PROVIDER=auto`, restart uvicorn. Without a key, caption-grounded local generation is used.

### `apps/web` — admin / teacher dashboard

**Job:** Configure the product; teachers attach questions to URLs; view student performance.

| Area | Who | What you do |
|------|-----|-------------|
| **Admin → Settings** | Admin | Quiz interval, retry interval, difficulty |
| **Admin → Users / Classes** | Admin | Manage institution users and classes |
| **Teacher → Videos** | Teacher | Paste exact video URL → add questions (options, correct answer, trigger time in seconds, difficulty) |
| **Teacher → Students** | Teacher | Open a student → quiz attempts, skips, analytics |
| **Teacher → Reports / Topics** | Teacher | High-level reports and topic views |

**Teacher question flow**

1. Login as teacher → **Videos**
2. Paste the **same** YouTube/Udemy/Coursera URL students will open
3. Add question(s) with trigger time (seconds from start)
4. Save — when students open that URL, those questions fire at those times; AI quizzes still fire on the admin interval

### `apps/extension` — learner product

**Job:** Run on the video page: captions, notes panel, pause-for-quiz, skip + retry countdown, multi-checkpoint quizzes.

| Piece | Purpose |
|-------|---------|
| Popup | Sign in / sign out, API URL, quick status |
| Content script | Panel on the page, caption scrape, quiz overlay, timers |
| Background | Privileged fetches (API + YouTube player/caption helpers) |

**Learner loop**

```
Open video + CC on → scrape captions → process video on API
        ↓
Admin interval / teacher timestamps → pause → quiz
        ↓
Correct answer → resume
   or Skip → resume → after retry seconds → quiz returns
```

---

## Data flow (end-to-end)

```
Student opens video + CC on
        ↓
Extension scrapes live captions + title / channel / duration
        ↓
POST /videos/process (force reprocess when captions exist)
        ↓
API: topics + notes + AI quizzes from THIS transcript (+ difficulty)
        ↓
Merge teacher quizzes for same platform_video_id
        ↓
Extension checkpoints: teacher @ exact times + AI @ admin interval
```

More detail: [`docs/REAL_WORLD_SETUP.md`](docs/REAL_WORLD_SETUP.md)

---

## Quick checklist if something looks wrong

- [ ] API is running on **8000**; web on **3000**
- [ ] Captions are **ON** for the video
- [ ] Extension rebuilt (`npm run build`) and **reloaded** in `chrome://extensions`
- [ ] Video **tab refreshed** after reload
- [ ] Signed in as **student** in the extension; teacher questions use the **exact same URL**
- [ ] Student account is in the **same institution** as the teacher
- [ ] After changing `.env`, **restart** the API

---

## Repo layout

```
learnloop/
├── apps/
│   ├── api/          # FastAPI backend
│   ├── web/          # Next.js dashboard
│   └── extension/    # Chrome MV3 extension (build → dist/)
├── docs/
│   └── REAL_WORLD_SETUP.md
└── README.md
```

## License / notes

Local demo uses SQLite (`learnloop.db` under `apps/api`). Do not commit `.env` or real API keys.
