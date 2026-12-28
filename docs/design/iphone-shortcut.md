# Post from the iPhone Share menu (Apple Shortcut)

Status: **Confirmed** (see `decisions.md`, 2026-12-18): Option A for all four decisions. Copy and paste stays as the fallback.

Mockup: `mockups/iphone-shortcut.html` (390px, light/dark toggle, old Scoreboard look; the app now uses Tally). Frames:

| #   | Frame                                                                     |
| --- | ------------------------------------------------------------------------- |
| 1   | Profile with the new row (Decision 1, A)                                  |
| 2   | Hint in the post sheet on iPhone (Decision 1, A)                          |
| 3   | Setup, not set up yet                                                     |
| 4   | Setup, key copied (step 1 done)                                           |
| 5   | iPhone's own "Set Up Shortcut" screen, drawn for reference                |
| 6   | Setup, connected (after the test), with key management (Decision 2, A)    |
| 7   | Reset key: confirm sheet                                                  |
| 8   | After a reset: add the Shortcut again                                     |
| 9   | The Shortcut's notifications, success and every error (Decision 4)        |
| 10  | How a Shortcut post looks in the app (game detail card, add a screenshot) |
| 11  | Decision 2, Option B: key shown with Show / Hide                          |

## Why

- iPhone can't share into a home-screen web app. Today: Copy in the game, open Brag Board, "+ Post" (the bottom "+ Post a score" bar until 2026-12-18), tap iPhone's Paste bubble.
- With the Shortcut: finish the game, **Share**, **Add to Brag Board**, done. A notification confirms. Brag Board never opens.
- The Shortcut sends the text straight to the server and never opens Safari, so the Safari vs home-screen account split doesn't matter. It works the same whether the person uses the home-screen app or Safari.

## Who sees it

- **iPhone and iPad only** (`installContext` is `ios-safari`, `ios-other`, `ios-in-app` or `standalone` on iOS). Android keeps its Web Share Target and never sees this. Desktop never sees it.
- If someone on Android or desktop opens the setup address directly, show "This is for iPhone. On Android, Brag Board is already in your Share menu once it's installed."

## 1. Where people find it (Decision 1)

**Option A (Recommended):** a row in the profile, plus a hint in the iPhone post sheet.

- Profile, new section **Posting** above Account: row "Post from the Share menu" with a status line ("Not set up · Skip the copy and paste" / "Set up on this phone") and a chevron. Opens the setup page.
- Post sheet (iPhone only, only while not set up): one line under the Post button, after a score was pasted: "Faster next time: post straight from the game's Share menu. **Set it up**" with a **Not now** (44px). "Not now" hides it for 14 days; it stops showing for good once a key has been used. Since 2026-12-28 there is also a card on the board: see `shortcut-card.md`.

**Option B:** the profile row only. Quietest, but few people will find it.

**Option C:** A, plus a one-time card on the grid right after sign-up. Most people find it, but it adds a step to the first minute, when they haven't posted anything yet.

## 2. Setup screen (frames 3, 4, 6)

Its own page, reached from the profile ("‹ Profile"). Title from Decision 3 (mockup uses "Post from the Share menu").

Lede: "Finish a game, tap **Share**, then **Add to Brag Board**. Your score is posted without opening the app."

Steps, a real `<ol>`, same step rows as `add-to-home-screen.html`:

1. **Copy your posting key.** Button **Copy my key**. Small text: "It lets the Shortcut post scores as you. It can't read anything." After tapping: tick, "Key copied" (`role="status"`).
2. **Add the Shortcut.** Button **Add the Shortcut** opens the iCloud link (it opens the Shortcuts app). Small text: "Opens the Shortcuts app."
3. **Paste your key when it asks, then tap Add Shortcut.** Small text: "Tap the box, then Paste."
4. **Test it.** Button **Copy a test message**. Small text: "Then open the Shortcuts app and tap Add to Brag Board. Nothing gets posted." The test message is the fixed text `Brag Board test`. This also replaces the key on the clipboard, so the key doesn't sit there.

**Status card** at the top of the steps, live (`aria-live="polite"`). The app checks the key's "last used" time when the page is shown and when it comes back into view (`visibilitychange`):

