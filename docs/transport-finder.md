# Cari transport (transport finder) — module design

Status: **draft, nothing built** (2026-12-18). Open decisions for the owner are in §11.
Sister module: [trip-ideas.md](trip-ideas.md).

## 1. What it is for

"How do I get from A to B?" is easy between big cities and hard for remote places, where the answer is a
harbour, a boat that leaves "around 8", and a WhatsApp number. This module answers: **which options
exist, roughly when, how long, how much, and how to book.**

It is a **checked directory, not a live timetable.** Four rules follow:

1. Every option shows when it was last checked.
2. Unknown is shown as unknown. Never a guessed time or price.
3. Booking happens elsewhere; we link to it.
4. Copied into a trip, an option is the group's own. Later changes don't rewrite their plan.

**Not in v1:** seat availability, live prices, booking, delays, city transport, driving directions, and
working out connections automatically (§6).

## 2. How big is it?

| Version | What it needs | Verdict |
|---|---|---|
| Google Maps style: any A to any B, all changes worked out | full, live timetables for every operator | no; that data isn't available to us |
| **Directory: direct options, plus hand-written routes with changes** | a few tables, an admin page, and someone who checks the data | **this design** |
| Free-text notes per destination | nothing new | can't be searched from A to B |

The code is moderate. **The work is keeping the data right**, and it never ends (§8).

## 3. The question about trains: store stops, not pairs

A train Bandung → … → Yogyakarta serves many A→B pairs. Saving each pair is wasteful: 10 stops make 45
pairs, and one changed time means fixing many rows. Saving only the two ends hides the stops between.

Instead: **one row per stop, in order.** 10 stops, 10 rows, all 45 pairs.

> Find every service that stops in A, and later stops in B.

| service | seq | point | minutes from start |
|---|---|---|---|
| Kereta 1 | 1 | A Utama | 0 |
| Kereta 1 | 2 | A Timur | 15 |
| Kereta 1 | 3 | B | 200 |
| Kereta 1 | 4 | C | 420 |

A → C finds it, and so does B → C. C → A doesn't, because the order is wrong; the return train is its
own service. A speedboat, ferry, bus or travel is the same with two rows, so **one model covers
everything**.

**One card per service, not per station pair.** A city with two stations would show the same train twice.
Search works by *area* and groups: "Naik dari A Utama 07.30 atau A Timur 07.45".

## 4. Data

Migration `0015_transport.sql`. RLS on, no policies, server-only.

**transport_areas**: what people search. A city, island or region: id, name, aliases (`Jogja`, `Yogya`),
and an optional `destination_id` linking to Kurasi.

**transport_points**: where you actually board. id, area_id, name, kind (stasiun, terminal, pelabuhan,
bandara, pool, titik jemput), lat, lng, **utc_offset** (7, 8 or 9), note ("pool di belakang SPBU").

**transport_services**
| column | notes |
|---|---|
| mode | kereta, bus, travel, kapal, pesawat. Speedboat and ferry are `kapal`; the name says which |
| name, operator | |
| departures | list of times at the first stop, as minutes after midnight. Train: one. Travel: many. Empty = unknown |
| approximate | true shows "±" before times |
| days | null = every day, else 1–7. Anything stranger goes in `schedule_note` ("tergantung ombak") |
| price_min, price_max, price_note | rupiah per person, full route. Null = unknown |
| booking_url, contact | website; business WhatsApp number (§9) |
| source_url | where the data came from, admin only |
| **checked_at** | when a person last confirmed it. Required to publish |
| valid_until | optional, e.g. a timetable's end date |
| published | |

**transport_stops**: service_id, seq, point_id, offset_min (minutes after leaving the first stop; null =
unknown), can_board, can_alight. PK (service_id, seq). Index (point_id, service_id, seq).

**transport_routes** and **transport_route_steps**: the hand-written routes (§6). A route has from_area,
to_area, title, note, published, checked_at. A step has seq, service_id (optional), text, and minutes to
allow before the next step.

**transport_reports**: what users tell us (§8). service_id or route_id, user_id, kind (changed, gone,
wrong price, missing), text ≤ 500, status (new, done), created_at. One open report per person per option.

## 5. Search

`GET /api/transport/search?from=<area>&to=<area>` returns routes and services. The core query was run in
PGlite on made-up data: both directions, middle stops, two stations in one area, a two-stop ferry, and an
unknown duration all came back right.

```sql
select s.id,
       array_agg(distinct o.point_id) as board_at,
       array_agg(distinct d.point_id) as alight_at,
       min(d.offset_min - o.offset_min) as minutes
from transport_services s
join transport_stops o on o.service_id = s.id and o.can_board
join transport_stops d on d.service_id = s.id and d.can_alight and d.seq > o.seq
join transport_points op on op.id = o.point_id
join transport_points dp on dp.id = d.point_id
where s.published and op.area_id = $1 and dp.area_id = $2
group by s.id
order by minutes nulls last
```

**Times.** Time at a stop = departure + offset, then shifted to that stop's own clock. A ferry from Java to
Bali crosses from WIB to WITA: leaves 07.00 WIB, one hour, arrives 09.00 **WITA**. Past midnight shows
"+1 hari". `days` always means the day it leaves its **first** stop, so a night train boarded after
midnight runs the next day.

