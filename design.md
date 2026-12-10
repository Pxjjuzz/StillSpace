# StillSpace — Design system & UX

## Philosophy

A calm personal space, not a clinical portal and not a generic chatbot.
Inspired by the restraint of Apple Health, Headspace and Calm, and by modern
editorial design — without copying any of them. Warmth, privacy, simplicity,
trust, and accessibility come first; every element must earn its place.

### Anti-slop rules (enforced in review)

No excessive cards everywhere, no purple-blue AI gradients, no glow/glass
decoration, no random icons, no oversized radii everywhere, no generic
dashboard templates, no endless buttons/badges, no meaningless statistics,
no streaks/scores/gamification of distress, no fake testimonials, no
distracting animation. Typography, spacing, and hierarchy do the work.

## Colour

Warm, muted, low-saturation. Light theme is the resting state.

| Token        | Light   | Dark    | Use                          |
|--------------|---------|---------|------------------------------|
| background   | #F7F6F2 | #111714 | page background              |
| surface      | #FFFFFF | #1B2420 | panels, inputs, bubbles      |
| surface2     | #EFEDE6 | #25332B | secondary surfaces, tracks   |
| accent       | #53796A | #9BC4AD | primary actions, highlights  |
| accent-soft  | #DCE8DF | #25332B | chips, user bubbles, glows   |
| warm         | #C9B5A0 | #C9B5A0 | rare warm accents, demo note |
| ink          | #252D29 | #EDF2ED | primary text                 |
| muted        | #727C76 | #A1ADA4 | secondary text               |
| line         | #E4E7E1 | #2C3A33 | borders, dividers            |
| danger       | #B14A3F | #B14A3F | destructive / crisis only    |

Tokens live in `app/globals.css` (`:root` / `[data-theme="dark"]`) and are
mapped in `tailwind.config.ts`. Emergency actions are clearly identifiable
(LifeBuoy icon + label) without making the whole UI alarmist.

## Typography

- Display/headings: **Fraunces** (editorial serif) — welcome, greetings,
  stat-like numbers in grounding exercises.
- Interface: **Manrope** (fallback Inter). Indian scripts rely on system
  **Noto Sans** families (`Noto Sans Devanagari`, `Noto Sans Kannada`,
  `Noto Sans Tamil`, `Noto Sans Telugu`, `Noto Sans Malayalam`) listed in the
  font stack so हिन्दी/ಕನ್ನಡ/தமிழ்/తెలుగు/മലയാളം render correctly on devices
  that have them. Set `lang`/`locale` on `<html>` from the selected language.
- Type scale: 15–16px body (16px inputs to avoid iOS zoom), 20–24px section
  headings, 30–60px display serif on welcome/home. Line-height ≥1.5 for chat.

## Layout & components

- Max content width 1152px (6xl) for app pages, 3xl for chat column,
  2xl for focused flows (settings, emergency, relax, onboarding).
- Generous vertical rhythm (24–40px section gaps), hairline `line` dividers
  instead of boxes-within-boxes. `rounded-2xl` cards with a whisper of shadow
  (`shadow-soft`) only where elevation means something.
- Primary actions are full-pill buttons (`min-h-[48px]`); secondary actions
  are ghosts. Destructive actions are text-red with confirmation modals.
- Mobile: bottom navigation (5 destinations, 56px+, safe-area padding), chat
  is full-screen with a bottom-fixed composer and bottom-sheet style picker.
  Desktop: top bar + inline nav; chat gains a conversation sidebar (≥1024px).
- Targets ≥44px everywhere; no horizontal overflow at 320px.

Component inventory: `TopBar`/`BottomNav` (`components/Nav.tsx`), emergency
cards (`components/Emergency.tsx`), `BreathingExercise` /
`GroundingExercise` / `MindfulnessExercise` / `FeelingChips`
(`components/Wellness.tsx`), switches, chips, sheets and modals built inline
with Framer Motion. Icons: Lucide only, always paired with text or aria-label.

## Motion

Purposeful and quiet: 150–350ms ease-out fades/slides for page and sheet
transitions, natural message entrance, a slow organic drift on the welcome
shape, breathing scale (4s in / 6s out), and a soft pulse only while the
microphone is actually listening. **No continuous animation during sensitive
conversation.** `prefers-reduced-motion` and the in-app "Reduce motion"
setting collapse animation durations to near-zero; the breathing exercise
remains fully usable as text prompts.

## UX flow

Welcome → language → login/register/guest → category → support style →
home ↔ chat (style switchable live) → end-of-chat check-in → home.
Returning users land on Home directly. Emergency support is reachable from
every screen, including onboarding and guest mode, without authentication.
Onboarding is skippable and never forced again once completed
(`ss_onboarded` locally / profile server-side).

## Accessibility (WCAG 2.2 AA targets)

- Contrast: ink/muted pairs chosen for ≥4.5:1 body text on both themes.
- Visible `:focus-visible` rings; logical tab order; skip-to-content link.
- Radios/switches use proper roles + `aria-checked`; progressbars expose
  values; chat region is `aria-live="polite"`; mic/TTS states are labelled.
- Form labels are explicit (`<label for>`), errors use `role="alert"`.
- Reduced-motion support (media query + setting), large touch targets,
  16px inputs (no iOS auto-zoom), safe-area insets for notched phones.
- Language selection changes `<html lang>` for screen-reader pronunciation
  and correct script shaping.

## Responsive behaviour

Fluid from 320px to 1920px: single-column Sheets on phones, two-column grids
on ≥640px, four-column style cards and sidebar chat on desktop. Test widths:
320, 360, 768, 1024, 1440, 1920.

## i18n notes

All UI strings live in `messages/{en,hi,kn,ta,te,ml}.json` with strict key
parity (enforced by tests). Language can change mid-conversation without
losing context. Emergency guidance strings are localised; the bundled
helpline directory itself uses official names/numbers untranslated as data.
Native-speaker review checklist: see `SAFETY.md` §Translation review.
