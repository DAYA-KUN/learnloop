# LearnLoop  
## AI-Powered Interactive Video Learning Platform  
### Project Technical & Product Report

**Document type:** Project overview for academic / professional review  
**Version:** 1.0  
**Date:** November 2026  
**Project location:** `C:\Users\dayan\Downloads\learnloop`  
**Product type:** EdTech SaaS — Chrome extension + web dashboard + backend API  

---

## 1. Executive Summary

LearnLoop transforms **passive video watching** into **active, measurable learning**.

Students watch educational videos on platforms such as **YouTube**, **Udemy**, and **Coursera**. A browser extension pauses the video at admin-configured intervals, asks AI-generated (or teacher-authored) questions, and records answers. Teachers and institution admins monitor engagement, quiz performance, and knowledge gaps through a web dashboard.

The system is built as a real software product with:

- Authentication and role-based access control  
- Institution-level data isolation  
- Persistent database storage  
- Live transcript processing  
- Interactive quiz checkpoints  
- Teacher and admin analytics  

**Primary delivery surface for learners:** Chrome browser extension  
**Primary delivery surface for teachers/admins:** Web dashboard  

---

## 2. Problem Statement

Educational video content is widely used, but most learners:

1. Watch passively without retrieval practice  
2. Skip difficult concepts without feedback  
3. Leave no reliable signal for teachers about understanding  

Institutions need a way to:

- Keep students accountable during video learning  
- Measure topic-level understanding  
- Identify students who need support  
- Do this on platforms they already use (YouTube / Udemy / Coursera)  

LearnLoop addresses this gap without forcing content migration into a closed video player.

---

## 3. Product Vision & Outcome

### Vision
Build a modern EdTech layer that sits on top of existing video platforms and converts viewing time into verified learning activity.

### Expected outcome
| Stakeholder | Outcome |
|-------------|---------|
| **Student** | Interactive checkpoints, notes, summaries, personal progress |
| **Teacher** | Class analytics, topic weakness heatmaps, student attention signals |
| **Institution Admin** | User management, subscription/settings, organization overview |
| **Institution** | Higher engagement, measurable learning evidence, scalable deployment |

### Success criteria (MVP)
- Extension activates on supported video pages  
- Live captions (when available) are analyzed for that specific video  
- Questions appear after admin-set timers  
- Students must answer (or skip with retry) to continue  
- Answers sync to backend and appear in teacher analytics  

---

## 4. Technology Stack

### 4.1 Browser Extension (Student product)
| Layer | Technology | Purpose |
|-------|------------|---------|
| Platform | Chrome Manifest V3 | Modern extension standard |
| Language | TypeScript | Type-safe client logic |
| UI | React + Tailwind CSS | Popup / side panel interfaces |
| Injection | Content scripts | Overlay quizzes & learning panel on video pages |
| Background | Service worker | Secure API proxy (localhost access from video pages) |
| Build | Vite | Fast bundling; content script built as single IIFE |

**Supported sites (current):** YouTube, Udemy, Coursera  

### 4.2 Web Dashboard (Teacher / Admin)
| Layer | Technology | Purpose |
|-------|------------|---------|
| Framework | Next.js 15 (App Router) | Web application |
| Language | TypeScript | Shared typing discipline |
| Styling | Tailwind CSS | Consistent SaaS UI |
| Charts | Recharts | Activity & performance visuals |
| Auth storage | Browser localStorage + JWT | Session handling |

### 4.3 Backend API
| Layer | Technology | Purpose |
|-------|------------|---------|
| Framework | FastAPI (Python) | REST API |
| ORM | SQLAlchemy 2.x | Relational models |
| Auth | JWT (python-jose) + passlib/bcrypt | Secure login |
| Validation | Pydantic v2 | Request/response schemas |
| Server | Uvicorn | ASGI runtime |
| Database (dev) | SQLite | Zero-setup local MVP |
| Database (prod-ready) | PostgreSQL via `DATABASE_URL` | Scalable deployment path |

### 4.4 AI / Learning Intelligence Layer
| Mode | Behavior |
|------|----------|
| **Default (no API key)** | Transcript-grounded local generator — uses **live captions** from the actual video to create topics, notes, summaries, and quizzes |
| **Optional live LLM** | OpenAI (`gpt-4o-mini` or configurable) when `OPENAI_API_KEY` + `AI_PROVIDER=openai` are set |
| **Design principle** | Provider interface is interchangeable — not locked to one vendor |

