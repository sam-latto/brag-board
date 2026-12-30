# Brag Board

A shared leaderboard for a friend group's daily phone games. You post your result from the game's Share or Copy button, and your group sees who won each game today. Every game has its own board; there are no combined points. Each group also has a **History**: everyone's average place or score and their wins in each game, who holds the record, and every past day.

It's a phone-first web app that you save to your home screen. Signing up is just picking a name: no email or password. Groups are private, and you join one with an invite link or code.

**Games it reads out of the box:** Wordle, Contexto, Connections, Strands, NYT Mini, Jinxed, Karman, Krillion, Closest2thePin, PaintSwirl and Farflung. You can add any other game by pasting a sample result and picking the number that's your score, for a group or just for yourself on your **My games** page.

## Try it on your computer

You need [Node.js](https://nodejs.org) 24 or newer.

```sh
npm install
npm run dev
```

Open http://localhost:5173. Without a `.env.local` file, the app runs on **sample data**: two made-up groups ("Lunch Crew" and "Family") with recent scores, kept in memory. You're signed in as Maya. That's the easiest way to click around and work on screens. Nothing you do there is saved or seen by anyone.

The real app is hosted by Sam, and its database is on Supabase. You don't need either to work on the app. If you do want to run against the real database, ask Sam for the `.env.local` values (copy `.env.example` and fill them in). Be careful: anything you post or create then is real, and your friends will see it.

## Checks

This must pass before a change is committed. It runs the tests, lint, type check and format check at the same time:

```sh
npm run check
```

While you work, `npm run test:changed` runs only the tests affected by your uncommitted changes. After changing a database migration, run `npm run test:db` instead.

`npm run format` fixes formatting. The database tests in `supabase/tests` run on PGlite, an in-memory Postgres, so they need no setup.

## How posting a score works

- **Android:** tap Share in the game and pick Brag Board.
- **iPhone:** tap Copy in the game, then "+ Post" at the top of the board. Or install the optional "Add to Brag Board" Shortcut, which posts straight from the Share menu (see `docs/design/iphone-shortcut.md`).

## Where things are

| Folder                          | What's in it                                                                |
| ------------------------------- | --------------------------------------------------------------------------- |
| `src/screens`, `src/components` | The UI                                                                      |
| `src/games`                     | Reading the score out of each game's shared text, and rules for added games |
| `src/ranking`                   | Places and ties                                                             |
| `src/data`                      | App state, posting rules, and the Supabase and sample-data stores           |
| `src/server`, `api/share.js`    | The `/api/share` endpoint the iPhone Shortcut posts to                      |
| `supabase/migrations`           | The database tables and the security rules that keep groups private         |
| `fixtures/shares`               | Real shared results from each built-in game, used by the tests              |
| `docs/design`                   | Screen designs, HTML mockups, and `decisions.md` (what's been decided)      |
| `docs/backend-requirements.md`  | Rules the database must enforce, and how the app is deployed                |

## Working on it with Claude Code

Open this folder in Claude Code and it reads [CLAUDE.md](CLAUDE.md), which has the product rules, the code layout and the workflow. The project also comes with three helper agents in `.claude/agents/`: `designer` (designs new screens before they're built), `code-reviewer` and `tester`.
