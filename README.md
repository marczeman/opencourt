# Open Court

A standalone, mobile-first pickleball doubles open-play app. No club branding, subscriptions, payment integrations, player accounts, or external service keys.

## What's included

- Editable session names default to “Open play · 19 Nov 2026” using the host device’s current local date. Existing session names remain unchanged.
- Host setup with 1–8 courts, a roster, 11/15/21-point or timed scoring (one-point wins accepted), and an optional deterministic seed.
- Six-character join codes, locally rendered QR codes, anonymous viewing and score entry, and separate one-use co-host invitations.
- Fair court allocation first, then skill grouping, team balancing and partner/opponent variety.
- Late arrivals, breaks and departures. Changes to availability take effect in the next round; existing assignments remain visible.
- Shared current-round score entry, validation when a host advances, historical corrections and an activity record.
- Live views that automatically synchronise every three seconds while visible. Connection status is shown, with immediate refresh on focus or reconnection. Ended sessions continue syncing leaderboard visibility.
- Session summaries, history, CSV export, modest internal skill adjustments, and a local sample session.
- Auto Skill Match with required scoring, Jumble Doubles with optional scoring, and leaderboards with full, top-half, top-N, host-only or completely-off settings.

## Americano and Mexicano

**Americano** creates a printable schedule in advance. With a stable roster and enough courts for everyone to play, each player partners everyone else once over N - 1 rounds for N players. When rests are needed, the scheduler shares court time first and minimises repeated partnerships.

**Mexicano** starts with a random draw. After scheduling fair rests, the app groups the remaining players by total points in fours. Within each group, first and third play second and fourth. Corrections update standings and influence future draws without changing any round already started.

Both formats default to 16 rallies with four serves per player. Enter one team's score and the other fills automatically. Draws are allowed. Alternatively, choose **First to 15**, where 15–14 wins. The host can change the points per scheduled rest before starting. Scoring and rest awards are locked from round one.

Each partner receives their team's points. Scheduled rests earn the configured award once all games in a round are confirmed or void and at least one result counts. With the default rules, a 10–6 result gives the five players 10, 10, 9 (rest), 6 and 6. Breaks, absences and entirely voided rounds earn nothing. Equal totals share a rank.

## Balanced Jumble

Choose Jumble doubles and then Balanced Jumble. Enter optional numeric seeds as `Name, 3.5` (1–6). Missing estimates use the mean. Set the maximum planned round count, normally 12 for two hours. Adjust this in Settings or end early. Classic Jumble and Americano offer a fixed plan and PDF export. The host-only report is in Results.

The server fixes playing time first using the regular credit rotation. It fits confirmed score margins to a ridge model centred on initial estimates. Seed units correspond to four margin points. This is a heuristic, not a calibrated rating. The host rating scale is centred on 3.0. A deterministic annealer swaps players inside future rounds, comparing predicted chances to random assignments, average partner and opponent strength, repeats and lopsided games. It weighs the last three possible stopping points 25/50/25. It never changes a published assignment or uses actual standings. Only the host report shows the private draft for the next round. Advancing validates scores and recomputes the plan.

The engine in `src/engine/balanced.ts` uses exact random expectations through 24 players and deterministic sampling above that. Its iteration budget scales down for big schedules. Run `pnpm exec tsx scripts/simulate-balanced.ts 6 3000` for six seeds per scenario and 3,000 iterations, optionally followed by `--json`. Compare adaptive with the original weights, static optimisation, random and greedy grouping. The simulation uses synthetic rally scores, with checkpoints after rounds 9–11. Gap metrics use latent strength and the heuristic logistic model, not observed wins. Rankings are always computed by the app's leaderboard. The default settings increase regularisation and repeat penalties after testing. Real session data may give different results.

## Final podium

Open **Display** on the venue screen. After ending a scored session, a host or co-host can choose **Results → Reveal podium**. A disabled leaderboard or a session without confirmed results has no reveal.