### 4.5 Infrastructure (MVP → production path)
| Concern | MVP | Production target |
|---------|-----|-------------------|
| Database | SQLite | PostgreSQL |
| Cache / jobs | In-process | Redis + background workers |
| File exports | CSV / text reports | Object storage + PDF |
| Hosting | Local / single VM | Containerized API + web + CDN |
| Tenancy | Institution ID scoping | Same model, hardened isolation |

---

## 5. System Architecture

```
┌──────────────────────────────┐
│  Student Browser             │
│  YouTube / Udemy / Coursera  │
│  ┌────────────────────────┐  │
│  │ LearnLoop Extension    │  │
│  │ - Detect video         │  │
│  │ - Fetch captions       │  │
│  │ - Quiz overlay         │  │
│  │ - Notes / transcript   │  │
│  └───────────┬────────────┘  │
└──────────────┼───────────────┘
               │ HTTPS / local API via background worker
               ▼
┌──────────────────────────────┐
│  LearnLoop API (FastAPI)     │
│  - Auth / RBAC               │
│  - Video processing pipeline │
│  - AI provider layer         │
│  - Analytics aggregation     │
│  - Teacher question APIs     │
└──────────────┬───────────────┘
               │
               ▼
┌──────────────────────────────┐
│  Database                    │
│  Institutions, Users,        │
│  Videos, Transcripts,        │
│  Topics, Quizzes, Responses, │
│  Sessions, Classes           │
└──────────────────────────────┘

┌──────────────────────────────┐
│  Teacher / Admin Web App     │
│  Next.js Dashboard           │
│  - Timers & policies         │
│  - Student analytics         │
│  - Custom quiz authoring     │
└──────────────────────────────┘
```

### Architectural principles
1. **Extension-first learning** — students never leave the video platform  
2. **Admin-controlled policy** — quiz interval / retry interval set centrally  
3. **Tenant isolation** — every query scoped by `institution_id`  
4. **AI abstraction** — swap providers without rewriting product flows  
5. **Compliant caption use** — uses authorized caption tracks / player text tracks; does not bypass DRM  

---

## 6. User Roles & Access Control

| Role | Interface | Capabilities |
|------|-----------|--------------|
| **Student** | Chrome extension (+ light student web profile) | Watch, answer quizzes, view notes/summary/transcript, track personal stats |
| **Teacher** | Web dashboard | Manage classes/students, view analytics, assign videos, author custom questions |
| **Institution Admin** | Web dashboard | Manage users, teachers, subscription/settings, learning policy timers, org overview |

Authentication uses **JWT bearer tokens**. Authorization uses role checks on every protected API route.

---

## 7. How the Product Works (End-to-End)

### 7.1 Institution setup
1. Institution registers (or uses demo tenant)  
2. Admin creates teacher accounts  
3. Teacher creates classes and invites students  
4. Admin sets learning policy:
   - Quiz every N minutes (e.g., 3 / 5 / 10)  
   - Retry interval after Skip  
   - Allow/deny Skip  

### 7.2 Student learning session
1. Student installs LearnLoop extension and signs in  
2. Opens any supported educational video and presses Play  
3. Extension detects platform + video identity  
4. Extension fetches **live captions** when available  
5. API processes that video:
   - Stores timestamped transcript  
   - Segments topics  
   - Generates summary + structured notes  
   - Generates checkpoint quizzes (and merges teacher questions if any)  
6. While watching, at each admin timer boundary:
   - Video pauses  
   - Question overlay appears  
7. Student actions:
   - **Submit answer** → feedback → Continue  
   - **Skip** (small corner control) → video resumes → question returns after retry interval  
8. Events and answers are saved to the database  

### 7.3 Teacher insight loop
1. Dashboard shows engagement, accuracy, topic heatmaps  
2. Teacher opens individual student profiles  
3. Teacher identifies weak topics / skipped quizzes  
4. Teacher may add custom questions for specific videos  
5. Reports can be exported for academic review  

---

## 8. Core Feature Modules

### A. Extension modules
1. **Video detection** — YouTube / Udemy / Coursera  
2. **Transcript acquisition** — authorized captions + player text tracks  
3. **Learning panel** — Summary, Notes, Transcript, Topics  
4. **Interactive quiz engine** — pause, evaluate, skip/retry, seek-safe triggers  
5. **Student popup** — login, live status, admin timer display, progress snapshot  

