# Backend requirements (Supabase)

The app runs on in-memory sample data for now (`src/data/sampleData.ts`). Connecting Supabase should only change `src/data/store.tsx`: screens use `useAppState()` and the async actions from `useStoreActions()`.

These are rules the server must enforce. The UI checks them too, but a UI check alone is not security.

## Schema

- Store a post as `text`, `game_id`, `puzzle_id`, `day`, `value`, `failed`, `member_id`, `posted_at` and an optional screenshot path. Don't store the parser's `display` or `note`: rebuild them from `text` when reading, so parser fixes reach old posts.
- `unique (member_id, game_id, puzzle_id)` and `unique (member_id, game_id, day)`: one post per puzzle and per game per day.
- The server sets `id` and `posted_at`.
- Custom game rules (`CustomGameRule`) are plain data in a shared library: anyone signed in can read them, only the creator can change them, and name and match text have length limits. Never turn a rule into a regex or code.

## Row Level Security (on every table)

- Members, groups, posts and settings are readable only by members of a shared group.
- Posts: insert, update and delete only where `member_id = auth.uid()`.
- A post's `day` must be today or yesterday for date-based games (the same rule as `src/data/posting.ts`). Check it in a database function or a trigger.
- Test with two users: neither can read or write in a group they haven't joined.

## Groups and invites

- Invite codes: at least 128 bits from a cryptographic random source, never sequential or derived from the group id.
- Joining goes through a server-side function with rate limiting.

## Screenshots (Storage)

- Private bucket, paths scoped to the group, served through signed URLs.
- Only the owner can upload or delete, and only group members can read.
- The server checks the type (images only) and size (10 MB). The client already re-encodes images to JPEG, which strips location and other metadata.

## Auth and the share target

- Shares from the Android share menu or the iPhone Shortcut only pre-fill the post sheet. Posting needs a signed-in session.
- Signed-out users are sent to sign in, the session survives a reload, and signing out clears it.

## Deployment

- Add a Content-Security-Policy header once the Supabase URL is known: `default-src 'self'; script-src 'self'; connect-src 'self' https://<project>.supabase.co; img-src 'self' blob: data: https://<project>.supabase.co; style-src 'self'`. It isn't in `index.html` because Vite's dev server needs inline scripts.
- Only the Supabase anon key may appear in client code. Scan the built bundle and the git history for others.
