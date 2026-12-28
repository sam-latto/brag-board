# Brag Board

A shared leaderboard for friend groups' daily phone games. People sign up, join one or more groups, and post results from each game's Share / Copy button. Each group sees a separate leaderboard for every game; there are no combined points. The person-facing overview is in `README.md`.

## Getting started

- Two people work on this repo: Sam, who owns and hosts it, and a friend who contributes. Only Sam deploys. The app runs on Vercel and its database is one hosted Supabase project; nobody else runs a copy.
- Setup is `npm install` (Node 24 or newer), then `npm run dev`. With no `.env.local`, the app uses the sample store: two made-up groups, signed in as Maya, kept in memory. Use this for UI work and to check screens in the browser preview (`.claude/launch.json` has `brag-board` on port 5173 and `brag-board-sample`, forced to sample data, on 5174).
- A `.env.local` with Sam's Supabase values points the app at the live database, where posts and groups are real and visible to friends. Don't create test data there unless the user asks.
- Database changes go in a new file in `supabase/migrations/` (never edit an applied one) with tests in `supabase/tests/`; those run on PGlite and need no setup. Sam applies new migrations to the hosted project. Say so when a change includes one.
- Start by reading `docs/design/decisions.md` (what's confirmed) and `docs/backend-requirements.md` (the rules the server enforces). A design note in `docs/design/` is only a proposal unless `decisions.md` confirms it.

## Stack

- React + TypeScript web app, phone-first, saved to the home screen (PWA)
- Supabase for auth and the database
- Posting scores: Web Share Target on Android. On iPhone, Copy in the game, then "+ Post" at the top of the board reads the copied result (only if it's a recognized result), or the optional "Add to Brag Board" Apple Shortcut posts from the Share menu to `/api/share` with a personal posting key (it never opens Safari, so it posts as the right account). See `docs/design/iphone-shortcut.md`.
- A native app (via Expo) is a possible later step, not the plan now

## Key product rules

- No email or password, for now: signing up is just picking a name, which makes an anonymous Supabase account saved on that phone. Invite links (and codes) are what keep groups private. A new phone or deleting the app means a new account. Later, maybe: a "Save my account" option that adds an email so scores survive a new phone.

- Main screen: a grid with group members as columns and games as rows. Each cell shows that person's score and place for the day.
- Built-in games and how they score: Wordle and Contexto (fewer guesses wins), Connections (fewer mistakes wins), Strands (fewer hints wins), NYT Mini (faster time wins), Jinxed, Karman, Krillion, Closest2thePin, PaintSwirl and Farflung (higher score wins). A failed Wordle or Connections, or a Contexto give-up, ranks below everyone who finished.
- A score is posted once and shows in every group the person is in that plays that game (posts have no group). One score per game per day.
- Tapping a game opens its detail view for the day: each member's full shared result as pasted (emoji board, breakdowns) plus a screenshot if they attached one. Attaching a screenshot when posting is optional.
- Creating a group lists saved games to pick from, with a search by name. Games added by any group go into a shared library.
- New games are added by pasting a sample result, tapping the number that's the score, and choosing whether higher or lower is better.
- Later, not now: the app finds and suggests games when asked.
- Real shared results for every built-in game are in `fixtures/shares/`. Parsers must be tested against them.

## Agents and workflow

Project agents live in `.claude/agents/`:

- `designer`: designs screens and mockups in `docs/design/`, and returns design decisions for the user to make. Relay those questions to the user; never decide matters of taste for them.
- `code-reviewer`: reviews changed code for clean, readable structure. It only reports; the main session applies fixes.
- `tester`: writes and runs tests, and checks for easy security holes (group isolation through RLS, leaked keys, XSS, unsafe custom game rules).

For each feature:

1. **Design:** Run `designer` before building any new screen. Ask the user its open decisions and record the answers in `docs/design/decisions.md`.
2. **Build** the feature.
3. **Review:** run `code-reviewer`, then fix what it finds.
4. **Test:** run `tester`, then fix any failures or security issues.
5. Run `npm run check` once, when the change is finished. Commit only after review and checks are clean, and only when the user asks.

## Which tests to run

Don't run the full suite after every edit. While working, run what the change can affect:

- Docs or text only: `npm run format:check`
- App code: `npm run test:changed` and `npm run typecheck`
- Anything in `supabase/`: `npm run test:db`
- `fixtures/`, or anything else tests read from disk: the tests that use it, by path (`npx vitest run src/games`)

`test:changed` follows imports from uncommitted files, so it misses files that tests read from disk, such as migrations and fixtures.

Before committing, `npm run check` must pass on the final code. Nothing else runs the tests before a deploy. If it already passed and nothing has changed since, don't run it again. For a change to docs only, `npm run format:check` is enough.

## Commands

- `npm run dev`: run the app at http://localhost:5173
- `npm run check`: runs `npm test`, `npm run lint`, `npm run typecheck` and `npm run format:check` at the same time; must pass before committing
- `npm run test:changed`, `npm run test:db`: only the tests for uncommitted changes, or only the database tests
- `npm run format`: format with Prettier
- `node scripts/make-icons.mjs`: regenerate the PNG app icons
- `npm run build:api`: rebuild `api/share.js` after changing `src/server`, `src/games` or `src/lib/dates.ts` (a test fails if it's out of date)

## Code layout

- `src/games`: score readers for each game, plus custom-game rules. Patterns are fixed; user text is never turned into a pattern.
- `src/ranking`: places and ties.
- `src/data`: state, posting rules (`posting.ts`), selectors and validation. Screens change data only through `useStoreActions()`. `store.tsx` picks the Supabase store (`supabaseStore.ts`) or the sample store (`sampleStore.ts`, used without `.env.local` and in tests). Sign-up is in `auth.tsx`. See `docs/backend-requirements.md`.
- `supabase/migrations`: the database schema and security rules, tested with PGlite in `supabase/tests`. Copy `.env.example` to `.env.local` for the Supabase keys.
- `src/server`: the `/api/share` endpoint for the iPhone Shortcut. It's bundled into `api/share.js` (committed; Vercel runs it as is) and calls database functions with the anon key only.
- `dashboard`: Sam's private usage dashboard (`npm run dashboard`). It runs only on Sam's computer and is never deployed. The app counts opens and failures for it in `src/data/usage.ts`. Never record who a failure happened to, or anything pasted. See `dashboard/README.md`.
- `vercel.json`: hosting settings and security headers.
- `src/screens` and `src/components`: the UI, in the Tally style (Slate blue) from `docs/design/restyle.md`.

## Conventions

- Never commit secrets. `.env*` files stay git-ignored, and only the Supabase anon key may appear in client code.
- Treat all pasted or shared text as untrusted. Render it as text, never as HTML.
