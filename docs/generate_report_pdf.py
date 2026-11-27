"""Generate a shareable PDF project report from the Markdown content (simplified layout)."""

from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    ListFlowable,
    ListItem,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

OUT = Path(__file__).with_name("LearnLoop_Project_Report.pdf")


def styles():
    base = getSampleStyleSheet()
    return {
        "cover_title": ParagraphStyle(
            "cover_title",
            parent=base["Title"],
            fontSize=26,
            leading=32,
            alignment=TA_CENTER,
            spaceAfter=12,
            textColor=colors.HexColor("#312E81"),
        ),
        "cover_sub": ParagraphStyle(
            "cover_sub",
            parent=base["Normal"],
            fontSize=12,
            leading=16,
            alignment=TA_CENTER,
            textColor=colors.HexColor("#475569"),
            spaceAfter=8,
        ),
        "h1": ParagraphStyle(
            "h1",
            parent=base["Heading1"],
            fontSize=16,
            leading=20,
            textColor=colors.HexColor("#312E81"),
            spaceBefore=16,
            spaceAfter=8,
        ),
        "h2": ParagraphStyle(
            "h2",
            parent=base["Heading2"],
            fontSize=13,
            leading=16,
            textColor=colors.HexColor("#4338CA"),
            spaceBefore=12,
            spaceAfter=6,
        ),
        "body": ParagraphStyle(
            "body",
            parent=base["Normal"],
            fontSize=10,
            leading=14,
            alignment=TA_JUSTIFY,
            spaceAfter=6,
        ),
        "bullet": ParagraphStyle(
            "bullet",
            parent=base["Normal"],
            fontSize=10,
            leading=13,
            leftIndent=8,
        ),
        "meta": ParagraphStyle(
            "meta",
            parent=base["Normal"],
            fontSize=9,
            leading=12,
            alignment=TA_CENTER,
            textColor=colors.HexColor("#64748B"),
        ),
        "table_cell": ParagraphStyle(
            "table_cell",
            parent=base["Normal"],
            fontSize=8.5,
            leading=11,
        ),
    }


def p(text: str, style):
    return Paragraph(text.replace("\n", "<br/>"), style)


def table(data, col_widths):
    s = styles()["table_cell"]
    wrapped = [[Paragraph(str(c), s) for c in row] for row in data]
    t = Table(wrapped, colWidths=col_widths, hAlign="LEFT")
    t.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#EEF2FF")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#312E81")),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
            ]
        )
    )
    return t