**Prices.** We store the full-route price. Boarding or leaving midway shows "harga rute penuh", because
part-route fares differ and we don't know them.

**No result.** Say so, and offer the reverse direction if it exists, the idea board ("Simpan catatanmu
sendiri"), and "Beri tahu kami". Searches with no result are counted per A→B, without who searched, so the
team knows what to fill in next.

## 6. Journeys with changes

Remote places nearly always need them: train, then bus, then ferry. Working them out automatically needs
reliable times for every part, and a missed last boat strands someone for a night.

So v1 uses **hand-written routes**: "Bandung → Karimunjawa", step by step, with waiting time and advice
("menginap di Jepara, kapal berangkat pagi"). They appear above direct options. A step can point at a
service, so its price and times stay current; steps like "ojek ke pelabuhan" are plain text.

If a linked service is unpublished, its step shows "sedang dicek ulang" and admin gets a warning.

Later, perhaps: suggest one change automatically, only where both parts have known times.

## 7. Where people meet it

- **Transportasi tab:** "Cari transport" when adding a journey. From and To come from the form.
- **Kurasi destination page:** "Cara ke sini", when the destination is linked to an area.
- **A public page per pair**, `/transport/bandung-yogyakarta`: useful to anyone, and can be found on Google.
  Cached like Kurasi.

**"Pakai ini"** makes a normal `Transport` activity, so budget and seats already work:

| Activity field | From |
|---|---|
| from, place | boarding and arrival point |
| time, dur | chosen departure; empty if unknown |
| cost | price per person × people on it. A range uses the higher end, and says so |
| note | operator, booking link, contact, "dicek Nov 2026" |
| rides | one one-off ride of the matching kind, with everyone on it. Bus and travel share the existing `travel` kind |
| transportServiceId | only remembers the source, like `guidePlaceId` for Kurasi |

A route with several steps adds one activity per step, after the person confirms the days.

## 8. Keeping it right

**Where data comes from.** I found no official, downloadable KAI timetable. KAI publishes its timetable as
news and through its own booking app. So times are **typed in by the team from published sources**, not
scraped from booking sites.

**Admin page**, "Transport", built like Kurasi's table and drawer:
- areas and points; services with an ordered stop list; routes with steps
- "Buat arah balik": copies a service with stops reversed, as an unpublished draft (times still need checking)
- "Sudah dicek": sets `checked_at` to today in one tap
- CSV import of stops, for trains
- queues: user reports, oldest checked, empty searches

**Freshness shown to people.**
| Last checked | Shown |
|---|---|
| up to 6 months | "Dicek Nov 2026" |
| 6–12 months | "Dicek Feb 2026 · bisa jadi sudah berubah" |
| over 12 months, or past `valid_until` | times and prices hidden; operator and contact stay |

**"Ada yang berubah?"** on every option sends a report. Reports never change data by themselves.

**From the idea board.** A transport idea can offer "Bagikan ke Kelana", which sends route, price and contact
as a report. Only when the person taps it, and only what is shown on that screen. Boards are private, and
admin never reads them.

**Start small.** Pick about five A→B pairs people ask about, fill them well, and note how long each takes.
That number decides how far this can grow, better than any estimate now.

## 9. Edge cases

| Case | What happens |
|---|---|
| Small-boat captain's personal number | Published only with their permission; removed on request |
| Service stops twice in one area | One card, shortest ride shown, all boarding points listed |
| From and To are the same area | Not searchable; "Pilih kota yang berbeda" |
| Loop route (same point first and last) | Allowed; `seq` tells the visits apart |
| Season or weather | `schedule_note`, shown on the card, not hidden in details |
| Holiday prices | `price_note` ("naik saat Lebaran"); no calendar in v1 |
| Deleting a service used in trips | Trips keep their copy; the source link just stops working |
| Deleting a point in use | Refused, with the list of services using it |

## 10. Build order and tests

1. **Data and admin:** migration, admin page, "Buat arah balik", CSV import. Fill the first pairs.
2. **Search and "Pakai ini"** in the Transportasi tab, with freshness labels and reports.
3. **Hand-written routes** with steps.
4. **Public pages** and "Cara ke sini" in Kurasi.

Stop after step 2 and look at what people search for. Before step 2: visual samples of the result cards
(tickets suit the app's look).

Tests: the search in PGlite (both directions, areas, skipped stops, loops, unknown times); time zones,
midnight and running days; freshness limits; "Pakai ini" cost and seats; end-to-end search → use → appears
in Transportasi.

## 11. Decisions for the owner

1. **Who keeps the data right, and which pairs come first?** This decides whether to build it at all.
2. **Free for everyone or part of a plan?** Suggested: search is free and public, so people find Kelana
   through it; "Pakai ini" needs a trip, which already needs a plan.
3. **Flights?** Suggested: leave out of v1. Flight sites do this well and prices change hourly.

## 12. How it fits with the idea board

Build the idea board first. It needs no data from the team, and its Transport ideas already ask for from,
to, price and contact. What groups write there shows which details and which routes matter here.
