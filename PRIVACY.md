# StillSpace — Privacy

StillSpace is designed so that the least data is collected, stored only with
explicit consent, and deletable by the user. This document describes the
actual behaviour of this codebase. If operator configuration differs
(cloud AI, Supabase), the operator must update this notice for their
deployment.

## What is collected

| Data | When | Stored where |
|---|---|---|
| Display name, email, password hash | Registration (local mode: bcrypt hash; never plaintext) | SQLite (local) / Supabase Auth (cloud) |
| Profile preferences (category, language, style, theme, voice) | Settings / onboarding | SQLite `profiles`/`preferences` or browser localStorage (guests) |
| Conversation messages | **Only if history saving is enabled** | SQLite `messages` / Supabase `messages` |
| Feelings check-ins | When you actively submit one | `checkins` table |
| Feedback (helpful yes/no, optional comment) | When you submit end-of-chat feedback | `feedback` table |
| Consent records (type, version, timestamps) | When you toggle saving/cloud/feedback consent | `consents` table |
| Guest identifier | A random UUID in your browser localStorage for guest sessions | Your browser only (sent as a header) |

Never collected by StillSpace itself: phone numbers, addresses, occupation
details, medical history, raw microphone audio, advertising identifiers.
There are **no advertising trackers and no unnecessary analytics**.

Never persisted, by design: inferred mental-health conditions, crisis
classifications, psychological profiles, or safety-screen results. The safety
layer's output exists only for the duration of one request.

## Guest mode

Guest conversations are temporary by default. With saving off (the default),
messages are kept only in the current browser session (`sessionStorage`) and
are sent to the AI provider per turn as context — they are not written to the
database. Guest data is never converted into account history automatically:
transfer requires logging in and explicitly confirming (recorded as a
`guest_transfer` consent).

## External processing (important honesty note)

A local database does **not** mean AI processing is local.

- **Gemini / OpenAI (cloud):** the messages in the active conversation
  (current message + bounded recent context) are sent to that provider over
  HTTPS to generate a reply, under that provider's terms. StillSpace does not
  send your account email/name with chat requests.
- **Ollama (local):** requests go to your own machine (default
  `http://localhost:11434`). Only then is processing local.
- **Demo mode:** everything stays in your browser/server process; no network
  AI call occurs. Demo replies are templates.
- **Speech recognition:** when you use the mic button, your browser may send
  audio to your browser vendor's speech service (e.g. Chrome's). StillSpace
  receives only the transcript text, keeps it only as editable composer text
  until you send or discard it, and never stores raw audio.
- **Speech synthesis:** performed by your browser/OS voices locally in most
  cases.

StillSpace must only be described as "offline" when a local model (Ollama)
and local speech are actually configured and tested. Cloud mode shows a
connection error when offline instead of pretending to work.

## Storage and security

- Local mode: SQLite file (`data/wellness.db`, WAL mode, foreign keys on).
  **Standard SQLite does not provide encryption at rest.** Protect the
  `data/` folder with OS facilities (BitLocker/FileVault/LUKS, restricted
  permissions). Optional SQLCipher is not bundled.
- Passwords: bcrypt (cost 12), never logged. Sessions: HMAC-signed tokens in
  `Secure` (production), `HttpOnly`, `SameSite=Lax` cookies.
- All SQL is parameterised (Drizzle); inputs validated with Zod server-side;
  API routes check ownership before returning conversations/messages;
  rate limiting on auth and chat; chat renders as text (no raw HTML
  injection); error responses never leak stack traces or secrets; logs
  exclude message content, emails, passwords and tokens.
- Supabase mode: Row Level Security on every user table (see
  `supabase/schema.sql`); only the publishable key is used by the app;
  the service-role key must never appear in client code.
- CSRF: state-changing requests rely on `SameSite=Lax` cookies plus
  JSON-content-type POSTs (cross-origin simple requests cannot set the
  required content type without a CORS preflight, which the app does not
  grant). Add token-based CSRF if you embed the API cross-origin.

## Your controls

- **Save history toggle** (default OFF): Settings → Conversation, or the
  toggle in chat. Turning it on records consent; turning it off revokes it
  and stops future persistence (existing rows remain until you delete them).
- **Export**: Settings → Export my data downloads a JSON of your profile,
  preferences, saved conversations (if any), check-ins, feedback, consents.
  Guests can export their on-device preferences and any opted-in saved
  guest conversations.
- **Delete conversations**: per-conversation delete, clear-all in chat
  sidebar / Settings. Cascades to messages.
- **Delete account**: Settings → Privacy → Delete account (confirmation
  required). Removes the account and cascaded data (local mode). In
  Supabase mode, also delete the auth user in the dashboard (see
  `supabasesetup.txt` §16).
- **Retention preference**: `until_deleted` (default), `30_days`, or
  `90_days` is stored as a preference; enforcement requires an operator job
  deleting rows older than the window — scheduled deletion is out of scope of
  this codebase and must be implemented by the operator if promised to users.

## Compliance honesty

StillSpace claims **no** HIPAA, GDPR, or Indian DPDP Act certification —
no compliance assessment has been performed. Treat this build as an
adult-oriented wellness prototype. Deployers are responsible for legal
review, age safeguards, consent flows, and data-processing agreements with
any AI/cloud providers they enable. This document must be updated to match
the deployed configuration before real users are onboarded.