def build():
    s = styles()
    doc = SimpleDocTemplate(
        str(OUT),
        pagesize=A4,
        leftMargin=0.75 * inch,
        rightMargin=0.75 * inch,
        topMargin=0.7 * inch,
        bottomMargin=0.7 * inch,
        title="LearnLoop Project Report",
        author="LearnLoop Project",
    )
    story = []

    # Cover
    story.append(Spacer(1, 1.2 * inch))
    story.append(p("LearnLoop", s["cover_title"]))
    story.append(p("AI-Powered Interactive Video Learning Platform", s["cover_sub"]))
    story.append(p("Project Technical &amp; Product Report", s["cover_sub"]))
    story.append(Spacer(1, 0.4 * inch))
    story.append(p("Document type: Academic / professional project overview", s["meta"]))
    story.append(p("Version 1.0 &nbsp;|&nbsp; November 2026", s["meta"]))
    story.append(p("Product: Chrome Extension + Web Dashboard + FastAPI Backend", s["meta"]))
    story.append(PageBreak())

    # 1
    story.append(p("1. Executive Summary", s["h1"]))
    story.append(
        p(
            "LearnLoop transforms passive video watching into active, measurable learning. "
            "Students watch educational videos on YouTube, Udemy, and Coursera. A browser extension "
            "pauses playback at admin-configured intervals, presents AI-generated or teacher-authored "
            "questions, and records responses. Teachers and institution admins monitor engagement, "
            "quiz performance, and knowledge gaps through a web dashboard.",
            s["body"],
        )
    )
    story.append(
        p(
            "<b>Primary learner surface:</b> Chrome extension &nbsp;&nbsp; "
            "<b>Primary staff surface:</b> Web dashboard",
            s["body"],
        )
    )

    # 2
    story.append(p("2. Problem Statement", s["h1"]))
    story.append(
        p(
            "Educational video is widely used, but learners often watch passively, skip difficult "
            "concepts without feedback, and leave teachers with little reliable signal about understanding. "
            "Institutions need accountability and measurement on platforms they already use, without "
            "forcing all content into a closed proprietary player.",
            s["body"],
        )
    )

    # 3
    story.append(p("3. Product Vision &amp; Expected Outcome", s["h1"]))
    story.append(
        p(
            "Vision: build an EdTech layer on top of existing video platforms that converts viewing "
            "time into verified learning activity.",
            s["body"],
        )
    )
    story.append(
        table(
            [
                ["Stakeholder", "Outcome"],
                ["Student", "Interactive checkpoints, notes, summaries, personal progress"],
                ["Teacher", "Class analytics, topic weakness insights, intervention signals"],
                ["Institution Admin", "Users, permissions, timers, organization overview"],
                ["Institution", "Higher engagement and measurable learning evidence"],
            ],
            [1.5 * inch, 4.7 * inch],
        )
    )

    # 4 Tech stack
    story.append(p("4. Technology Stack", s["h1"]))
    story.append(p("4.1 Browser Extension (Student)", s["h2"]))
    story.append(
        table(
            [
                ["Layer", "Technology", "Purpose"],
                ["Platform", "Chrome Manifest V3", "Modern extension standard"],
                ["Language", "TypeScript", "Type-safe client logic"],
                ["UI", "React + Tailwind CSS", "Popup and side panel"],
                ["Injection", "Content scripts", "Quiz overlay on video pages"],
                ["Background", "Service worker", "Secure API proxy"],
                ["Build", "Vite", "Bundling (IIFE content script)"],
            ],
            [1.3 * inch, 2.0 * inch, 2.9 * inch],
        )
    )
    story.append(Spacer(1, 8))
    story.append(p("4.2 Web Dashboard (Teacher / Admin)", s["h2"]))
    story.append(
        table(
            [
                ["Layer", "Technology", "Purpose"],
                ["Framework", "Next.js 15 (App Router)", "Web application"],
                ["Language", "TypeScript", "Consistent typing"],
                ["Styling", "Tailwind CSS", "Modern SaaS UI"],
                ["Charts", "Recharts", "Analytics visuals"],
            ],
            [1.3 * inch, 2.2 * inch, 2.7 * inch],
        )
    )
    story.append(Spacer(1, 8))
    story.append(p("4.3 Backend API", s["h2"]))
    story.append(
        table(
            [
                ["Layer", "Technology", "Purpose"],
                ["Framework", "FastAPI (Python)", "REST API"],
                ["ORM", "SQLAlchemy 2.x", "Data models"],
                ["Auth", "JWT + bcrypt", "Secure login / RBAC"],
                ["Validation", "Pydantic v2", "Request schemas"],
                ["DB (MVP)", "SQLite", "Local development"],
                ["DB (Prod path)", "PostgreSQL", "Scalable deployment"],
            ],
            [1.3 * inch, 2.0 * inch, 2.9 * inch],
        )
    )
    story.append(Spacer(1, 8))
    story.append(p("4.4 AI Layer", s["h2"]))
    story.append(
        p(
            "Default mode uses a transcript-grounded local generator that builds topics, notes, "
            "summaries, and quizzes from <b>live captions of the actual video</b>. Optional OpenAI "
            "integration is available when an API key is configured. The provider interface is "
            "interchangeable so the product is not locked to one LLM vendor.",
            s["body"],
        )
    )

    # 5 Architecture
    story.append(p("5. System Architecture", s["h1"]))
    story.append(
        p(
            "Students interact through the extension on video sites. The extension detects the video, "
            "fetches authorized captions, and communicates with the FastAPI backend through a background "
            "service worker. The backend stores transcripts, generated learning assets, quiz responses, "
            "and sessions. Teachers and admins use the Next.js dashboard for policy, analytics, and "
            "custom question authoring.",
            s["body"],
        )
    )
    for item in [
        "Extension-first learning (students stay on the video platform)",
        "Admin-controlled quiz timers and retry policy",
        "Institution tenant isolation on every query",
        "Interchangeable AI provider layer",
        "Compliant caption usage (no DRM bypass)",
    ]:
        story.append(p(f"• {item}", s["bullet"]))

    # 6 Roles
    story.append(p("6. Roles &amp; Access Control", s["h1"]))
    story.append(
        table(
            [
                ["Role", "Interface", "Capabilities"],
                ["Student", "Chrome extension", "Watch, quiz, notes, personal stats"],
                ["Teacher", "Web dashboard", "Classes, analytics, custom questions"],
                ["Admin", "Web dashboard", "Users, timers, org settings"],
            ],
            [1.2 * inch, 1.6 * inch, 3.4 * inch],
        )
    )

    # 7 Flow
    story.append(p("7. How the Product Works", s["h1"]))
    story.append(p("7.1 Setup", s["h2"]))
    story.append(
        p(
            "Institution registers; admin creates teachers; teacher creates classes and invites students; "
            "admin configures quiz interval and skip-retry policy.",
            s["body"],
        )
    )
    story.append(p("7.2 Learning session", s["h2"]))
    story.append(
        p(
            "Student signs into the extension, opens any supported video, and plays it. The extension "
            "detects the video, gathers live captions when available, and sends them to the API. The API "
            "generates transcript segments, topics, notes, summaries, and quizzes. At each timer boundary "
            "the video pauses and a question appears. The student must answer to continue, or tap Skip "
            "(question returns after more watch time). All events are stored for analytics.",
            s["body"],
        )
    )
    story.append(p("7.3 Teacher loop", s["h2"]))
    story.append(
        p(
            "Teachers review engagement and topic accuracy, inspect individual students, add custom "
            "checkpoint questions, and export reports for academic follow-up.",
            s["body"],
        )
    )

    # 8 Features
    story.append(p("8. Major Feature Modules", s["h1"]))
    story.append(
        p(
            "<b>Extension:</b> video detection, transcript acquisition, learning panel "
            "(Summary / Notes / Transcript / Topics), quiz engine, student popup status.<br/>"
            "<b>Teacher dashboard:</b> overview charts, student management, topic heatmaps, "
            "classes, video tools, teacher-authored questions, reports.<br/>"
            "<b>Admin:</b> institution overview, user activation, learning policy timers, subscription settings.",
            s["body"],
        )
    )

    # 9 Data
    story.append(p("9. Important Data Entities", s["h1"]))
    story.append(
        p(
            "Institutions, Users, Classes, Memberships, Videos, Transcripts, Transcript Segments, "
            "Topics, Summaries, Notes, Quizzes, Questions, Options, Student Responses, Learning Sessions, "
            "Playback Events, Assignments. Relationships preserve video → topic → question → response "
            "traceability for analytics.",
            s["body"],
        )
    )

    # 10 Security
    story.append(p("10. Security &amp; Privacy", s["h1"]))
    story.append(
        p(
            "Passwords are hashed with bcrypt; API access uses JWT; routes enforce role checks; "
            "queries are institution-scoped; inputs are validated; extension network calls are proxied "
            "through the background worker. Metrics describe recorded learning activity and do not claim "
            "to measure physical eye attention from playback alone.",
            s["body"],
        )
    )

    # 11 Run
    story.append(p("11. How Reviewers Can Run the Project", s["h1"]))
    story.append(
        p(
            "<b>API:</b> <font face='Courier'>cd apps/api</font> then "
            "<font face='Courier'>uvicorn app.main:app --reload --port 8000</font><br/>"
            "<b>Web:</b> <font face='Courier'>cd apps/web</font> then "
            "<font face='Courier'>npx next dev -p 3000</font><br/>"
            "<b>Extension:</b> <font face='Courier'>cd apps/extension &amp;&amp; npm run build</font>, "
            "then Load Unpacked → <font face='Courier'>apps/extension/dist</font>",
            s["body"],
        )
    )
    story.append(
        table(
            [
                ["Role", "Email", "Password"],
                ["Admin", "admin@learnloop.edu", "password123"],
                ["Teacher", "teacher@learnloop.edu", "password123"],
                ["Student", "student@learnloop.edu", "password123"],
            ],
            [1.4 * inch, 2.8 * inch, 2.0 * inch],
        )
    )

    # 12 Outcome
    story.append(p("12. Project Outcome", s["h1"]))
    story.append(
        p(
            "The delivered MVP demonstrates a commercially structured EdTech approach: students receive "
            "interactive checkpoints on real video platforms; teachers receive actionable analytics; "
            "institutions receive role-based control and policy configuration. The outcome is not merely "
            "a UI prototype — it includes authentication, persistence, live transcript processing, "
            "quiz interaction logic, and dashboard workflows suitable for classroom evaluation and further "
            "product hardening.",
            s["body"],
        )
    )

    # 13 Roadmap
    story.append(p("13. Roadmap", s["h1"]))
    story.append(
        p(
            "<b>Phase 1 (current):</b> extension + API + dashboard MVP, multi-platform detection, "
            "live captions, timers, analytics basics.<br/>"
            "<b>Phase 2:</b> deeper analytics, PDF institutional reporting, richer question types.<br/>"
            "<b>Phase 3:</b> SaaS billing, scaling, Safari support, optional LMS integrations.",
            s["body"],
        )
    )

    story.append(Spacer(1, 18))
    story.append(
        p(
            "— End of Report —<br/>Source report also available as Markdown: docs/LearnLoop_Project_Report.md",
            s["meta"],
        )
    )

    doc.build(story)
    print(f"Wrote {OUT}")


if __name__ == "__main__":
    build()
