# StudySpace V2 audit — September 8, 2026

Baseline: fa29120, static HTML/CSS/JavaScript on Vercel. No Supabase module, database migration, or hosting.json exists. Keep the established logo and all existing course routes.

## Architecture and preservation decisions

- `app.js`: shared navigation, home dashboard, search, timer, team, tour, PWA loader. Public hero still hardcodes APHG. Refactor startup to support a shared student shell.
- `assets/studyspace-core.js`: schema 4 in `studyspace-app-v1`; assessments, plans, quiz attempts, question performance, flashcard mastery, study sets, notes, sessions, mistakes, review schedules, diagnostics, bookmarks, queue, recent study, confidence, preferences. Existing migration functions write before making backups. V2 must back up the raw value before any migration and fail safely on malformed data.
- `assets/course-library.js`: `studyspace-course-setup-v2`, legacy `studyspace-my-courses-v1`; selected courses separate from progress. Keep explicit selections and migrate both keys. Onboarding currently opens on public home; limit to deliberate app entry.
- `assets/chatbot.js`: `studyspace-ai-history-v2:` per subject; account namespaces must also isolate chat history. Never include account UI/email in AI page context.
- Older course-local keys and inline page handlers remain in legacy APHG/CSIT routes. Preserve them and isolate account storage; do not recycle historical IDs.
- `assets/course-runtime.js`: generic course/unit/lesson/cards/quiz/mistake views. Detailed Algebra, Biology and APHG routes remain separately authored and should stay available.
- `assets/data/course-frameworks.js`: eight detailed course frameworks; current Algebra/Biology class sequence already matches supplied V2 order. Preserve IDs.
- `assets/data/middleton-course-library.js`: 178 catalog entries. School eligibility was not freshly reverified; retain provenance dates without displaying them as verification badges.
- `assets/data/full-course-content.js`: many lessons and questions derive from shared templates. Counts are structural, not proof of educational completeness. Record template health separately; do not market all 178 courses as fully taught.
- `assets/data/algebra2-chapter1.js`, `algebra2-practice-engine.js`, `algebra2-math.js`: preserve interactive graphs, hints, generated practice and specific corrections.
- `assets/data/biology-course.js`, `biology-questions.js`: preserve Unit 1 5E lessons and scientific scenarios.
- `assets/data/aphg-unit1.js`, `question-bank.js`: preserve sources and original application questions. Missing original teacher documents remain unavailable.
- `assets/study-import.js`: paste/image/TXT, generated sets, backups; old notes remain stored but not shown.
- `assets/planner.js`: assessments and time plans; fix generic assessment fallback into APHG.
- `api/chat.js`: Gemini server boundary. `api/feedback.js`: Resend, validation, in-memory rate limiter; no durable spam protection yet.
- `sw.js`: static cache; excludes /api and external origins. Auth configuration must remain uncached.

## V2 architecture

Keep static routes. Shared shell renders desktop sidebar/mobile bottom navigation. Add separate auth (official Supabase SDK), data-sync (versioned per-user JSON, compare-and-swap revision), learning engine, and application view modules. Local caches are isolated by account; guest storage stays intact. Conflicts require explicit resolution and create local backups. SQL is a deliverable, not an assertion that a live database was changed.

## External sources checked

- https://supabase.com/docs/guides/auth/managing-user-data
- https://supabase.com/docs/guides/auth/passwords
- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://www.fldoe.org/academics/standards/subject-areas/math-science/mathematics/bestmath.stml — lists Algebra 2 Honors B1G-M updated 8-6-2026. Detailed benchmark differences require review of the linked guide before changing mappings.

Use `node scripts/audit-v2.mjs` for the exhaustive route/file/storage inventory and content health report. The report is a developer artifact and is not a student-facing completeness score.
