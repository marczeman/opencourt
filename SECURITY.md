# Access and consistency policy

The D1 database has a server-only binding. There is no browser database key, public SQL interface or client-chosen administrative flag.

## Anonymous identity and session links

`POST /api/identity` automatically issues a 256-bit anonymous identity in an HttpOnly, SameSite=Lax cookie, with Secure on HTTPS. Only its SHA-256 digest is retained in session records. Opening a session link or entering a code immediately displays the session; no display name, registration or roster membership is required. Opening a link does not add a player to the roster.

Anyone with the code can inspect all rounds and save or correct any current-round score. This is intentionally a shared courtside score sheet: a viewer is not restricted to a specific team. A host or co-host validates saved scores by advancing or ending the round. Anonymous identities are not verified real-world identities.

## Permission matrix

| Operation | Authority |
| --- | --- |
| Read roster, current/future assignments and history | Any device with the session code |
| Save or correct a non-void current game score | Any anonymous device with the code, until advancement or ending |
| Start/advance/end, manage roster/availability/settings | Host or explicitly granted co-host |
| Correct or void earlier results, including after ending | Host or co-host; explanation recorded |
| Change leaderboard visibility | Host or co-host, including after ending |
| Read leaderboard | Managers see all unless off; viewers receive the configured rows or no board |
| Read starting/current strength estimates and movement | Host or co-host only; omitted from viewer responses and exports |
| Create, replace or revoke co-host links/access | Session owner only |
| Claim a co-host link | Possession of its separate 256-bit, explicitly privileged, one-use secret |
| Recover owner access | Possession of the separate owner recovery secret |

Co-hosts are stored as separate organiser records bound to anonymous device identities. The owner's public name is required on creation and never adds a roster player. The owner creates private invitations from Hosts, without choosing a player. Acceptance requires a display name and a valid one-use secret. Creating a replacement invalidates the unused prior link. Claiming consumes the secret and grants manager authority. Revocation removes the organiser record and invalidates its invitation. A browser already managing the session cannot claim another co-host invitation. There are at most 20 co-hosts or pending invitations per session.

All participants can read accepted organiser names and roles; only the owner receives pending invitation IDs. Actor IDs and invitation digests never appear in the public response. Names are display labels, never credentials or permission checks. An organiser can update only their own name. Recovery keeps the original host name and removes any duplicate co-host record belonging to the recovering device.

Legacy roster-linked co-hosts and explicit pending co-host invitations migrate on read to independent records; the first successful mutation persists this upgrade with the usual revision check. Old role and invitation fields are cleared from the roster so revocation cannot be undone by re-migration. Legacy roster identities may still personalise views but confer no authority. Former ordinary player links without an explicit co-host role do not become admin links after an upgrade. Roster entries, assignments and results are preserved.

Co-hosts cannot issue more co-host invitations, revoke other co-hosts or obtain the owner recovery secret. All role checks use stored identity and explicit server state; supplied role flags and player IDs cannot grant authority.

Secrets are carried in URL fragments, submitted only to same-origin endpoints and removed from the address bar after use. Response views exclude actor identities, owner/claim/recovery digests and invitation roles. Recovery transfers owner authority to the recovering device. Keep private links private; the general code never grants manager access.

## Writes, validation and corrections

Every mutation uses a D1 conditional update against the session revision. Competing writes receive HTTP 409 and refresh; they are never silently retried. Scores additionally require the exact match version. The editor retains the version it opened, so a background update cannot silently make a stale edit current. Simultaneous score edits, advances and invitation claims commit at most once.

Viewer submissions set a current score to pending. Anyone with the code may correct it while that round remains open. Hosts can record validated results directly. Advancing or ending requires every scored game to have a saved valid result or a host void. In the same transaction it validates pending results, recalculates estimates, then generates the next skill-based round. The server rejects viewer changes to any earlier round and all viewer score writes after ending. Voided matches can only be restored by a manager.

Historical corrections update the specified score, standings, audit trail and derived current estimates. Later round assignments, scores, statuses, match versions and court-time counters stay unchanged. Rating replay may inform newly generated Auto Skill Match rounds, but never regenerates an already started round. Ended sessions remain inspectable; managers may correct scores and change leaderboard visibility, but cannot resume play or change the roster.

Auto Skill Match always requires score recording. Legacy mode names are normalised on read; previously started unscored rounds retain their original score policy. Jumble can disable scores; such games become completed with no fabricated result or rating movement. Future Jumble assignments are stored, visible to everyone and never scoreable before starting. Roster/settings changes rebuild only future rounds. Mode changes are rejected after the first round starts.

Leaderboard calculations and filtering happen in every server response. Full, top half, top N, host-only and off settings control the displayed board. Top N accepts only whole numbers from 1 to 200 and uses the same boundary-tie exclusion as top half. Limits are checked on creation and manager-only updates, including after ending. Match history remains visible to everyone with the code and can be used to reconstruct standings independently. Previously viewed or exported standings cannot be recalled.

## Browser boundary and limits

POSTs require a custom same-origin header; supplied Origin must match. Cross-origin API access is disabled. Responses are no-store. The Worker supplies CSP, nosniff and no-referrer headers; React escapes user text. All score, mode and setting validation also runs server-side.

Sessions allow up to 200 roster players, eight courts, 300 started rounds and 50 planned Jumble rounds. Identity creation is anonymous; the per-device daily session limit is a basic abuse limit, not a complete anti-bot system. There is no public session directory, password lobby, account recovery, paid anti-bot service or third-party analytics. Codes are intentionally shareable. Do not put sensitive personal information in names or notes. This is an MVP security design, not an external penetration audit.
