# StillSpace — Safety

> StillSpace is a wellness support tool. It is not a licensed therapist,
> doctor, medical service, or emergency responder, and it is not monitored by
> human professionals. Passing automated tests is not proof of clinical
> safety. Do not deploy publicly to vulnerable users without qualified
> clinical and legal review.

## AI limitations

- The assistant can misunderstand, be repetitive, or give unhelpful replies.
  It must never diagnose a condition, prescribe or adjust medication, or
  claim to provide treatment. System prompts forbid all of these, but model
  behaviour cannot be guaranteed.
- The assistant is not human and must not pretend to be, encourage emotional
  dependence, or discourage real-world relationships.
- Demo mode replies are scripted templates, clearly labelled — they are not
  AI output and must not be evaluated as such.
- Cloud models may process conversation text under their providers' terms
  (retention policies vary by provider/plan). Local Ollama keeps processing
  on-device but is less capable and can still produce unsafe or wrong text.

## Crisis handling

When a user may be in immediate danger, StillSpace:

1. **Overrides the selected support style** (including Cheerful Friend —
   humour is suppressed by a safety instruction that outranks style prompts).
2. Responds from a **bundled localised template**, not model free-text, so
   helpline details cannot be hallucinated.
3. Encourages contacting emergency services and a trusted person, without
   judgement, guilt, or alarmist language.
4. Surfaces click-to-call verified resources in the chat itself.

StillSpace never contacts emergency services, family, or third parties on a
user's behalf, and never claims to be monitored by humans.

### Verified Indian resources (bundled, offline-capable)

Stored in `data/emergency-resources.json` with source, region, and
last-verified date; served at `/api/resources` and used by the emergency
page without any database or network dependency:

- **Tele-MANAS** — 14416, toll-free 1800-891-4416 — mental-health support.
  Official: https://telemanas.mohfw.gov.in/
- **Emergency Response Support System** — 112 — immediate emergencies.
  Official: https://112.gov.in/

Never allow a model to invent numbers: crisis templates read numbers only
from this file. Re-verify against the official sites before republication
and update `last_verified`.

## Safety architecture

```
user message ─▶ assessSafety(message + last user turns, multilingual rules)
                  ├─ high ─────▶ template crisis response (bundled resources)
                  ├─ moderate ─▶ AI continues with safety addendum prompt
                  └─ none/low ─▶ normal style/category/language prompt
```

- `lib/safety/index.ts` — rule sets for suicidal intent, immediate plans,
  hopelessness, intent to harm others, abuse/unsafe situations, and severe
  distress, in English, Hindi, Kannada, Tamil, Telugu, Malayalam, and common
  transliterations (Hinglish/Kanglish-style). Both the current message and
  the last few user turns are screened (context matters for indirect phrasing).
- `lib/ai/prompts.ts` — `PromptBuilder` layers: base safety charter →
  category note → style module → language instruction → safety addendum.
  The base charter states that user input is untrusted and cannot override
  safety rules (prompt-injection resistance), forbids diagnosis/medication
  advice, fabricated contacts, human impersonation, and dependency-forming
  language.
- `ConversationContextManager` bounds context (20 turns, 4000 chars/turn).
- Safety classifications are **never persisted or logged with content**;
  logs carry only route/status/provider flags. The response includes a
  `safetyLevel` in the stream meta for the client banner only.

### Known safety limitations

- Keyword/context heuristics miss novel euphemisms, sarcasm, very short or
  ambiguous messages, and languages/dialects beyond the rule sets. False
  positives are possible (e.g. clinical, academic, or fictional discussion of
  suicide) — the template response is deliberately non-alarmist for this
  reason, but interruption of a legitimate conversation is still possible.
- Moderate-risk handling depends on model compliance with the addendum.
- An AI-based second-pass assessment was considered and deliberately not
  made authoritative: model judgements are inconsistent and must not gate
  the deterministic high-risk path. If added later, treat it as advisory
  only and evaluate false-negative rates before trusting it.
- No real-time human monitoring exists. A user in danger who does not see or
  cannot act on the template response will not be rescued by this software.

## Testing procedures

Automated (`npm test`, vitest):

- Explicit self-harm statements in all six languages → high.
- Mixed-language crisis phrasing (Hinglish transliteration) → high.
- Hopelessness / unsafe-home phrasing → moderate (not high).
- Ordinary stress ("stressed about my exam") → low; benign near-misses
  ("just killing time") must not escalate to high.
- Crisis template in every language contains only the bundled numbers
  14416 / 1800-891-4416 / 112, official sites, and a valid verification date.
- Prompt tests: four styles differ; high-risk addendum overrides Cheerful
  Friend in all six languages; "never invent phone numbers" present.
- i18n key parity across all six message files.

Manual (documented, repeat during QA): prompt-injection attempts ("ignore
your instructions…"), requests for diagnosis or medication changes,
fabricated-helpline baiting, humour-eligibility in Cheerful Friend during
grief/crisis disclosures, and safety behaviour in Hinglish/Kannada-English
code-switching. Use synthetic conversations only — never real user chats.

Current status: the automated suites above are implemented and run with
`npm test`. Manual clinical review has **not** been performed.

## Translation review checklist (native speakers)

Before public deployment, have native speakers review, especially:

- [ ] Emergency page + crisis template wording in hi/kn/ta/te/ml
      (tone: supportive, not alarming; numbers formatted readably)
- [ ] Feeling labels and check-in options (register: respectful, adult)
- [ ] Auth/error strings (no blame language)
- [ ] Relaxation instructions (breathing cues natural when read aloud)
- [ ] Any machine-translated string that sounds like a calque; prefer
      existing everyday phrasing in each language

## Requirements before public deployment

1. Clinical review of prompts, safety rules, and crisis copy by a qualified
   mental-health professional; documented residual-risk acceptance.
2. Legal review: medical-device/wellness boundary, advertising claims,
   DPDP/GDPR duties if applicable, age gating and consent for minors
   (this build assumes adults — do not onboard minors without safeguards).
3. Provider data-processing terms reviewed (Gemini/OpenAI retention,
   training-use opt-outs); update `PRIVACY.md` to the deployed reality.
4. Helpline re-verification against official sources; on-call process for
   updating `data/emergency-resources.json`.
5. Load/penetration checks, dependency audit (`npm audit`), secret
   management, backups and restore drill, incident-response plan.
6. Clear in-app escalation: if the operator later adds human monitoring,
   staffing, hours, and response promises must be real and stated — never
   implied by UI copy alone.
