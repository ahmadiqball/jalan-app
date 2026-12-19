# Papan ide (trip idea board) — module design

Status: **draft, nothing built** (2026-12-18). Open decisions for the owner are in §10.
Sister module: [transport-finder.md](transport-finder.md).

## 1. What it is for

Before a trip, everyone finds things: a TikTok of a beach, an Instagram café, a speedboat captain's
number. Dropped in the group chat, they sink under other messages or feel like spam. The idea board is
one place per trip where anyone in the group can:

1. save a link or a plain note ("speedboat 150rb, berangkat jam 8"),
2. watch the video without leaving Kelana,
3. add notes and vote,
4. move the winners into the plan.

Step 4 is what makes this more than a list of bookmarks.

**Not in v1:** star ratings, threaded replies, uploads, push notifications, reading places or prices
out of videos automatically, ideas outside a trip, downloading or re-hosting videos.

## 2. How it looks and works

A new trip tab, **Ide**, right after Ringkasan. It is the ninth tab; the tab row already scrolls sideways.

**Adding.** One box: "Tempel link atau tulis ide". Paste or type, then:

| Field | Rule |
|---|---|
| Judul | Required, ≤ 120. Filled in for YouTube; the person types it for the rest (why: §4). |
| Jenis | Tempat, Makan, Transport, Penginapan, Tips. Default Tempat. |
| Link | Optional. Without one the idea is a plain note. |
| Catatan | Optional, ≤ 1000. Becomes the first note. |
| Transport only | Dari, Ke, perkiraan biaya per orang, kontak. All optional. |

**Card.** Title, type, where it comes from (TikTok, Instagram, YouTube, website), who added it, the
newest note, votes **with names**. In a group of five, "Rina dan Dimas mau" says more than "+2".

**Opening.** Tapping a card opens a dialog: the player on top, then notes, votes and actions. Nothing is
loaded from TikTok, Instagram or YouTube until the card is opened, so the board stays fast and those
sites don't see people who are only scrolling. "Buka di TikTok" is always there, because an embed can
fail (§4).

**Voting.** 👍 Mau / 👎 Kurang. Tap again to undo. One vote per person; nobody votes for someone else.

