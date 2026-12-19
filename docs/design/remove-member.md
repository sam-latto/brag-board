# Remove someone from a group

Status: **Confirmed 2026-12-18** (see `decisions.md`): a group page with people and invite (since 2026-12-18 it's the Group settings page, opened from its own button: see `group-nav.md`), a confirm sheet, scores leave the board, removed people kept out unless let back in, and no note to the removed person.

Mockup: `mockups/remove-member.html` (12 frames, Tally in Slate blue, light and dark).

The person who started a group (`groups.created_by`) can take someone out of it. Nobody can remove the person who started it, and they can't remove themselves this way (they use Leave in the Profile, as today).

The sample story: Leo got a new phone, which made a new account, so Lunch Crew has two "Leo" columns. Maya started the group and removes the old one. This is likely to be the most common reason, since accounts live on one phone. Others: someone who moved on, or a stranger who got hold of the link.

## Who started the group (Proposed, all options)

Today nothing shows this. It's shown to everyone, so people know who to ask:

- The line under the group name on the grid: "6 people, started by Maya" ("started by you" for Maya). Frames 3, 9, 10.
- In the people list, "Started the group" under that person's name. Frames 1, 2.
- Everyone else's list has no Remove buttons and ends with "Only Maya, who started Lunch Crew, can remove people." Frame 2.

## Where removing lives (Proposed, 3 options)

- **A. A People list on the Invite screen** (frames 1, 2). The screen the group menu and Profile already open gets a "People, 6 in Lunch Crew" list under the code. Each row: name, then "Joined Nov 30. Last posted Dec 9." in small text, and for the starter a **Remove** text button (44px tall, plain, like Leave). No new screen and no new menu row. Everyone gets to see who's in the group, which today only the grid's column heads show. The weak spot is that "Invite" is not where you'd first look to remove someone. The menu row could be renamed "Invite and people" to fix that.
- **B. A People screen of its own** (frames 3, 4). A new "People in Lunch Crew" row in the group menu, above the invite row. The screen has the same list, plus an invite link at the bottom. Easiest to find, but it's one more screen and one more menu row.
- **C. From the Profile** (frame 5). Groups you started get a third link, **People**, beside Invite and Leave, opening the frame 4 list. Nothing changes on the grid, but it's tucked away, and the group row gets crowded.

**Recommended: A.** It's the smallest change and puts "who's in" next to "invite more".

### Telling people with the same name apart

Names don't have to be unique, so every row (and the confirm step) adds when they joined and when they last posted. The Remove button's label for screen readers includes that too ("Remove Leo, joined Nov 30"). The list is in order of joining, starter first.

## Confirming (Proposed, 2 options)

- **Sheet** (frame 6, Recommended). "Remove Leo?", then "The Leo who joined Nov 30 and last posted Dec 9." and three plain lines: Leo stops seeing Lunch Crew; Leo's scores leave its board, today and past days, and his other groups aren't affected; Leo can't rejoin with the link unless you let him back in. An optional tick: **Also make a new invite link** ("The old link and code stop working for anyone who hasn't joined yet. Everyone in the group stays in."). Buttons: **Remove Leo** (outlined in the fail colour, 56px) and **Keep Leo**. It has room to explain, which matters because removing someone else is weightier than leaving yourself.
- **In the row** (frame 7). Like Leave on the Profile today: the row gets a grey band, "Remove Leo? Their scores leave this board, and they can't rejoin with the link.", with **Yes, remove** (fail colour) and **Keep**. Quicker and consistent with Leave, but there's no room for the new-link tick.

The destructive button always names the person and the action, so colour is never the only signal.

## After removing (frame 8)

- A note at the top: "**Leo was removed.** Their scores no longer show in Lunch Crew." (`role="status"`).
- If removed people are kept out: a **Removed** section with "Leo, removed today. Joined Nov 30." and **Let back in**. Letting back in doesn't add them; it only lets the link work for them again.
- If the new-link tick was used, the link and code on this screen are already the new ones.

## The removed person's scores (Proposed)

- **Recommended: they leave the group's board, today and past days** (frame 9). This is what happens anyway, because posts belong to the person. Places are worked out again without them. Their scores stay in their other groups.
- **Kept for days before they were removed** (frame 12): a grey "Leo (removed)" column on past days only. Extra work, and it shows someone who isn't in the group.

## What everyone else sees (frame 9)

Nothing but the change: the column is gone, the count under the group name drops. No message.

## Rejoining with the link or code (Proposed, 3 options)

- **Kept out, starter can let them back in** (frames 6, 8, 11). Opening the link shows "You can't rejoin this group. You were removed from Book Club, so this invite doesn't work for you. If that was a mistake, ask Theo, who started the group, to let you back in." Plus the optional new-link tick in the confirm sheet for when the link has spread. Note: because accounts are anonymous, someone determined could make a new account and use the link; the new-link tick is the real lock.
- **They can simply rejoin**: removing is a tidy-up, not a lock. Simplest, and fine for the "old phone" case, but useless against someone unwelcome.
- **Removing always makes a new link and code**: strongest, but anyone with a pending invite has to be sent the new one.

## Telling the removed person (Proposed)

- **A one-time note** (frame 10, Recommended): the next time they open the app, above their next group (or the welcome screen if it was their only group): "**You're no longer in Book Club.** Your scores are still yours and still show in your other groups." with **OK**, which hides it for good. It doesn't say who removed them.
- **Nothing**: the group is just gone from their menu. Less awkward, but it can look like a bug.

## Not in scope, for later

- If the starter leaves, nobody can remove people. Possible later: it passes to the person who's been in longest.
- Removing someone who has never posted, or moving the "started by" role, works the same way and needs no extra screens.

## Accessibility

- Every button is at least 44px tall; the sheet's buttons are 56px and at the bottom.
- The confirm names the person and the action in words. The fail colour is only an extra.
- The "removed" note and the "Leo was removed" note use `role="status"`, so screen readers announce them.
- Contrast uses the existing tokens (`--text`, `--muted`, `--fail` on `--bg`, `--surface`, `--surface-2`), which pass AA in both modes.
- Names are rendered as text, never HTML.