Before starting, set **Motion** and **Sound** on the venue display itself. Motion follows the device's reduced-motion preference until you change it. The browser remembers that choice. Sound starts off each time the page loads. Tap **Sound off** to enable the drumroll, applause and first-place fanfare. The display synthesises these locally using Web Audio. Each screen has its own settings, and either effect can be used independently.

Choose **Advance manually** for prize presentations. **Start reveal** opens the podium with every place covered. Tap the button for each place in Results when ready. Each award stays on screen until the next tap, even after refreshing. Automatic mode reveals third, second and first a few seconds apart. Shared ranks stay together and skipped places are omitted.

**Show leaderboard alongside podium** shows the remaining standings to anyone with the display link, including places normally hidden by top limits or host-only visibility. Turn it off for a full-screen podium. Configured bottom blur stays in effect on the side panel unless you select **Unblur bottom**. A tie at the cutoff stays together. Podium places are always eligible for the reveal. The player Results tab keeps its own settings.

Choose **Replay reveal** to review the options and restart or **End reveal** to restore the usual display. Changing leaderboard visibility or correcting a score also ends the reveal.

## Public leaderboard details

Choose **Full leaderboard with blur** in setup, Results or Settings to hide the first and last rows on both player screens and the public court display. Each end defaults to three. Set either end to zero to leave it visible. In an existing session, use **Apply blur** to save both counts together. Choosing **Full leaderboard** reveals all positions. Hosts and co-hosts retain their own full standings. The server withholds hidden leaderboard entries, including complete tied groups at the boundaries. Overlapping ranges hide the entire board. Individual game results and match histories remain available, so players can still calculate standings themselves.


Hosts and co-hosts can choose whether the participant leaderboard and court display show win–loss records. Records default to visible and include draws for timed matches. Estimated strength is opt-in for Top N, top half, full and blurred boards in scored Jumble and Auto Skill Match. Changing visibility resets the checkbox. The server filters tied groups and the rank cutoff before attaching estimates. The public roster and court-time table remain free of estimates. Hosts retain full records. These presentation settings do not affect rankings or hide individual match scores.

## Courtside display and corrections

Open **Display** from a session or use **Invite → Copy display link** to open it on a separate tablet. Hosts and co-hosts can switch **Show leaderboard on court display** off or on in Results or Settings, including during play and after the last round. This leaves the player Results tab unchanged. The display defaults to the participant leaderboard and never shows host-only standings. The read-only page at `/?display=CODE` refreshes every three seconds and shows the public leaderboard alongside the courts. Use a non-host browser on an unattended device. Full screen hides browser controls but does not lock the device.

The server filters standings for the display even when the browser has host access. Hidden or disabled standings leave the whole screen for court assignments. Long tables rotate automatically every ten seconds. In the Results tab, each pair has its own score line. A tick marks the higher score, with saved scores distinguished from final results.

Hosts and co-hosts can use the pencil next to a player in **Players** or update the session name in **Session settings**, even after play ends. Renaming preserves player IDs, court assignments, game history and access rights. Session titles allow 80 characters and player names allow 32.

## Shared access and co-hosts

The general session link opens immediately without a name or registration. Everyone can inspect current and previous rounds, view future Classic Jumble and Americano rounds, and enter or correct any current game score. Only hosts/co-hosts manage the roster, settings and round advancement. Clicking **Validate & next** validates saved scores and locks that round against viewer changes. Ending also validates the final round.

The host enters a public organiser name when creating a session. Host names do not add players: everyone who is playing, including organisers, belongs in the normal roster. The compact **Hosts** panel appears on every session tab and shows the host and accepted co-hosts, with an explanation that they can help, manage players and advance rounds. Organisers can edit their own display name there.

The owner uses **Hosts → Invite co-host** to create a private one-use invitation, independently of the roster. The recipient enters their name and explicitly accepts before gaining full session management and historical result correction. Only the owner can replace/cancel pending invitations or remove a co-host's access. Pending invitations are not shown to other viewers. Co-hosts cannot delegate further or obtain owner recovery access.

