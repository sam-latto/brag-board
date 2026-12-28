# A card on the board for the Share menu Shortcut

Status: **Confirmed** (see `decisions.md`, 2026-12-28): the small card above the day bar (frame 1), the words "Post from a game's Share menu", a popup after "Not now" (frame 6), the card staying closed after that, and both fixes.

Mockup: `mockups/shortcut-card.html` (14 frames, light and dark).

## Why

Sam's mom signed up on an iPad and only found the "Add to Brag Board" Shortcut by digging in her profile. Nothing on the way in mentions it.

## Who sees it

- iPhone and iPad only, and only when the Shortcut's link is set (`offersShareMenu` in `App.tsx`).
- Everyone who isn't connected, including people who signed up long ago.
- On a group's board and on My games. Not on a game's page, History, Welcome or during sign-up. Someone with no group sees it once they open My games.
- On any day, not only Today. Otherwise the day arrows would move under your finger as you tap them.

## The states

What counts is the server's record of the key, not a key saved on the phone.

| State       | How we know                      | Card                               | Buttons            |
| ----------- | -------------------------------- | ---------------------------------- | ------------------ |
| Not started | No key                           | "Post from a game's Share menu"    | Set it up, Not now |
| Unfinished  | A key, but `lastUsedAt` is empty | "Finish setting up the Share menu" | Finish, Not now    |
| Connected   | `lastUsedAt` is set              | None                               | None               |
| Not known   | Still checking, or it failed     | None                               | None               |

- Both main buttons open the setup page. The back link there returns to the same board.
- Resetting the key empties `lastUsedAt`, so the state goes back to unfinished. That's right: the Shortcut doesn't work again until the new key is added.
- The test message counts as a use, so finishing the test is enough to connect.

## Where it sits (choice 1)

- **A. Small card above the day bar (frame 1). Recommended.** Words on the left, both buttons on the right. Moves the board down about 75px, or one game row.
- **B. Fuller card under the games (frame 2).** Adds "Skip the copy and paste. You only set it up once." The board doesn't move, but with 7 games the card is off the screen.
- **C. Fuller card above the day bar (frame 3).** Seen at once and says why, but moves the board down about 125px.

In all three it looks like the "A game you might like" card: pale fill, slate line on the left. "Set it up" is outlined, not filled, so "+ Post" is still the one bold thing on the board.

## The words (choice 2, frame 4)

- **A. "Post from a game's Share menu". Recommended.** Matches the name in the profile and on the setup page.
- **B. "Post scores without copy and paste".** The benefit, but it means little to someone who hasn't posted yet.
- **C. "Add Brag Board to your Share menu".** Says what you're adding, but not what it's for.

Fixed wording:

| Where                               | Words                                                                                 |
| ----------------------------------- | ------------------------------------------------------------------------------------- |
| Extra line, choices B and C in size | "Skip the copy and paste. You only set it up once."                                   |
| Extra line when unfinished          | "You've started, but it isn't connected yet."                                         |
| Popup after "Not now", title        | "Set it up any time"                                                                  |
| Popup, text (their own initial)     | "Tap **M** at the top right to open your profile, then **Post from the Share menu**." |
| Popup, button                       | "Got it"                                                                              |

## "Not now"

- The card goes for good on this phone, on every board. A popup says where to find it later, and stays until it's closed (frame 6).
- One exception: if you close "Post from a game's Share menu" and later start setting up without finishing, the "Finish" card can show. You can close that for good too. After a key reset it can show once more, because the Shortcut has stopped working.
- "Not now" on the card also pauses the post sheet's hint for its usual 14 days. "Not now" on the hint also closes the card, so nobody has to say no twice.
- After that, the hint can come back every 14 days, as it does today.

## With the game idea card

Only one card at a time. While the setup card shows, "A game you might like" waits, and its weekly turn isn't used up. After "Not now", it waits until the app is next opened.

## Loading and failing

- **The check runs alongside the first load**, while "Loading your groups…" is showing. The board's first appearance already has the card or doesn't, so nothing flashes or jumps.
- **If the check fails or takes more than 2 seconds,** the board opens without the card and without an error. A missing card does no harm. A wrong one would be annoying.
- **When the app comes back into view,** it checks again with the usual refresh. If the Shortcut is now connected, the card goes. If that check fails, the last answer stays.
- If the first check failed and a later one works, the card can then appear.

## Fix 1: real status in the profile and post sheet

Today both look only for a key saved on the phone. They say it's set up as soon as the key is copied, and they'd say "Not set up" to someone whose Shortcut works but whose key isn't saved here.

**Profile row (frame 11):**

