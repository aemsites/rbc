# rbc-pzn worker

A Cloudflare Worker in front of the EDS origin. It decides what each visitor sees and applies
it to the HTML before the page streams, so nothing swaps after first paint.

## How a request flows

1. Read `/pzn-config.json` (the DA sheet `/pzn-config`). A path with no rows, or an unreadable
   sheet, goes to EDS untouched.
2. Consent: OneTrust's personalization group decides. Without its cookie, the visitor's
   Cloudflare region does (Quebec opts out). An unknown region or country means no consent.
3. Profile, cheapest source first:
   - the signed `pzn` session cookie from an earlier page (no calls at all);
   - RBC's `c-traits-list` cookie (`student-c` is a client, `student`/`student-p` a prospect);
   - the Rules Engine, by GA client id;
   - otherwise RBC's prospect chain, on pages with `prospect-test` / `prospect-engine` rows.
4. One Conductrics call for every agent on the page's slots, with everything known about the
   visitor as traits. Arm A, or an arm named `default`/`control`, keeps the authored default.
5. Apply: inline each slot's variant fragment, pre-select the tab, and add `window.pzn`, which
   `utils/pzn-analytics.js` turns into RBC's dataLayer events.

The whole decision shares one time budget (1000 ms, `SETTINGS` in `src/config.js`). A call that times out,
errors or misses the budget leaves the default in place and nothing is remembered, so the next
page tries again. Each stage's status and duration is in the trace.

Personalized responses are `private, no-store`. The shell and fragments come through the CDN
cache, tagged so a republish purges every page that inlined a fragment; nothing visitor-specific
is cached anywhere.

## Authoring

Each slot is a section with `pzn-slot` metadata. Its authored content is the default. Variants
are fragments: an explicit `pzn-<variant>` row, or a folder (`pzn-fragments`) holding one
fragment per variant name.

| pzn-slot | hero |
|---|---|
| pzn-student | /fragments/pzn/pba-hero/student |
| pzn-fragments | /fragments/pzn/homepage-hero |

A variant fragment's section metadata (`promo`, `slide-id`, `preview-*`, `background`) replaces
the slot's. Tab pages need no slot: the variant names a tab key.

### `/pzn-config` sheet

One row per test. If a visitor qualifies for more than one agent on a slot, the higher row wins.

| column | |
|---|---|
| `page` | Page path, e.g. `/bank-accounts/chequing-accounts` |
| `slot` | The `pzn-slot` name on the page (`hero`), or `tab` on tab pages |
| `agent` | The Conductrics agent code |

The worker asks every agent registered for the page's slots in one call and sends everything it
knows about the visitor as traits: the segment (`visitorsegment:student-c` client,
`student-p` from the Prospect Engine, `student` from RBC's cookie), the Rules Engine answer
(`hqhfuellcdxm:nba_cards`), Prospect Engine attributes and the cookie traits
(`cust/lastviewedsavings:hisa`). Each agent's targeting in Conductrics decides who it answers
for. An arm named after a fragment (`hisa`) shows that fragment; `default` or `control` shows the
authored default.

Two reserved slots run RBC's prospect chain for visitors nobody knows: `prospect-test` (the
pure-prospect agent; a `prospect` arm shows the prospect banner, `engine` calls the Prospect
Engine) and `prospect-engine` (the gate; its `engine` arm calls the Prospect Engine). The engine
only runs on pages with one of these.

Until RBC's agents carry that targeting and those arm names, optional columns fill in:

| column | |
|---|---|
| `audience` | Only ask this agent for this audience: `student`, `newcomer`, `senior`, `mass`, `prospect_<segment>`, `nba_cards`, `nba_investments`, `mortgageCategory` |
| `variants` | Arm to fragment, e.g. `B: hisa, D: d2d`; `{segment}`, `{pid}`, `{mmc}` come from the visitor's model output |
| `<PZN_ENV>-agent` | This deployment's agent code, e.g. `stage-agent` for RBC's DEV agents on the preview worker |

Everything that describes how RBC's systems work, rather than a test, is in `src/config.js`: the
Rules Engine question per page family (`/personal` is the homepage, everything else banking),
the Quebec consent rule, the Prospect Engine URL signals, the time budget and session length.

## Environments

| var | |
|---|---|
| `ORIGIN` | The EDS origin to fetch from |
| `PZN_ENV` | Unset or `production`: overrides off, trace logged. Anything else: the overrides below work and every response carries an `x-pzn-trace` header |
| `CANONICAL_ORIGIN` | Optional. The host reported to Conductrics when it isn't the one the worker answers on |
| `RULES_URL`, `PROSPECT_ENGINE_URL` | Engine endpoints |
| `CONDUCTRICS_URL` | Secret. RBC's server-side agent-api URL with its `/dt-…` deploy target and apikey |
| `CONDUCTRICS_EXPRESS_URL` | Secret, transitional. The browser's Express agent-api URL and public apikey. When set, agents are asked on both deploy targets and the answers merged, for agents RBC hasn't attached to the server-side one yet |
| `RULES_KEY` | Secret. Rules Engine Authorization key |
| `PE_KEY` | Secret, optional. Sent as `x-pzn-key` once RBC locks the Prospect Engine down |
| `PZN_SECRET` | Secret. Signs the session cookie; without it nothing is remembered |

Testing overrides (non-production only): `?segment=student-c|student|student-p`,
`?consentregion=QC`, `?ip=<address>` (Prospect Engine), `?vid=<uuid>`,
`?c-conductrics-preview=<base64 agent:arm>` (repeatable), `?qa=true`,
`?pzn-variant=<slot>:<fragment>` (repeatable; shows that fragment whatever the decision). Outside
production the worker also skips its shared cache, so a sidekick preview shows through it at once,
and lets any origin read `x-pzn-trace`. The sidekick palette in `tools/pzn-preview` builds these URLs.

Locally, copy `.dev.vars.example` to `.dev.vars`, run `npx aem up` in the repo root, then
`npx wrangler dev`. The worker fronts the dev server, which serves local `content/`.

`npx wrangler deploy --env preview` updates `rbc-pzn-preview.aem-poc-lab.workers.dev`, which fronts
the `pzn` branch. Its `CONDUCTRICS_URL` must be RBC's server-side agent-api URL, including the
`/dt-…` deploy target segment; the browser's Express key answers "No relevant commands". The
trace's `conductrics` field shows Conductrics' own per-agent outcome when an agent stays silent.

Tests: `npm test` in `pzn-worker/` (`node:test`, no network).

## Production

The `production` env fronts `main--rbc--aemsites.aem.live` and reports the request's own host to
Conductrics, so it must be bound to the public domain in RBC's Cloudflare account:

- Bind routes for the personalized paths, or the whole site. Unlisted paths pass through.
- Set `CONDUCTRICS_URL`, `RULES_KEY` and `PZN_SECRET` (and `PE_KEY` when RBC issues one).
- Make sure nothing in front of the worker caches `private, no-store` responses.
- Turn on Workers Logs to keep the per-request decision trace.
