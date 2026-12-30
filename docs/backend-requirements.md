# Backend requirements (Supabase)

The Supabase store is in `src/data/supabaseStore.ts` and the in-memory sample store in `src/data/sampleStore.ts` (used when `.env.local` has no Supabase keys, and in tests). `src/data/store.tsx` picks between them; screens only use `useAppState()` and `useStoreActions()`. The schema and rules are in `supabase/migrations/`, tested with PGlite in `supabase/tests/`.

These are rules the server must enforce. The UI checks them too, but a UI check alone is not security.

## Schema

- Store a post as `text`, `game_id`, `puzzle_id`, `day`, `value`, `failed`, `member_id`, `posted_at` and an optional screenshot path. Don't store the parser's `display` or `note`: rebuild them from `text` when reading, so parser fixes reach old posts.
- `unique (member_id, game_id, puzzle_id)` and `unique (member_id, game_id, day)`: one post per puzzle and per game per day.
- The server sets `id` and `posted_at`.
- Custom game rules (`CustomGameRule`) are plain data in a shared library: anyone signed in can read them, they can't be changed or deleted once added (except the link, below), and name and match text have length limits. Never turn a rule into a regex or code.
- A custom game can have a link, `games.url` (migration `20261224000200_game_links.sql`). Strangers tap these, so the database checks the address as well as the app: https only, a named site, no login or port, at most 300 characters. Only the person who added the game can change it, through `set_game_link()`, up to 10 times a day (removing it always works). `my_added_games()` tells people only about their own games. Built-in games' links stay in the code.

## Row Level Security (on every table)

- Members, groups, posts and settings are readable only by members of a shared group.
- Posts: insert only as yourself; update only `screenshot_path`; no deletes (so nobody can delete a bad result and post again). Scores must be possible for the game and dated puzzles go on their own day (trigger `check_post_score`).
- A post's `day` must be today or yesterday for date-based games (the same rule as `src/data/posting.ts`). Check it in a database function or a trigger.
- Test with two users: neither can read or write in a group they haven't joined.

## My games

- Each person's saved games are in `my_games` (migration `20261224000000_my_games.sql`). Only they can read it, add to it or remove from it (removing: `20261224000100_remove_my_games.sql`), and nobody can change rows. Removing a game never touches posts. A trigger adds a game when they post it, including through the iPhone Shortcut.
- `add_my_custom_game()` adds a new game to the library and to the person's list together, under the same limits as `add_custom_game()`.
- Posts themselves are still readable by anyone sharing a group, even for games the group doesn't play. Never tell people their solo scores are private.

## Group history

- Averages, finishes and records are worked out in the database (migration `20261227000000_group_history.sql`): `group_history()`, `group_game_days()` and `group_day()`. Average scores were added in `20261229000000_average_scores.sql`. Only members of the group can call them, and they return only its current members' scores in its games.
- Scores count from 14 days before someone joined and before the game was added (`group_games.added_at`). A game removed and added back keeps its first date (migration `20261228000000_keep_game_start.sql`). Keep the places in step with `src/ranking/rank.ts` and `src/data/sampleHistory.ts`: `supabase/tests/groupHistory.test.ts` compares them.

## Usage numbers

- For Sam's private dashboard (migration `20261228000100_usage_stats.sql`, `dashboard/README.md`). App opens are kept in `private.app_opens` as one total per account and day. Failures and ways of posting are only daily counts in `private.event_counts`, with no account and no time. Never add either.
- `usage_stats()` is the only way to read them. It needs the dashboard key and returns totals only: never a name, an account, a group or pasted text.

## Groups and invites

- Invite codes: 12 characters (60 bits) from a cryptographic random source, never sequential or derived from the group id. Done in the initial migration.
- Joining goes through a server-side function, locked after 10 wrong codes an hour. Done.

## Screenshots (Storage)

- Private bucket, paths `<member id>/<post id>.jpg`, readable by anyone sharing a group with the owner, served through signed URLs.
- Only the owner can upload or delete, and only group members can read.
- The server checks the type (images only) and size (10 MB). The client already re-encodes images to JPEG, which strips location and other metadata.

## Auth and the share target

- Shares from the Android share menu, and copied results on iPhone, only pre-fill the post sheet. Posting needs a signed-in session.
- Anonymous sign-ins are turned on (Authentication → Sign In / Providers). New people pick a name, which creates an anonymous account; the session survives a reload. There is no sign-out, since an anonymous account can't be signed back into.

## Deployment

- Done: `vercel.json` sends a Content-Security-Policy that allows only this site and the Supabase project, plus nosniff, no-referrer (so `?join=` codes don't leak) and a Permissions-Policy. If the Supabase project changes, update the URL there too.
- Only the Supabase anon key may appear in client code. Scan the built bundle and the git history for others.

## Deploying (Vercel)

- Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the Vercel project's environment variables. Without them the build silently runs on sample data.
- The Supabase URL is also in `vercel.json`'s Content-Security-Policy; change both together.
- `VITE_SHORTCUT_URL` (optional): the iCloud link of the "Add to Brag Board" Shortcut. Set it in Vercel to show "Post from the Share menu" on iPhone, then redeploy (it's read at build time).
- `/api/share` (the Shortcut's endpoint) runs from `api/share.js`, which is built from `src/server` by `npm run build:api` and committed. At runtime it reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the same Vercel settings, and calls `check_posting_key` and `post_with_key` (migration `20261218000200_posting_keys.sql`).