Existing roster-linked co-hosts are migrated to separate organiser records, retaining their names and authority. Explicit unused co-host links still work and ask for a name; old ordinary player links never gain admin rights. Existing players and match history remain intact. Legacy hosts inherit their linked player name where available; otherwise the Hosts panel prompts them to add a name. These fields are stored in the existing session JSON, so no SQL schema migration is needed.

Historical corrections change standings and derived current estimates, without changing any later match allocation or saved result. They can influence newly generated Auto Skill Match rounds. Stale edits and competing advances are rejected rather than overwriting another device's work.

## Play modes

Auto Skill Match retains the original fair-time-first, skill-grouped, balanced-team scheduling. Each round is generated when the host starts it. Jumble Doubles ignores skill and keeps court-time selection first, then uses seeded search to minimise repeated partners and opponents. Its entire 1–50-round plan is generated on a cloned player state; future games never inflate actual play/rest counts. Everyone can see future rounds in the Rounds tab. Starting a round consumes its stored assignments atomically.

Roster, availability, court-count and session-option changes rebuild only unstarted rounds. Current and past assignments stay intact. Jumble results do not change future pairings. Play mode can be changed only before the first round. Existing sessions default to Auto Skill Match with scoring on; new Jumble sessions default to scores and leaderboard off. Auto Skill Match always requires scores. Jumble allows scores on or off; each started round retains its own setting. Legacy mode values are upgraded on read, while already-started unscored rounds retain their original policy. Unscored games become `completed` when the host advances or ends; they have no invented score, win or rating change. Scored rounds require a valid saved score or a host void for each game. Advancing or ending validates all pending scores atomically before calculating future skill-based assignments.

## Leaderboard

Scored Jumble ranks by win percentage, then average point difference per game. New Auto Skill Match sessions default to estimated strength rounded to two decimals, using the same two criteria to break ties. Hosts can still choose win percentage. Existing sessions retain their original setting. Estimated strength ranking starts everyone at 3.0, including late arrivals. Initial estimates entered under this ranking are ignored. Switching from win percentage replays confirmed results from 3.0 and can change future pairings. Switching back restores earlier starting estimates and replays the same results. Previous assignments and scores remain intact. Public strength numbers require explicit sharing. Only confirmed games count. Timed draws count as games but not wins. Pending/disputed/voided matches, rests and breaks do not affect standings. Unplayed players are unranked. Exact ties share a competition rank (1, 1, 3); calculations use integer cross-products before display rounding. The scheduling fairness algorithm is unchanged.

Auto Skill Match can open with 1–50 mixed rounds. Choose the count before starting. The opening uses the Classic Jumble draw with the usual rest allocation. Every confirmed score updates the session rating from the first round. The next draw after the opening groups players by strength. With no mixed opening, skill matching starts immediately.

After play, Results → Share results previews a WhatsApp message with a public results link. Players can only share visible places. Hosts may explicitly include hidden podium places in the message without changing the public board. Export CSV includes court time and individual match scores. Host exports also include private estimates for modes that use them.

When a leaderboard is enabled, hosts and co-hosts see all standings. Auto Skill Match sessions default to top half; Jumble sessions default to off; existing sessions without this setting remain hidden from players. Top half rounds the ranked-player count up and excludes any tied group that crosses halfway, so it never reveals the lower half or arbitrarily splits a tie. Top N adds a host-selected cap of 1–200 ranked players, with the same rule against splitting tied groups at the cutoff. Player leaderboards explicitly explain whether top half or top N is shown, and explain why ties can result in fewer rows. Hosts can change visibility in Results or Settings, even after the session ends; apply an edited N using “Apply limit”. Off hides the board from everyone. Turning score recording off also turns the leaderboard off. The API returns only permitted leaderboard rows; the UI and CSV use that filtered response. Match results and histories remain visible and could be used to calculate standings independently: this setting controls the displayed leaderboard, not secrecy of game results.

Strength estimates and movements are management-only: hosts and co-hosts see them, while ordinary viewers see court-time counts and match results. Initial/current estimates are omitted from viewer API responses, mobile and desktop summaries, player/court cards, and CSV exports. Scheduling still uses the private server-side estimates.

