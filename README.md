# StillSpace — "A little space for yourself."

A complete, local-first AI mental wellness application for students, working
professionals, and anyone carrying everyday stress, loneliness, or
overthinking. It is a **wellness support tool, not a replacement** for licensed
mental health professionals, medical treatment, or emergency services.

## Features

- **Welcoming onboarding** — language selection (English, हिन्दी, ಕನ್ನಡ, தமிழ்,
  తెలుగు, മലയാളം), optional account, guest mode, user category
  (Student / Working Professional / Personal), and support-style choice.
- **Real authentication** — register/login with bcrypt hashing and secure
  HttpOnly session cookies; guest mode with temporary-by-default conversations.
- **Local-first database** — SQLite via Drizzle ORM + better-sqlite3 with a
  repository layer (`UserRepository`, `ProfileRepository`,
  `ConversationRepository`, `MessageRepository`, `FeedbackRepository`,
  `PreferencesRepository`, `ConsentRepository`, check-ins). Works fully
  offline without any cloud account. Optional Supabase mode (schema + RLS in
  `supabase/schema.sql`, guide in `supabasesetup.txt`); the modes never
  dual-write or silently sync.
- **Four distinct AI support styles** that change real prompt behaviour:
  Suggestions, Just Listen, Help Me Relax, Cheerful Friend — switchable
  mid-conversation. Safety instructions always override style.
- **Configurable AI providers** (server-side, streaming, stop/retry):
  Google Gemini, OpenAI, local Ollama, plus a clearly-labelled demo responder.
  See `aisetup.txt`. No provider configured → clear setup state; relaxations
  and emergency resources still work.
- **Safety layer** — multilingual screening across all six languages,
  bundled verified Indian helplines (Tele-MANAS 14416 / 1800-891-4416,
  emergency 112) that the AI can never invent or alter, crisis responses from
  templates, and click-to-call emergency page available without an account.
- **Full UI localisation** in six languages (`messages/*.json`), including
  auth, chat, settings, relaxation, emergency and check-in strings; the AI is
  prompted to reply in the selected language and mirror mixed-language input.
- **Voice** — browser speech recognition (editable transcript before sending)
  and text-to-speech per message with pause/stop and speed control; honest
  "unsupported" states where the browser/language lacks support.
- **Interactive relaxation** — paced breathing (no breath-holding), 5-4-3-2-1
  grounding, one-minute mindfulness.
- **Privacy controls** — history saving off by default with explicit consent,
  export/delete data, delete account, consent records, no trackers, safe
  (non-HTML) message rendering, rate limiting, reduced logs.
- **End-of-chat check-in** — feelings + optional helpfulness feedback, always
  skippable, with support offered when distress is reported.

## Tech stack

Next.js 14 (App Router) + TypeScript, Tailwind CSS, Framer Motion, Lucide,
Zod validation, Drizzle ORM + SQLite (local), optional Supabase JS client,
bcryptjs, Web Speech APIs. Stable, pinned-era dependencies; Node ≥ 18.17.

## Run locally

```bash
npm install
cp .env.example .env.local   # Windows: copy .env.example .env.local
# .env.local defaults: DATABASE_MODE=local, AI_PROVIDER=demo, ALLOW_DEMO=true
npm run dev
```

Open http://localhost:3000. The SQLite database (`data/wellness.db`) is
created automatically on first use. With the default demo provider you can
chat immediately (labelled "Demo"); add a real key per `aisetup.txt` for real
AI conversations.

Production:

```bash
npm run build
npm run start
```

Set a strong `SESSION_SECRET` (≥16 chars, longer preferred) in production.

## Deploy on Vercel

1. Push this repo to GitHub, then in Vercel choose **Add New → Project** and
   import `Pxjjuzz/StillSpace` (framework is auto-detected as Next.js;
   `vercel.json` pins install/build commands and a 60s timeout for `/api/chat`).
   The project pins **Node 22** (`engines` in `package.json` + `.nvmrc`) —
   keep it: `better-sqlite3` ships prebuilds for Node 22, while newer Node
   majors (e.g. 26) have none and fail to compile from source during install.
   If Vercel still builds with a different Node, set it explicitly under
   Project Settings → General → Node.js Version → `22.x`.
