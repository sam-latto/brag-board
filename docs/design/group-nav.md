# Switching groups and reaching group settings

Status: **Confirmed 2026-12-18**: option A, with the group list as a dropdown instead of the sheet in frame A2. See `decisions.md`.

Mockup: `mockups/group-nav.html` (options A, C and B side by side, Tally in Slate blue, light and dark).

## The problem

The user: "I don't like the UI/UX of switching between groups and getting to settings, this should be two separate things. It's hard to figure out how to get there."

How it works today (`src/components/GroupSwitcher.tsx`, `src/screens/GroupGrid.tsx`):

- The big group name is a `<details>` dropdown. Tapping a different group switches to it, but tapping the group you're already in opens its page instead. That second meaning can't be seen.
- The same menu holds "People and invite" (the same page again) and "+ Create or join a group".
- The group page (`src/screens/Invite.tsx`) is titled "Invite to Lunch Crew", but it also holds People, Remove, Let back in and "+ Add a game". Its name says less than it does.
- The profile (the "M" tile, top right) calls the same page "Invite" in each group row.

So one control does two jobs, and one page has three names ("People and invite", "Invite to Lunch Crew", "Invite"). Both get fixed here.

"Settings" might mean the group's page or your own profile. Every option below makes both easy to find, so this doesn't block the layout. It does affect the profile button, which is question 4.

## Options

### A. The name switches, and a "Group settings" button sits under it (Recommended)

```
+--------------------------------------+
| Brag Board                     [ M ] |   M = profile
| Lunch Crew v                         |   name = switch group (sheet)
| 5 people          (gear) Group settings |   = this group's page
|======================================|
| <        Today  Fri, Dec 18        > |
| Game     Maya(you) Jonas Priya Leo   |
```

The name only switches. The "5 people" line that's already there gets a quiet, worded button on its right. Header height doesn't change.

### C. A "Groups" button top left, and the name opens the group

```
+--------------------------------------+
| [=] Groups                     [ M ] |   Groups = switch group
| Lunch Crew >                         |   name = group settings
| 5 people                             |
|======================================|
```

This works like a group chat, where you tap the title to see the group. It's tidy, but the "Brag Board" name goes, "tap the title for settings" has to be learned, and it reverses what people already do (tap the name to switch).

### B. A bottom tab bar: Scores, Group, You (not recommended)

```
|  ...grid...                          |
|======================================|
| [        + Post a score            ] |
|--------------------------------------|
|  Scores  |   Group   |   You         |
+--------------------------------------+
```

It's easy to find, but it stacks a second bar under Post, which costs about one game row and the post hint. It's also the stock app look the user turned down in the restyle, and switching still needs the name menu, so it adds a control without taking one away.

### Dropped: a swipeable group-name header

Swiping left or right between groups is invisible, and being hard to find is the very complaint, so it was dropped before the mockup. On a phone it would also fight the grid's own sideways scroll.

## Review against the brief

| Check                     | A                                | C                                    | B                           |
| ------------------------- | -------------------------------- | ------------------------------------ | --------------------------- |
| One control, one job      | Yes                              | Yes                                  | Yes, but adds a third bar   |
| Readable without learning | Yes: "Group settings" is written | Partly: the name relies on a chevron | Yes                         |
| Quiet header, bold Post   | Yes: one text button             | Yes                                  | No: two bottom bars compete |
| Grid space at 390px       | Same as today                    | Same as today                        | About 70px less             |
| Keeps current habit       | Yes: the name still switches     | No: the name changes job             | Yes                         |
| Works one-handed          | Switch sheet is at the bottom    | "Groups" is top left, hardest reach  | Tabs at the bottom          |

**Recommended: A.** It's the smallest change that fixes both problems: the name keeps its one obvious job, and settings get a button that says what it opens.

## Details for option A

### Header (frame A1)

