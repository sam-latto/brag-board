# Add Brag Board to your Home Screen

Status: **Confirmed** (see `decisions.md`, 2026-12-17): decisions 1A, 2A, 4A, and for decision 3, Option B (always "Open it in Safari" on iPhone outside Safari). The group name and counts can't be shown before sign-up, so frames 2 and 7 show the invite code instead.

Mockup: `mockups/add-to-home-screen.html` (390px, light/dark toggle). Frames: 1 iPhone Safari, 2 iPhone from an invite link, 3 iPhone Chrome, 4 Android Chrome, 5 "Continue in Safari" confirm, 6 first open from the icon, 7 after pasting an invite.

## Why

- Accounts are anonymous and live in the browser's storage. **On iPhone, Safari and a Home Screen web app have separate storage**, so an account made in Safari is not there when the person opens the icon. They would start again with no groups.
- iPhone can't share into a web app at all, and Android can only once it's installed (Web Share Target in `manifest.webmanifest`).
- On Android, an installed Chrome app shares storage with Chrome, so the account carries over. Here the step is about one-tap sharing, not about losing anything.

## When it shows

- Only when there is **no account yet** and the page is **not** running standalone:
  `matchMedia('(display-mode: standalone)').matches || navigator.standalone === true`.
- It comes **before** the name step (header says "Step 1 of 2"; the name step becomes "Step 2 of 2").
- **Desktop: skipped**, straight to the name step (not a phone; nothing to install for sharing scores).
- **iPad:** the same steps as iPhone (detect `iPad`, or `MacIntel` with `maxTouchPoints > 1`), but they say "iPad" and that Share is at the top right of Safari, not the bottom (changed 2026-12-28).
- **View More:** on newer versions, Add to Home Screen can be behind View More in the Share list, so the step mentions it on both iPhone and iPad.
- After "Continue in the browser" is chosen, remember it in that browser's storage and don't show the step again there.
- People who already have an account in a browser never see this step. (A later, gentle "Install" row in the profile can cover them. Not designed here.)

## Platform variants

| Platform                                            | Detect                                                   | Content                                                                                                                                                                                                                             |
| --------------------------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| iPhone Safari                                       | iOS, not `CriOS`/`FxiOS`/`EdgiOS`, not an in-app browser | Share (under ⋯ on newer iOS) → Add to Home Screen → Add → open the icon. Safari toolbar drawn with Share highlighted.                                                                                                               |
| iPhone Chrome, Edge, Firefox                        | `CriOS` / `EdgiOS` / `FxiOS`                             | Share in the address bar → Add to Home Screen → Add (works on iOS 16.4 and later). "Not there? Copy the link and open it in Safari."                                                                                                |
| iPhone in-app browser (Instagram, Facebook, others) | known in-app user agents                                 | Only "Open in Safari": tap ⋯ or the compass, then Open in Safari. Plus Copy link.                                                                                                                                                   |
| Android Chrome                                      | Android                                                  | One **Install Brag Board** button when `beforeinstallprompt` has fired (calls `prompt()`). Always lists the fallback: ⋮ → Add to Home screen / Install app. Hide the step when `appinstalled` fires and tell them to open the icon. |
| Other Android browsers                              | Android, not Chrome                                      | Same fallback list, wording "your browser's menu".                                                                                                                                                                                  |
| Desktop                                             | everything else                                          | Skip.                                                                                                                                                                                                                               |

Copy rules: name the buttons exactly as the phone does (**Share**, **Add to Home Screen**, **Add**), bold them, and draw the icon next to the step. Icons are decorative (`aria-hidden`); the text carries the meaning. Steps are a real `<ol>`.

## Invites (iPhone)

**Since 2026-12-28, the icon carries the invite** (`src/lib/iconInvite.ts`). This is Option C below, done without a `start_url`:

- While the step shows in Safari, the page keeps `?join=CODE` in its address and points to `invite.webmanifest`, which has no `start_url`. By the web app manifest rules, the icon then opens the page's own address, with the invite in it.
- The icon opens with that invite every time. Once the person joins or turns it down, the app remembers that and ignores it. A different invite still works.
- Copying and pasting the invite, described below, is now only the backup.
- **Not yet checked on a real iPhone or iPad.** If Safari uses the usual manifest anyway, the app opens without the invite and offers Paste invite, as before.

The original design:

The Home Screen app always starts at `/` (`start_url`), so `?join=…` is lost. Tapping the invite link again doesn't help on iPhone, because links always open in Safari, never in a Home Screen app.

**Proposed (Decision 1, Option A):**

- From an invite link, the step shows "You're invited!" and a card with the group name and counts (from the existing rate-limited preview, no member names), the code in full, and a **Copy invite** button (copies the full link). Confirmation: "✓ Invite copied. You'll paste it in the app."
- On first open from the icon with no account, the name step shows a **"Got an invite? Paste invite"** row. Tapping it reads the clipboard (only on tap; iPhone asks to allow it) using the existing `normalizeInviteCode`, which accepts a link or a code. When it finds a group, the row confirms "Invite to Lunch Crew", the title switches to "You're invited!" and the button to "Continue". After the name, they land on the existing Join confirm screen.
- If the paste has no invite: "We couldn't find an invite in what you copied. Paste it again, or type the code after you pick a name." The code can still be typed on the Join screen.
- Android: an installed app usually catches links in its scope, so tapping the invite link again opens it in the app. The paste row is shown there too, as a fallback.

Option C was to swap the page's manifest for one that opens straight into the invite. It's now built: see the top of this section.

## The escape

- Always present, as an underlined text button at the bottom: "Continue in Safari instead" / "Join in Safari instead" / "Continue in Chrome instead" / "Not now, continue in Chrome".
- **Proposed (Decision 2, Option A):** on iPhone it opens a light confirm sheet (frame 5) that says plainly the account will only be in Safari. On Android there is no sheet, because nothing is lost: "Your account works either way."

## Accessibility

- Tap targets: 44px minimum, main button 56px. Step rows are 60px tall.
- Meaning is never in colour or icons alone. Every step is written out, the highlighted Safari button also has a text label ("Share is down here ↓"), and the copied state is written ("Invite copied").
- Copy confirmations and paste results use `role="status"`. The confirm sheet is a `role="dialog"` with a heading.
- All text uses `--text` / `--muted` on `--bg` / `--surface`, which pass AA in both modes.

## Build notes

- Detection and copy live in one small module (for example `src/lib/installContext.ts`) returning `'ios-safari' | 'ios-other' | 'ios-in-app' | 'android' | 'desktop' | 'standalone'`, so it can be unit tested with user-agent strings.
- `beforeinstallprompt` must be captured early (at app start) and kept, since it fires once.
- Keep the `?join=` code in session storage while on this step, as today.