- "Not connected yet" (outlined, muted).
- "✓ Connected as Maya. Last used today." (mine colour, tick, written out). Once connected, the steps collapse to "How to use it" and the key section appears (frame 6).

**How to use it** (when connected):

- "After a game: **Share** → **Add to Brag Board**. It's near the bottom of the Share menu."
- "To keep it near the top: Share → **Edit Actions** → add it to **Favorites**."
- "Game only has **Copy**? Copy the result, then tap **Add to Brag Board** in the Shortcuts app or on your Home Screen. It posts what you copied."
- "iPhone asks to allow the connection and the paste the first time. Tap **Always Allow**."

**Fallback** stays: "+ Post" with Paste still works for everyone.

## 3. Key management (frames 6, 7, 8, 11)

The key is made **on the phone** the first time **Copy my key** is tapped, copied in that same tap (iPhone only allows copying straight from a tap), then sent to the server, which stores only its hash.

- **Proposed:** the app keeps the key in this phone's storage, so **Copy key** works again later (for example to re-add the Shortcut). If it isn't on this phone (another browser, cleared storage), **Copy key** says "Your key isn't saved here. Reset it to get a new one."
- **Decision 2, Option A (Recommended):** the key is never shown on screen. The section shows "Posting key · made 18 Dec · ends in **7QXM**", with **Copy key** and **Reset key**. Nothing to read over a shoulder or in a screenshot.
- **Option B:** shown as dots with a **Show** / **Hide** toggle (frame 11).
- **Option C:** always shown in full. Simplest, but it ends up in screenshots people send friends for help.

**Reset key** (frame 7) opens a bottom sheet:

> **Reset your posting key?**
> Your Shortcut stops working right away. Posts it already made stay. To use it again, copy the new key and add the Shortcut again.
> [Reset key] (outlined in the fail colour) · [Keep my key]

After a reset (frame 8): "New key made" and two steps: **Copy new key**, then **Add the Shortcut again** ("If iPhone asks, tap **Replace**."). Re-adding is easier than editing the Shortcut's actions to paste the key in.

When to suggest a reset: if they think someone else got their key, or they gave their phone away. Said once, in small text under the button.

## 4. After posting from the Shortcut (frames 9, 10)

The Shortcut shows the server's reply as a notification titled **Brag Board**. Replies are plain text, one or two short sentences. **Proposed wording** (Decision 4 is only about the success line):

| Case                                 | Reply                                                                                                 |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| Posted                               | `Posted Wordle 3/6 ✓` (Decision 4)                                                                    |
| Posted, but no group plays that game | `Posted Krillion 412 ✓ None of your groups plays Krillion yet, so it's not on a board.`               |
| Already posted                       | `You already posted Wordle today. One score per game per day.`                                        |
| Not a recognized game                | `Brag Board doesn't recognize that game. Share the result from the game's Share or Copy button.`      |
| Nothing to post                      | `Nothing to post. Share a game result, or copy one first.`                                            |
| Old puzzle                           | `That's an older Wordle (#1,640). Only today's puzzle can be posted.`                                 |
| Impossible score                     | `That doesn't look like a real Wordle score, so it wasn't posted.`                                    |
| Key doesn't work (reset, or wrong)   | `This Shortcut's key doesn't work any more. In Brag Board, go to Profile → Post from the Share menu.` |
| Too many tries                       | `Too many tries. Wait a minute and try again.`                                                        |
| Test message                         | `Connected as Maya ✓ Nothing was posted.`                                                             |
| Server error                         | `Brag Board couldn't post that right now. Try again in a minute, or post it in the app.`              |
| No network                           | iPhone shows its own error. We can't change it.                                                       |

Rules for replies: say what happened and what to do next; name the game and score; the ✓ is never the only signal (the word "Posted" carries it); never echo the pasted text back.

**In the app** (frame 10): a Shortcut post looks exactly like any other post in the grid and in game detail. There's no "via Shortcut" label (it isn't useful to friends). There's no screenshot, so your own card in game detail shows **+ Add a screenshot**, which already exists. The backend already allows adding a screenshot later (`screenshot_path` is the only field a post can update).