- Line 1: "Brag Board" and the "M" profile tile (44px), as today.
- Line 2: the group name with a down chevron, 42px narrow. Tapping it opens **Your groups**. Screen readers hear "Switch group. Showing Lunch Crew".
- Line 3: "5 people" in muted text on the left. **Group settings** sits on the right with a small gear, in ink, 44px tall, with no box. The words carry the meaning; the gear is optional (see question 2).
- Long group names wrap onto two lines rather than squeezing the button, because the button is on its own line.

### Your groups (frame A2)

- A dropdown under the name, as before (question 3: the user chose this over the sheet in frame A2, so it opens where people already expect it). The close-and-focus notes below were for the sheet.
- One row per group (60px): the name, then "5 people". The current group has a 4px ink bar, a tinted row and the words "Showing now" with a tick. That's never colour alone, and it's `aria-current="true"`.
- Tapping the current group only closes the sheet. Tapping another shows its board.
- At the bottom: **+ Create or join a group**. No settings or invite rows.
- It closes with the X, by tapping outside it, or with Escape. Focus goes back to the name.

### Group settings page (frame A3)

This replaces "Invite to Lunch Crew". The page and the button use the same name.

- Back: "‹ Lunch Crew". Title: **Group settings**. Under it: "Lunch Crew. You started it." (or "Started by Maya.").
- **Invite people**: Share invite link, Copy link, and the code, as built today.
- **People, 5**: the list from `remove-member.md`, with Remove for the starter only.
- **Games, 7**: the game names in board order, then **+ Add a game** (`add-game.md`).
- At the bottom, **Leave Lunch Crew** with the existing leave confirm, plus "Your scores stay yours and still show in your other groups."
- Right after creating a group, the page stays as today ("Lunch Crew is ready!" with the invite only).

### Profile (frame A4)

- The profile is only about you: your name, Posting, and Account.
- Under **My groups**, each row is one button that opens that group's **Group settings**, with the same words on the right. The "Invite" and "Leave" links go: Leave moves to the bottom of Group settings, so each row does one thing. **+ Create or join a group** stays.

## Words used everywhere

| Thing                  | Name                     | Replaces                                     |
| ---------------------- | ------------------------ | -------------------------------------------- |
| The group page         | Group settings           | "People and invite", "Invite to …", "Invite" |
| The switch sheet       | Your groups              | the dropdown menu                            |
| The current group mark | Showing now              | ", current"                                  |
| Making or joining one  | + Create or join a group | (same)                                       |
| Your page              | Profile                  | (same)                                       |

All are in sentence case, with no capitals-only labels and no arrows on buttons. The chevron by the group name is an icon, not part of the words.

## Accessibility

- Every tap target is at least 44px: the name is 48px, "Group settings" is 44px, the sheet rows are 60px, and "+ Create or join a group" is 52px.
- The sheet is `role="dialog"` with a heading and traps focus while it's open. The name button has `aria-haspopup="dialog"` and `aria-expanded`.
- The current group shows a bar, a tick and the words "Showing now", so it never relies on colour.
- Contrast uses existing tokens: ink `#34495e` on white is about 9:1, muted `#5a6472` on white about 6:1, and dark-mode ink `#b8c8da` on `#1c2026` about 10:1.
- Group names are rendered as text, never HTML.

## Build notes (for whichever is picked)

- `GroupSwitcher.tsx`: drop `onOpenGroupPage` and the "People and invite" row, and make every row only call `onSelect` (the current one just closes). The `<details>` dropdown stays.
- `GroupGrid.tsx`: add the Group settings button on the count line, wired to the existing `onInvite` (worth renaming to `onOpenGroupSettings`).
- `Invite.tsx`: rename it to `GroupSettings`, retitle it, and add the Games list and Leave. `App.tsx`'s view was renamed from `'invite'` to `'group-settings'`.
- `Profile.tsx`: make the group rows open group settings, and move Leave onto that page.

## Decisions (answered 2026-12-18)

1. Layout: A.
2. The group page and its button are called "Group settings", with a gear.
3. The group list stays a dropdown under the name (not a sheet).
4. The profile button stays the "M" tile.
5. Leave moves from the profile to the bottom of Group settings.