2. Set environment variables (Settings → Environment Variables) for
   Production (and Preview if wanted):
   - `SESSION_SECRET` — required in production (long random string)
   - `AI_PROVIDER=demo` + `ALLOW_DEMO=true` for the no-key demo, or
     `AI_PROVIDER=gemini` + `GEMINI_API_KEY=…`, `AI_PROVIDER=openai` +
     `OPENAI_API_KEY=…`, or `AI_PROVIDER=ollama` (note: Vercel cannot reach a
     localhost Ollama — use a cloud provider there). See `aisetup.txt`.
   - `DATABASE_MODE=local` (default)
3. Deploy. Verify with the deployment URL: `/api/health` should report
   `database.kind: "sqlite"`, `status: "ok"`.

**Important Vercel storage caveat:** serverless filesystems are read-only
except `/tmp`, so on Vercel the SQLite database automatically lives in
`/tmp` and is **ephemeral** — accounts/conversations may disappear when the
instance recycles, and instances may not share data. That is fine for a
demo/guest experience, but for persistent production data either:
- run the local SQLite build on a host with a real disk, or
- use the optional Supabase mode (`supabasesetup.txt` + `supabase/schema.sql`)
  and complete the cloud-adapter wiring for your deployment.

Do not rely on Vercel `/tmp` SQLite for real user accounts.

## Tests

```bash
npm test          # vitest: safety screening (6 languages), i18n key parity,
                  # prompt/style behaviour, emergency directory integrity
npm run typecheck
npm run build
```

Passing tests is **not** proof of clinical safety — see `SAFETY.md`.

## Optional Supabase mode

Follow `supabasesetup.txt` end-to-end (it is designed for beginners) and run
`supabase/schema.sql` in the SQL Editor. `DATABASE_MODE=supabase` switches
the adapter; local data is never uploaded silently.

## Project structure

```
app/            onboarding, auth, home, chat, relax, emergency, settings, api
components/     Nav, Emergency, Wellness (breathing/grounding/mindfulness)
lib/
  ai/           providers (Gemini/OpenAI/Ollama/demo), prompts, context
  database/     schema (Drizzle), migrations, repositories, supabase adapter
  auth/         signed HttpOnly session cookies, guest ids
  safety/       multilingual screening + bundled crisis responses
  validation/   zod schemas + rate limiting
  voice.ts      speech recognition / synthesis hooks
messages/       en, hi, kn, ta, te, ml UI translations
data/           emergency-resources.json (verified, bundled for offline use)
supabase/       schema.sql (tables, indexes, RLS policies)
tests/          vitest suites
```

## Documentation

- `design.md` — design philosophy, palette, typography, motion, accessibility
- `PRIVACY.md` — what is collected, stored, sent to providers, and deletion
- `SAFETY.md` — AI limits, crisis handling, safety architecture, known limits
- `supabasesetup.txt` — optional Supabase guide (beginner-friendly)
- `aisetup.txt` — Gemini/OpenAI/Ollama/demo configuration and costs

## Known limitations (honest list)

- Demo mode replies are templates, not a real model.
- Browser voice support varies by browser and language; text always works.
- Safety screening is heuristic (keyword/context patterns), not clinical
  assessment and not guaranteed detection — see `SAFETY.md`.
- SQLite has no built-in encryption at rest; protect `data/` with OS-level
  encryption. No HIPAA/GDPR/DPDP compliance is claimed.
- Long-form legal copy (Privacy/Safety screens) is in English; all app UI
  strings are localised. Native-speaker review of emergency copy is
  recommended before public deployment (checklist in `SAFETY.md`).
- Rate limiting is in-memory (single-instance local mode).

## Disclaimer

StillSpace is a wellness support prototype for adults. It does not diagnose,
treat, or monitor anyone. If you are in immediate danger, call **112**
(India) or your local emergency number now.