| State       | Small text                              |
| ----------- | --------------------------------------- |
| Not started | "Not set up. Skip the copy and paste."  |
| Unfinished  | "Not connected yet. Finish setting up." |
| Connected   | "Connected. Last used yesterday."       |
| Not known   | "Skip the copy and paste."              |

"Last used" uses the setup page's words: today, yesterday, or "Thu, Dec 17". "On this phone" goes, because the connection belongs to the account.

**Post sheet hint (frames 12, 14):**

| State       | Hint                                                                             |
| ----------- | -------------------------------------------------------------------------------- |
| Not started | "Faster next time: post straight from the game's Share menu." Set it up, Not now |
| Unfinished  | "Posting from the Share menu isn't connected yet." Finish, Not now               |
| Connected   | None                                                                             |
| Not known   | None                                                                             |

**The key isn't saved on this phone:**

- Connected: the row says "Connected", and there's no card or hint. Nothing needs doing.
- Unfinished: "Finish" opens setup. "Copy my key" says what it says today: "Your key isn't saved on this phone. Reset it to get a new one." We don't reset it for them, because the old key may already be in a Shortcut that hasn't been tested.

This changes one confirmed line (2026-12-18): the hint now shows until the key has been **used**, not until it's made.

## Fix 2: "Set it up" keeps the score

The simplest fix: the app holds on to the pasted result and any screenshot while the setup page is open. The back link says "Your score" (frame 13), and going back opens the sheet again with everything in it (frame 14). Nothing is posted without tapping Post.

- If they posted the same game through the Shortcut meanwhile, the sheet's existing check says it's already posted.
- The result is held in memory only. If the phone closes Brag Board while they're in the Shortcuts app, it's lost, and they copy it from the game again. Saving it on the phone isn't worth the extra work.

Not chosen: hiding the hint until after posting. The sheet closes on posting, so it would need a new screen.

## Accessibility

- Every button is at least 44px high. The card's two buttons are at least 8px apart.
- The card is an `<aside>` labelled "Post from the Share menu". It isn't announced on its own, because it's there when the page opens.
- Every state is in words. The slate line on the left is decoration.
- After "Not now", and once the popup is closed, focus moves to the group name (the switcher), so keyboard and VoiceOver users don't lose their place. The popup is a real `<dialog>`, so Escape closes it too.
- Text uses `--text` and `--muted` on `--surface-2`, which pass AA in light and dark.
- If the words wrap to a third line, the card grows. Nothing is cut off.

## Build notes

- **One status for everything.** Load the key with the rest of the state in `supabaseStore.ts`, only when `offersShareMenu` is true, and give the card, the profile and the hint one value: `none`, `unfinished`, `connected` or `unknown`. Unlike the other loads, a failed key check must not fail the whole load. Keep the last good answer.
- `setPostingKey` should reload the state when it succeeds, like the other actions. The setup page should use the same value, so its "Connected" and the card can't disagree.
- Remove `hasPostingKey` from `App.tsx`. `savedPostingKey` is still needed for "Copy my key".
- **New `ShareMenuCard`** in `src/components`, placed in `GroupGrid` and `MyGames` right after the header (choices A and C) or after the grid (choice B). Give it its own small CSS block, and share the border and fill with `.board-idea`.
- **Remembering "Not now":** one local storage value per account, holding what was closed: `start`, or the key's last 4 characters. The card shows unless its own value matches. That covers the exception above without extra rules. If storage is refused, it stays closed until the app is reopened.
- Move the hint's 14 day pause out of `PostScoreSheet` and next to this, so both "Not now" buttons call one function.
- `BoardSuggestion` must not be on the page while the status is unknown because it's still loading, while the setup card shows, or for the rest of the visit after "Not now". It records its turn as soon as it shows.
- The popup uses the same `<dialog class="sheet">` as the post sheet. Only the card's "Not now" opens it, not the post sheet hint's.
- **Setup page:** `ShareMenuSetup` takes a `backLabel`, and the `share-menu` view remembers which view opened it.
- **Fix 2:** the hint passes its text and screenshot up. `App` puts them in `post` and leaves it set when it opens the setup page. The sheet is taken off the page without closing, so `closePost` must not run. On return it starts from `post` again. `PostStart` and `useBlobWithUrl` need an optional starting screenshot. Keep `sheetOpen` true while the setup page is up.
- No database change.

Tests worth having:

- Each state on the board, My games, the profile and the sheet.
- Connected with no key saved on the phone.
- A failed or slow check shows no card, and the board still loads.
- "Not now" from the card and from the hint, then after a key reset.
- Sheet, setup, back: the text and screenshot are still there.
- Nothing shows on Android, on a computer, or without the Shortcut's link.