**Order.** Most 👍 minus 👎 first, then newest. Filters by type, plus "Belum kamu pilih" (ideas you
haven't voted on), the quickest way to catch up.

**Moving into the plan.** "Masukkan ke rencana" → pick a day and time → creates a normal activity:

| Idea type | Activity category |
|---|---|
| Transport | `Transport`, with Dari and Ke; it then appears in the Transportasi tab by itself |
| Others | the matching category, changeable in the same step |

Cost is saved as *per person × people on that day*, because an activity's cost is the group total.
The card then shows "Sudah di Hari 2". It stays on the board with its notes.

Notes and contact are **not** copied: activities are visible on the public share page, the board isn't.
The activity links back to the idea for members.

## 3. Who can do what

| | View-only member | Editor | Owner |
|---|---|---|---|
| See the board | yes | yes | yes |
| Add ideas, notes, votes | **yes** | yes | yes |
| Edit or delete own idea and notes | yes | yes | yes |
| Delete anyone's idea or note | – | yes | yes |
| Move into the plan | – | yes | yes |

View-only members take part on purpose: the board is where the group talks, and they can already answer
"Kamu ikut?" the same way. Members without an account appear nowhere on the board; they can't sign in.

If the owner's plan has ended or the trip is over its limit, the board is read-only like the rest of
the trip.

## 4. Links: what each site really allows

Checked 2026-12-18 by calling each service.

| Site | Plays in Kelana | Title | Picture |
|---|---|---|---|
| YouTube | yes, `youtube-nocookie.com/embed/<id>` | yes, from public oEmbed | yes |
| TikTok | yes, `tiktok.com/player/v1/<id>` | **no**: oEmbed returned only the player | **no** |
| Instagram | yes for public posts, `instagram.com/p/<code>/embed` (frame headers allow it; still to be seen in a real browser) | **no** | **no** |
| Anything else | no, opens in a new tab | typed by the person | none |

What follows from that:

- **The person writes the title.** "Pantai yang airnya hijau" is also more useful than a caption full of
  hashtags. TikTok and Instagram cards use a drawn placeholder in the site's colour.
- **We don't collect previews from Instagram.** Meta opened its oEmbed without a token on 2026-06-15,
  but it returns no title or picture, and its terms forbid storing or extracting what it returns. We only
  build the embed address from the post's own code.
- **We don't scrape TikTok's page either.** Its preview picture is a signed address, so it shouldn't be
  relied on to keep working.
- Private, deleted, age-limited or embed-disabled posts show the site's own error inside the player.
  We can't detect that reliably, hence the permanent "Buka di …" button.

**Short links.** Phones share `vt.tiktok.com/…` or `vm.tiktok.com/…`, which hide the video id. The server
follows them to find it. Because the server is opening an address someone typed:

- only `https` and only a fixed list of short-link hosts;
- at most 3 hops, and every hop must stay on that site's own hosts;
- 5-second limit, body never read, no cookies sent;
- if it fails, the idea is still saved as a plain link.

Only `http` and `https` links are accepted (never `javascript:`). The embed address is **built by us**
from a checked id; HTML from another site is never inserted into the page. Tracking parameters
(`utm_*`, `igsh`, `_t`, `_r`) are removed.

**Duplicates.** Links are compared after clean-up. A second paste of the same video opens the existing
idea: "Sudah ditambahkan Rina".

## 5. Getting a link in from a phone

- **Everyone:** copy the link, open the board, tap the box, paste.
- **Android, with Kelana installed:** Kelana can appear in the share menu. Kelana is already installable;
  this needs a `share_target` entry in the manifest and a small page, `/simpan-ide`.
- **iPhone:** Safari doesn't support this for web apps, so it stays copy and paste.

`/simpan-ide` asks which trip (nearest upcoming one preselected) and shows the same form. Two traps:

- TikTok and others often put the address inside `text`, not `url`, so look for a link in both.
- The sign-in guard sends people to `/masuk` **without remembering the page**, which would lose the link.
  The page must be public, and send signed-out people on with `next`. The promo links had this exact bug.

## 6. Data

**Own tables, not inside the trip document.** The trip is one JSON document, which would be less work,
but:

- saving the document needs edit rights, so view-only members couldn't add or vote;
- `GET /api/share/:id` returns the whole document publicly, so phone numbers and notes would leak to
  anyone with the link;
- copying a trip copies the document, so the board would come along;
- every vote would make other people's unsaved edits stale and force a merge.

The cost: the board needs a connection. Offline it shows the last loaded copy, read-only.

Migration `0014_trip_ideas.sql` (after 0013). RLS on, no policies, server-only, like every other table.

**trip_ideas**
| column | notes |
|---|---|
| id | text PK, made by the browser, so a retry can't add it twice |
| trip_id | → trips, on delete cascade |
| kind | tempat, makan, transport, penginapan, tips |
| title | 1–120 |
| url, url_key | cleaned link; key for duplicates. Unique on (trip_id, url_key) where not null |
| provider, embed_id | youtube, tiktok, instagram, or null |
| thumb_url | YouTube only |
| details | jsonb, transport only: from, to, cost_per_person, contact |
| author_id, author_email, author_name | who added it; name is kept for after they leave |
| created_at, updated_at | |

**trip_idea_notes**: id, idea_id (cascade), author_id, author_email, author_name, body 1–1000, created_at, updated_at.

**trip_idea_votes**: idea_id (cascade), user_id, email, value (1 or −1). PK (idea_id, user_id).

- Names are matched to trip members by **email**, the same rule the trip uses for access. Someone removed
  and invited again keeps their vote. Emails never leave the server; the API returns member ids.
- Votes from people no longer in the trip are not counted. Their ideas and notes stay, with the saved name.
- "Already in the plan" is **not stored here**. The activity gets an `ideaId`, and the board looks for it.
  Delete the activity and the idea is free again, with nothing to keep in sync. `cloneTrip` must drop `ideaId`.

## 7. API

Every route loads the trip, then checks `roleFor`. Not a member → 404, as elsewhere. Writes also check
the plan lock. The idea must belong to the trip in the address.

| Route | Does |
|---|---|
| `GET /api/trips/:id/ideas` | whole board: ideas, notes, votes, as member ids |
| `POST /api/trips/:id/ideas` | add; a duplicate link returns 409 with the existing id |
| `PATCH`, `DELETE /api/trips/:id/ideas/:ideaId` | edit own; delete own, or any as editor |
| `PUT /api/trips/:id/ideas/:ideaId/vote` | `{ value: 1, -1 or 0 }`, 0 removes |
| `POST …/notes`, `PATCH` and `DELETE …/notes/:noteId` | same rule as ideas |
| `POST /api/ideas/resolve` | signed in: link → site, video id, YouTube title |

Moving into the plan has no route: it is a normal trip edit by an editor.

Limits: 200 ideas per trip, 100 notes per idea, checked on the server.

Refresh: on opening the tab, on focus and every minute while visible, the same rhythm as trips. Votes
and notes show immediately and roll back with a message if saving fails.

## 8. Edge cases

| Case | What happens |
|---|---|
| Trip was just created and isn't on the server yet | Add button waits for the first save |
| Two people add the same link at once | Unique index; the second is taken to the first one's idea |
| Someone deletes an idea you have open | Dialog closes: "Ide ini sudah dihapus" |
| Two people move the same idea into the plan | Allowed (a place can be visited twice); card lists both days |
| Trip deleted | Board goes with it |
| Trip dates pass | Board stays; useful for the next trip |
| TikTok photo post, or a profile link | Saved as a plain link, opens in a new tab |
| Pasted text with words and a link | Link goes to Link, the words to Catatan |

## 9. Build order and tests

1. **Core:** migration, API, tab, add, notes, votes, YouTube/TikTok/Instagram player, duplicates.
2. **Into the plan:** day picker, activity with `ideaId`, "Sudah di Hari N".
3. **Share menu on Android:** manifest entry and `/simpan-ide`.

Steps 1 and 2 belong in the first release; step 3 can follow.

Before building: 2–3 visual samples of the board (pinned cards or a list), on phone first.

Tests: link reading for every address shape (full, short, mobile, with tracking, text around it);
short-link rules (other hosts and extra hops refused); role rules per route; the public share response
contains no ideas; SQL in PGlite; end-to-end for add → vote → move into the plan, on a phone width.
By hand, on a real phone: one public video per site.

## 10. Decisions for the owner

1. **Can view-only members add and vote?** Suggested: yes.
2. **Is it part of every plan?** Suggested: yes. It is how friends get pulled into a trip.
3. **Are votes shown with names?** Suggested: yes.

## 11. Sources

- Meta, tokenless oEmbed, 2026-06-15: https://developers.facebook.com/blog/post/2026/06/15/tokenless-access-to-meta-oembed-apis/
- Instagram oEmbed limits on use: https://developers.facebook.com/docs/instagram-platform/oembed
- Share target support: https://caniuse.com/mdn-manifests_webapp_share_target and https://bugs.webkit.org/show_bug.cgi?id=194593