## 5. Building the Shortcut (for the owner)

Do this once on your iPhone. Requires iOS 16 or later. Replace `<host>` with the real address.

1. Open the **Shortcuts** app and tap **+**. Name it **Add to Brag Board** and pick an icon and colour.
2. Tap the **ⓘ** (details) button and turn on **Show in Share Sheet**. A "Receive input from Share Sheet" action appears at the top.
3. In that action, tap **Any** and choose only **Text**. Tap **If there's no input** and choose **Get Clipboard**. (This covers games with only a Copy button, and running it from its icon.)
4. Add a **Text** action. Leave it empty. This is where each person's key goes.
5. Add a **Get Contents of URL** action:
   - URL: `https://<host>/api/share`
   - Tap **Show More**. Method: **POST**. Request Body: **JSON**.
   - Add field → Text, key `text`, value: the **Shortcut Input** variable.
   - Add field → Text, key `key`, value: the **Text** variable from step 4.
   - (Proposed) Add field → Text, key `date`, value: **Current Date**, formatted ISO 8601. It helps the server pick the person's own "today" across time zones.
6. Add a **Show Notification** action. Title: `Brag Board`. Body: the **Contents of URL** variable. Turn off **Play Sound** if you like.
7. Tap **ⓘ** → **Setup** (called Import Questions on some versions) → **Add Question**. Choose the Text action from step 4. Question: `Paste your Brag Board posting key. Copy it in Brag Board: Profile → Post from the Share menu.` Leave the default answer **empty**.
8. Test with your own key: paste it into the Text action, share a Wordle result into **Add to Brag Board**, and check the notification.
9. **Before sharing, empty the Text action again**, so your key isn't in the shared copy. If you're not sure you did, reset your key in Brag Board afterwards.
10. Tap **Share** → **Copy iCloud Link**. Give that link to the app (it goes in a setting, not in the code). If you change the Shortcut later, make a new link and update it there.

## Build notes

- **Endpoint** `POST /api/share` (Vercel function). Body is JSON `{ text, key, date? }`, at most 4 KB. Replies `text/plain`, always status 200 with a reply sentence (the Shortcut shows the body either way), except real server faults.
- It uses the same parsers (`src/games`; built-in games only for now, since custom games can't be added yet. When they can, the endpoint needs the library too) and inserts through a database function that runs the existing checks (one per game per day, today's puzzle, possible score). Treat `text` as untrusted, exactly like a paste. Store it as text, cap it as `game-detail.md` says.
- **Key:** 32 random characters from a cryptographic source (160 bits), with a `bb_` prefix so secret scanners can spot it. Store only a SHA-256 hash, the last 4 characters, created and last-used times. One active key per person; reset replaces it. Look up by hash. The key can only insert posts for its owner; nothing else.
- **Rate limit** 20 uses a minute per key. Wrong keys aren't counted: at 160 bits they can't be guessed. A wrong key gets the same reply as a reset key.
- The setup page needs read access to the person's own key's "last 4", "created" and "last used", and nothing else.
- Keep the key out of logs: never log request bodies on this endpoint.
- The Shortcut's iCloud link lives in config (for example `VITE_SHORTCUT_URL`). If it isn't set, the profile row is hidden.
- A new phone means a new account; the old key keeps posting to the old account until it's reset. That's fine: the setup page on the new phone simply says "Not set up".

## Open decisions (asked of the user)

1. Where people find it: profile row + post-sheet hint (Recommended), profile only, or also a card after sign-up.
2. The key on screen: never shown, copy only with last 4 (Recommended), Show / Hide, or always shown.
3. The feature's name in the app: "Post from the Share menu" (Recommended), "iPhone Shortcut", or "Share to Brag Board".
4. The success notification: short "Posted Wordle 3/6 ✓" (Recommended), with the place in a group, or a friendlier line.

## Accessibility

- Tap targets 44px minimum; main buttons 56px at the bottom.
- Steps are a real `<ol>`; status changes ("Key copied", "Connected as Maya") use `role="status"`.
- Never colour alone: "Connected" is written out next to the tick, the Reset button says what it does, the key's last 4 are in text.
- The iPhone screen in frame 5 is a drawing for reference only.