The setting is stored in the existing versioned session JSON, so no database schema migration is required. Ranking and visibility tests cover unequal game counts, draws, ties at the cutoff, corrections, voids, legacy sessions, host-only changes and concurrent writes.

## Free implementation and architecture

The supplied specification suggested Supabase. This implementation instead uses Sites' built-in Cloudflare D1 database and a server Worker so the deployed app needs no separate Supabase account, paid service, billing configuration or API key. It uses React, TypeScript, Vite and Tailwind CSS. Data is persisted server-side, not in browser storage.

The equivalent of database RLS is enforced at the only access boundary: the server API. The database is never exposed to browsers. Authentication and authorisation are documented in `SECURITY.md`.

Automatic synchronisation uses three-second polling, not Supabase Realtime or WebSockets. This keeps the MVP self-contained and requires no external realtime provider. Connectivity is required to save changes. The app does not promise unlimited hosting capacity; platform usage limits still apply. No paid subscriptions or resources have been provisioned for this app.

The full collaborative app needs its Worker and D1 database. A static-only host can serve the client, but cannot provide secure shared sessions on its own.

## Run locally

Requirements: Node.js 24+ (for built-in SQLite), pnpm 11.25.0.

```sh
pnpm install
pnpm dev
```

Open `http://127.0.0.1:5173`. Vite serves the React app and proxies `/api` to the local backend on port 5174. Development binds to loopback only. The first start applies checked-in migrations to `.local/open-court.sqlite`; later starts retain sessions. Use separate browser profiles/devices for different identities. Tabs within one browser share the same identity by design.

On Windows, background launchers should use hidden windows. The normal `pnpm dev` command can run in a terminal; stop it with Ctrl+C.

## Verify

```sh
pnpm test
pnpm typecheck
pnpm simulate 17 3 20 example-seed
pnpm build
```

Tests cover 8,880 fixed-roster rounds (all 4–40 player counts, all 1–8 court counts, 30 rounds per case), deterministic selection, balanced teams, partner rotation, changing availability and courts, score validity and rating recalculation. API tests use the real request handlers and an in-memory SQLite adapter with actual conditional updates. They cover identities, cross-site protections, anonymous viewer restrictions, manager-only actions, co-host grants and revocations, owner recovery, concurrent round starts and score edits, and historical corrections without changes to later games.

The local SQLite adapter exercises the same SQL and atomic revision checks as D1. Hosted infrastructure still needs a deployment smoke check; local tests are not a proof of Cloudflare's operational availability.

## Deploy with Sites

Classic Jumble and Americano have an **Export PDF** button in Round Plan. It downloads a single A4 sheet containing every available played, current and future round, a numbered roster, compact court pairings, resting players and a public session QR. Numbers follow roster order and remain unchanged when players take breaks or leave. The export never recalculates pairings or includes skill estimates, host credentials or private invitation links. Its snapshot notice explains that future rounds may change. The layout selects portrait or landscape and scales down for large plans. PDF generation runs locally in the browser, with no paid service or upload; the PDF and QR libraries load only when Export PDF is pressed.

The existing project is declared in `.openai/hosting.json`. Keep its `project_id` unchanged for updates. `d1: "DB"` asks Sites to provision and bind the database. No runtime secrets are needed.

1. Run tests and type checking.
2. Build using the Sites `build-site.mjs` helper (or `pnpm build` standalone).
3. Synchronise source and package using Sites' `site-workflow.mjs` helper, supplying credentials on hidden stdin, never in files or command arguments.
4. Save the resulting pushed commit and archive, then deploy that saved version. Sites applies the checked-in Drizzle migrations before publishing the Worker.
5. To allow players to join without a ChatGPT account, the Site must permit public visitors. Anyone with a session code can view all rounds and enter current scores. Host/co-host access uses separate private identities and invitation/recovery secrets.

The build emits `dist/server/index.js`, a self-contained Worker with the client assets embedded, and `dist/.openai/hosting.json`. The packaging helper includes `drizzle/` under the artifact's metadata directory. Keep `dist/`, `.local/`, credentials and runtime caches out of source control.

