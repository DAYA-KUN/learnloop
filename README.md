# LearnLoop — Extension-first interactive video learning

**Core product = browser extension** (Chrome now; Safari later).  
Works on **any** YouTube / Udemy / Coursera video page — fetches live captions when available, then generates notes + quizzes from that video’s transcript.  
Website is for **admin/teacher** timers, analytics, and optional teacher-written questions.

### Live AI (real video data — not hardcoded)
- Extension scrapes **live captions** from the video you open → API builds topics / notes / quizzes for **that** video
- Teacher can schedule custom questions by pasting the video URL (dashboard → Videos)
- Default AI: transcript-grounded local generation from those captions (no API key)
- Optional OpenAI: copy `apps/api/.env.example` → `apps/api/.env`, set `OPENAI_API_KEY=...`, restart API
- Full checklist: [`docs/REAL_WORLD_SETUP.md`](docs/REAL_WORLD_SETUP.md)

## Core learner flow

1. Student installs extension and signs in  
2. Opens YouTube or Udemy and plays a video  
3. Admin-set timer ends → video pauses → question appears  
4. Student must **answer** to continue  
5. Or tap small **Skip** (corner) → video resumes  
6. After retry interval of watching → same / related question returns  

## Run

### API (needed by extension + admin)
```powershell
cd C:\Users\dayan\Downloads\learnloop\apps\api
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --port 8000
```

### Admin website (timer settings only)
```powershell
cd C:\Users\dayan\Downloads\learnloop\apps\web
npx next dev -p 3000
```
Open http://localhost:3000 → login as `admin@learnloop.edu` / `password123` → **Settings** → set quiz timer.

### Chrome extension
```powershell
cd C:\Users\dayan\Downloads\learnloop\apps\extension
npm run build
```
1. `chrome://extensions` → Developer mode → Load unpacked  
2. Select `apps\extension\dist`  
3. Sign in as `student@learnloop.edu` / `password123`  
4. Open a YouTube (or Udemy lecture) video and play  

## Demo accounts
| Role | Email | Password |
|------|-------|----------|
| Admin | admin@learnloop.edu | password123 |
| Teacher | teacher@learnloop.edu | password123 |
| Student | student@learnloop.edu | password123 |

## Project path
`C:\Users\dayan\Downloads\learnloop`
