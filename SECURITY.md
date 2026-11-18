# Access and consistency policy

The D1 database has a server-only binding. There is no browser database key, public SQL interface, or client-chosen administrative flag.

## Anonymous identity

`POST /api/identity` issues 256 random bits in an HttpOnly, SameSite=Lax cookie. HTTPS adds Secure. The identity lasts 180 days in that browser. Only the SHA-256 digest is retained in session records. Responses never expose identity digests, host identity, recovery digests, player claim digests, or score actor identities.

Anonymous identities are not verified real-world identities. A new browser profile can create another identity. Duplicate display names within a session are rejected, but this is not identity verification.

## Permission matrix

| Operation | Authority |
| --- | --- |
| Create a session | Any anonymous device identity, subject to basic daily limit |
| See title/count before joining | Possession of session code |
| Read roster, assignments, results | Session host or a joined player |
| Join | Active session code and an identity without an existing player entry |
| Start rounds, add roster entries, update courts/scoring/title, end | Stored host identity only |
| Change availability | Stored host or the owner of that player entry |
| Submit result | Owner of a player actually allocated to that match |
| Confirm/dispute | Owner of a player on the opposing team; cannot be submitter |
| Override/void | Stored host; explanation required and recorded |
| Change leaderboard visibility, including after ending | Stored host identity only |
| Read leaderboard | Host sees all; players receive only rows permitted by the saved visibility setting |
| Create one-use player link | Host, for an unclaimed roster entry |
| Claim player entry | Possession of separate 256-bit one-use secret, unused and matching player |
| Recover host access | Possession of separate 256-bit recovery secret |

The six-character join code is never an administrator credential. Host recovery and player claim secrets are carried in URL fragments so normal HTTP requests and referrer headers do not contain them. They are submitted to same-origin endpoints and removed from the address bar after use. Host recovery secrets are stored only on the creating/recovering browser and in hashed form on the server. Treat any copied recovery URL as a password.

## Writes and race conditions

Every session mutation uses an atomic D1 update conditioned on the stored revision. A competing write receives HTTP 409 and must refresh. Commands do not blindly retry. Independent joins alone are retried against a new snapshot, up to five attempts, with membership and duplicate-name checks rerun each time.

Scores carry an additional match version checked server-side. A result can move from playing to pending once. Only an opposing participant can move pending to confirmed/disputed. Completed results cannot be resubmitted. The host must explicitly override with a note. No new round starts until all prior matches are confirmed or void. Ending requires no unresolved match and blocks later mutations, apart from restoring host identity and changing leaderboard visibility. These exceptions cannot change match results.

All scores and settings are validated on the server. Each round retains its scoring format even if session settings later change. Ratings are derived by chronological replay rather than applied as an unguarded additive update.

Leaderboard calculations and row filtering happen inside `publicView` on every API response. Hidden mode returns no leaderboard; top-half mode omits lower ranks and does not return a hidden player's personal rank. The server chooses host access from the stored identity, never a client role flag. Existing match history remains shared with session members, so this is a leaderboard presentation policy, not a promise that rankings cannot be reconstructed from scores. Previously viewed or exported standings cannot be recalled when visibility changes.

Jumble plans are server-generated and stored with the session revision. Future assignments are readable by all session members but cannot receive scores. Only the host can start the next planned round. Plans use cloned fairness counters; actual opportunities are counted only at activation. Roster/settings changes rebuild future assignments without modifying started rounds. The server enforces the 1–50-round plan limit, prevents mode changes after starting, rejects score operations on unscored rounds, and completes unscored games without fabricated results when advancing or ending. Leaderboard `off` returns no board even for the host.

## Browser boundary

POST requests require a custom same-origin request header. When supplied, Origin must match the request origin. No cross-origin API access is enabled. The browser cannot forge a different player's stored actor identity using player IDs, role flags or request fields. API responses are no-store. The published Worker supplies a CSP, nosniff, and no-referrer headers. User text is rendered through React escaping; no user-provided HTML is injected.

## Limits

This is an MVP security design, not an external penetration audit. Public join codes are intentionally shareable and have no password or approval lobby. Anonymous identities make strong anti-abuse and account recovery difficult; sessions are capped and create requests have a basic per-identity quota. Infrastructure-level rate limiting and retention policies can be added if public use grows. There are no paid anti-bot services or third-party analytics.
