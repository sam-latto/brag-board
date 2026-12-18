# Accounts and groups: sign in, welcome, create, invite, join, profile

> **Changed (Dec 2026): no email sign-in for now.** The user chose name-only accounts. The first screen
> asks only for a name ("Welcome to Brag Board", or "You're invited!" from an invite link) and makes an
> anonymous account saved on the phone. The email and code screens (sections 1 and the email parts of 2,
> the invite banner and the profile's Account and Sign out) are not built. The profile says instead that the
> account is saved on this phone. Kept here in case email sign-in comes back as "Save my account".

Status: **Proposed**. Nothing here is confirmed yet unless it is in `decisions.md`. Everything is drawn in the confirmed Scoreboard direction, using the exact tokens from `mockups/grid-a-scoreboard.html` (same as `src/styles.css`).

Mockups (each 390px wide, light/dark toggle at the top, several frames per file stacked top to bottom):

| File                           | Frames                                                                                                                 |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `mockups/sign-in.html`         | Email, code (waiting), code (wrong + resend), code (just resent), pick a display name                                  |
| `mockups/welcome.html`         | No groups yet: Option A (two cards), Option B (create first)                                                           |
| `mockups/create-group.html`    | Name (step 1), pick games (step 2), search with no match, Option B one screen, add-a-game start                        |
| `mockups/invite-and-join.html` | Invite after creating, code-as-words variant, join confirm, signed-out invite, type a code, bad code, already a member |
| `mockups/profile.html`         | Profile page, editing name, leave group, leave as last member, sign out, Option B bottom sheet                         |

## Flow overview

```
Open app ──signed out──> Sign in (email) ──> Code ──> [first time] Display name ──┐
   │                                                                              │
   └──signed in──> has groups? ──yes──> Group grid (last group used)              │
                        │                                                         │
                        no ──> Welcome ──> Create group ──> Invite friends ──> Grid
                                  └──────> Join (type code) ──> Join confirm ──> Grid

Open invite link ──signed out──> Sign in (invite banner) ──> Code ──> [Display name] ──> Join confirm
                 └─signed in───> Join confirm (or "already in" ──> Grid)
```

The invite token from a link is kept in session storage while signing in, so it survives the trip through the code screen.

## 1. Sign in (`sign-in.html`, frames 1 to 4)

- **One flow for sign-up and sign-in.** "New here? It's the same steps." No separate register screen.
- **Email step:** `type="email"`, `inputmode="email"`, `autocomplete="email"`, no autocapitalise or spellcheck. Button "Email me a code" is disabled until the text looks like an email. Font size 17px so iPhone doesn't zoom in.
- **Why no password** (Proposed copy): "No password to remember. Each time you sign in on a new phone, we email you a 6-digit code instead." Footer: "Your email is only used to sign you in. Nobody in your groups ever sees it."
- **Code step:**
  - One field, `inputmode="numeric"`, `pattern="[0-9]*"`, `autocomplete="one-time-code"` (iPhone can offer the code from Mail), max 6. Large spaced digits, centred.
  - **Paste:** pasting anything keeps only the digits (so "Your code is 482 916" works). A "Paste" button inside the field reads the clipboard for one-tap paste (iPhone shows its own Paste prompt).
  - **Auto-submit** as soon as there are 6 digits; the "Sign in" button is there as a fallback and for screen readers.
  - **Wrong email? Change it** goes back to the email step with the email filled in.
  - **Resend** is locked for 60 seconds with a live countdown ("Resend code in 0:42"), then becomes "Send a new code". 60 seconds matches Supabase's default limit between emails. After resending: "New code sent. Older codes no longer work."
  - **Delivery help** (always visible, not hidden behind a link): "It can take a minute to arrive. Not there? Check your spam or promotions folder for an email from Brag Board. Always use the newest code."
  - **Errors** are written out and the field gets a thick outline in the fail colour, never colour alone: "That code didn't work. Check you're using the newest email, or send a new code." Expired codes get the same message. The digits stay so a single typo can be fixed.
- **Build notes:** Supabase `signInWithOtp({ email })` then `verifyOtp({ email, token, type: 'email' })`. The email template must include `{{ .Token }}` and not the magic link, and the code length set to 6.

## 2. Pick a display name (`sign-in.html`, frame 5)

- First sign-in only (when the profile has no name yet). Cannot be skipped: the board needs a name.
- "What should we call you? This name shows on the leaderboards in your groups. Your email is never shown to anyone."
- **Starts empty.** We don't suggest the part of the email before the @, because that would show part of the email to others.
- 1 to 20 characters after trimming spaces, with a counter. Rendered as text only, like all user text.
- A live preview shows the name as a grid column header ("Maya (you)").
- **Proposed:** names don't have to be unique. If two people in one group share a name, the grid adds the first letter of a second word or a number ("Maya", "Maya 2") only in that group. Can be revisited.

## 3. Welcome / no groups (`welcome.html`)

- Header matches the grid (brand left, avatar right to reach the profile).
- "Welcome, Maya. You're not in a group yet. Start one for your friends, or join the one they made."
- Option A: two big cards, "Create a group" (outlined, lead) and "Join with an invite". Then a three-step "How it works" and a small, clearly labelled example board.
- Option B: one primary "+ Create a group" button with "Have an invite? Join a group" as a text link.
- Open question for the user: see Decisions.

## 4. Create a group (`create-group.html`)

- **Option A, two steps:** step 1 is the name, step 2 is the games. Step counter top right, Cancel/Back top left.
  - Name: 1 to 30 characters, counter, tappable name ideas (Family, Work friends, Book Club, Roommates).
  - Games: search field at the top (matches names ignoring case and spaces), then "3 picked: Wordle, NYT Mini, Contexto" (a live region), then two sections: **Built-in** (the 7) and **Added by other groups** (shared library, sorted by how many groups use them, but the count isn't shown).
  - Each game is a real checkbox row (60px tall) with its name and how it scores. A ticked row shows the tick, a 2px outline, a tint and the word "Added".
  - **Proposed:** nothing is pre-ticked; the button is disabled until at least one game is picked. The board shows games in the order they were ticked; reordering lives in group settings later.
  - **"Add a game that isn't listed"** is a dashed row at the end of the list, and is the main action when a search finds nothing ("No game called "Squaredle" yet" + "Add "Squaredle""), carrying the typed name forward.
  - Sticky button: "Create Lunch Crew · 3 games".
- **Option B, one screen:** name field above the game list.
- **Add a game, first screen** (frame 5): game name, a paste box and "Paste from clipboard", with the three steps listed (paste, tap the score, higher or lower). Steps 2 and 3 are a later design run. Pasted text is plain text only.

## 5. Invite friends and join (`invite-and-join.html`)

### Invite (right after creating, and later from group settings)

- "✓ Group created. Invite friends to Lunch Crew."
- **Share invite link** (primary) opens the phone's share menu (`navigator.share`). Where that isn't available it copies the link and shows "Link copied".
- **Copy link** (secondary), with the link shown small underneath.
- "or they can type this code": the code in a box, in groups, with **Copy code**.
- "Go to Lunch Crew" at the bottom; "Skip" top right.
- **Proposed:** the token goes in the URL fragment (`/join#K7QM…`) so it isn't sent to servers or written to logs. The domain in the mockup is a placeholder.

### Code format

- **Confirmed (see decisions.md):** 12 characters, 60 random bits, with joining locked after 10 wrong tries an hour. The 28-character version below was the original proposal and is not used.
- **Option A:** Crockford base32, 28 characters = 140 bits, shown as 7 groups of 4: `K7QM-4XTR-9HCV-2PWN-8FJD-6BYA-3GZE`. No O, I, L or U; typing is case-insensitive, dashes and spaces are ignored, and O/I/L are read as 0/1/1.
- **Option B:** 12 words from a 2,048-word list (132 bits), shown in a 3-column grid.
- The typed code is the same token as the link, so there's only one secret per group.

### Join

- **From a link, signed in** (frame 2): "You're invited. Join this group?" A card shows the group name, "5 people · 7 games" and the game names. Member names are not shown before joining. "You'll join as Theo. Your email stays hidden." **Join Lunch Crew** (one tap) or Not now.
- **From a link, signed out** (frame 3): the sign-in screen with a banner "You're invited to Lunch Crew. Sign in first, then you can join." After the code (and the display name for new people) they land on the confirm screen.
- **Typing a code** (frame 4): one field "Invite link or code" that takes either a full pasted link or the code. Typing adds the dashes as you go, with `autocapitalize="characters"` and no autocorrect. A Paste button is inside the field. "Find group" leads to the confirm screen.
- **Bad code** (frame 5): one message for every failure (mistyped, old or never existed), so codes can't be probed: "We couldn't find a group with that code. Check it for typos, or ask your friend to send the link again." After too many tries the server asks them to wait a few minutes.
- **Already a member** (frame 6): "You're already in Lunch Crew" + "Open Lunch Crew". No error tone.
- **Build notes:** the group preview (name, member count, games) comes from a rate-limited server function that takes the token. Joining goes through a separate server function, as `backend-requirements.md` says.

## 6. Profile and sign out (`profile.html`)

- Opened from the avatar in the grid header. **Option A:** a full page with "‹ Lunch Crew" back to the group you came from. **Option B:** a bottom sheet over the grid.
- **Name card:** large avatar initial, the name, "Shown on your groups' boards", and **Edit**. Editing happens in place (frame 2), with the same 1 to 20 rule and counter, and "Shown in all 3 of your groups." The name is the same in every group.
- **My groups:** each with member and game counts and a **Leave** button (44px). "+ Create or join a group" at the end.
  - Leave opens a bottom sheet: "Leave Book Club? You'll stop seeing Book Club's boards, and your scores won't show there any more. Your other groups aren't affected. To come back, you'll need a new invite." The buttons are "Leave Book Club" (outlined in the fail colour) and "Stay".
  - **Proposed:** if you're the last member, the sheet says the group will be deleted and the invite link will stop working ("Leave and delete").
  - **Proposed:** there are no group owners or admins for now. Anyone in a group can invite people.
- **Appearance:** Phone setting / Light / Dark (the earlier Proposed "follow the system, with a manual override").
- **Account:** your email, "Only you can see this. Codes to sign in go here." Changing the email is not in scope now.
- **Sign out** opens a light confirm sheet: "Sign out on this phone? To sign back in, we'll email a 6-digit code to … Your groups and scores stay as they are."
- **Delete my account:** a small text link at the bottom. The flow is not designed yet, but the entry point is reserved (app stores require it if a native app comes later).

## Accessibility checklist for these screens

- Every input has a visible label, and errors are linked with `aria-describedby` and announced (`role="alert"`). Countdown and "picked" summaries are `aria-live="polite"`.
- Tap targets are at least 44px. Main buttons are 56px and sit at the bottom, within thumb reach.
- Colour is never the only signal: errors are written out with a thick outline, ticked games show a tick and "Added", the destructive button says what it does, and links are underlined.
- Contrast: all text uses `--text` or `--muted` on `--bg`/`--surface`, which pass AA in both modes. Placeholders use `--muted`, except the code field's dot placeholder, which is decorative.

## Open questions (not yet asked)

- Should a group have an owner who can remove people or reset the invite link? (Proposed: not now.)
- Should the invite link expire, or be resettable from group settings? (Proposed: never expires, and can be reset later.)
- Is there a maximum group size? The grid is designed for 2 to 10 people.