For a separately managed Cloudflare deployment, bind a D1 database as `DB`, apply the `drizzle/*.sql` migrations in journal order, and deploy the generated Worker with a current compatibility date. This route needs your own Cloudflare account and remains subject to its free-tier limits. No external account is required for the supplied Sites deployment.

## Schema changes

Edit `db/schema.ts`, then run `pnpm db:generate`. Review the generated SQL and metadata and commit both. Existing applied migrations are immutable; create a new migration for subsequent changes. Do not create/alter tables during hosted requests. The local development adapter applies migrations once and records their names.

## Scheduling model

`src/engine/scheduler.ts` is independent of React, HTTP and storage.

For each eligible round, a player earns an expected opportunity of `allocated seats / ready players`. An actual assignment costs one opportunity. Selection orders accumulated opportunity credit, consecutive rests, last round played, waiting time and a seeded tie-break. Skills are not read until the entire playing group is selected. For a fixed roster, allocated game counts differ by at most one. If at least half the roster can play, no player rests for two consecutive rounds under the fixed-roster model.

New arrivals start with zero credit and only accrue eligible opportunities after joining. Breaks and departures do not accrue games, rests or credit. Returning players retain their previously earned credit; consecutive-rest streaks reset when becoming available again. No incumbent is made to equalise lifetime game totals with a late arrival.

Selected players are sorted by skill and divided into adjacent groups of four, minimising total within-group squared skill spread in one dimension. The engine enumerates all three doubles partnerships per group, minimises team imbalance first and uses recorded partner/opponent repeats next. Equal choices use seeded randomness. Diversity is a lower priority, so a clearly better-balanced team can recur. This is a deterministic grouping heuristic, not an exhaustive global search over all history-aware partitions.

Confirmed results replay chronologically from starting estimates. New Auto Skill Match rounds use team mean strength with an Elo divisor of 0.9. The update multiplies outcome minus expectation by a step tapering from 0.20 to 0.12 over the four players’ first ten confirmed games on average. The margin multiplier is 0.8 plus 0.4 times the score gap divided by the higher score (zero gap for 0–0). Both partners receive the same adjustment, bounded to 1.0–6.0. Older rounds and standard Jumble keep divisor 1.5 and fixed step 0.08. Corrections re-run this calculation, so they cannot apply changes twice. Estimates are internal and are not official DUPR ratings.

“Played” in the UI means allocated playing opportunities. A voided match retains its allocation for fairness but contributes no rating adjustment. The session summary explains this distinction.

## Operational boundaries

- Up to 200 roster entries, 8 courts and 300 rounds per session; exhaustive fixed-roster tests cover 4–40 players.
- Up to 20 sessions per anonymous identity per day. This is a basic abuse limit, not a comprehensive anti-bot service.
- Hosts maintain the playing roster. Ordinary viewers need no individual player identity; opening the link does not add them to the roster. Organiser roles are separate from the roster; names identify who to ask for help, and private device identities determine permissions. Up to 20 co-hosts or pending invitations per session.
- A host recovery link grants full host access. Save it privately. Recovery moves host authority to the recovering device; the old device's host role is removed.
- Clearing browser cookies loses privileged device access. The owner can recover using the private recovery link, or revoke/reissue a co-host invitation for a new device.
- Sessions have no automatic expiry or public directory. Anyone with the code can inspect an active or ended session, including its roster and results. Do not use sensitive information as a display name.
- Ended sessions are read-only for viewers. Hosts and co-hosts can correct results and adjust leaderboard visibility. There is no session reopening or deletion flow.

## Source map

`src/engine/` — scheduling, domain rules and serialisable types.  
`server/api.ts` — anonymous identities, authorisation, input validation and atomic D1 writes.  
`server/local-db.mjs` — local SQLite adapter.  
`src/main.tsx`, `src/styles.css` — responsive UI and QR codes.  
`db/`, `drizzle/` — schema and migrations.  
`tests/` — fairness simulations and API security/concurrency tests.  
`scripts/` — development server, Worker bundling and simulation CLI.