### B. Teacher dashboard modules
1. Overview analytics & charts  
2. Student management (invite, CSV import, status filters)  
3. Individual student analytics  
4. Topic-wise class performance  
5. Class management  
6. Video content + teacher question authoring  
7. Reports / insights  

### C. Admin modules
1. Institution overview  
2. User activation controls  
3. Learning policy (quiz timers)  
4. Subscription settings  

---

## 9. Data Model (Key Entities)

- Institutions  
- Users (admin / teacher / student)  
- Classes & memberships  
- Videos  
- Transcripts & transcript segments  
- Topics  
- Summaries & notes  
- Quizzes, questions, answer options  
- Student responses  
- Learning sessions & playback events  
- Assignments  

Relationships preserve links between video → topic → question → student response for accurate analytics.

---

## 10. Security & Privacy

Implemented / designed controls:

- Password hashing (bcrypt)  
- JWT authentication  
- Role-based authorization  
- Institution-scoped queries (tenant isolation)  
- Input validation via Pydantic  
- Extension API calls proxied through background worker (avoids browser blocks / reduces page-context leakage)  
- No DRM bypass; caption sources are authorized player/track mechanisms  
- Principle of least data: learning events only, not unnecessary personal surveillance  

**Important labeling note:** Metrics are based on recorded learning activity (playback, answers, skips). The product does **not** claim to measure eye gaze or physical attentiveness from video alone.

---

## 11. Project Structure

```
learnloop/
├── apps/
│   ├── api/                 # FastAPI backend
│   ├── web/                 # Next.js dashboard
│   └── extension/           # Chrome MV3 extension
├── docs/
│   ├── ARCHITECTURE.md
│   └── LearnLoop_Project_Report.md
└── README.md
```

---

## 12. How to Run (for reviewers)

### API
```powershell
cd apps/api
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --port 8000
```

### Web dashboard
```powershell
cd apps/web
npx next dev -p 3000
```

### Extension
```powershell
cd apps/extension
npm run build
```
Load unpacked folder: `apps/extension/dist` in `chrome://extensions`.

### Demo accounts
| Role | Email | Password |
|------|-------|----------|
| Admin | admin@learnloop.edu | password123 |
| Teacher | teacher@learnloop.edu | password123 |
| Student | student@learnloop.edu | password123 |

Optional live LLM: set `OPENAI_API_KEY` and `AI_PROVIDER=openai` in `apps/api/.env`.

---

## 13. Current Status vs Roadmap

### Completed in current build (Phase 1 oriented)
- Working extension + API + dashboard  
- Multi-platform video activation  
- Live caption ingestion for analysis  
- Quiz overlay with answer/skip/retry  
- Admin timer policy  
- Teacher analytics & custom questions  
- Tenant RBAC foundation  

### Phase 2
- Deeper analytics & PDF institutional reports  
- Stronger engagement models  
- Broader question types  

### Phase 3
- Full SaaS billing  
- Horizontal scaling  
- Safari / additional browser support  
- Richer LMS integrations (optional)  

---

## 14. Educational Impact (Expected)

For classrooms and coaching centres, LearnLoop aims to produce:

1. **Higher retrieval practice** during video study  
2. **Visible knowledge gaps** by topic  
3. **Early intervention** for inactive / low-accuracy students  
4. **Evidence-based teaching decisions** grounded in recorded quiz data  

The outcome is not “more video watching” — it is **verified learning moments** attached to existing video content.

---

## 15. Conclusion

LearnLoop is an extension-first EdTech platform that overlays interactive assessment on top of popular learning video sites. The technical stack (Chrome MV3 + React/TypeScript, Next.js, FastAPI, SQLAlchemy, interchangeable AI providers) is chosen for speed of development, clear separation of concerns, and a practical path from local MVP to production SaaS.

The product outcome for institutions is a measurable learning layer: students cannot only consume video — they must engage with questions, while teachers receive actionable analytics.

---

## Appendix A — Glossary

| Term | Meaning |
|------|---------|
| Checkpoint | Moment when video pauses for a quiz |
| Caption / transcript | Spoken content text with timestamps |
| Tenant | One institution’s isolated data space |
| RBAC | Role-based access control |
| MV3 | Chrome Manifest Version 3 |

## Appendix B — Contact / Artifact Paths

- Source code root: `learnloop/`  
- Architecture notes: `docs/ARCHITECTURE.md`  
- This report: `docs/LearnLoop_Project_Report.md`  
- PDF export (if generated): `docs/LearnLoop_Project_Report.pdf`  

---

*End of report*
