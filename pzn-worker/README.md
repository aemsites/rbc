# rbc-pzn worker

A Cloudflare Worker in front of the EDS origin. It decides what each visitor sees and applies
it to the HTML before the page streams, so nothing swaps after first paint.

## How a request flows

1. Read `/ca/pzn-config.json` (the DA sheet `/ca/pzn-config`). A path with no rows, or an unreadable
   sheet, goes to EDS untouched.
2. Consent: OneTrust's personalization group decides. Without its cookie, the visitor's
   Cloudflare region does (Quebec opts out). An unknown region or country means no consent.
3. Profile, cheapest source first:
   - the signed `pzn` session cookie from an earlier page (no calls at all);
   - RBC's `c-traits-list` cookie, its EDS `ct-` traits only (`ct-visitorsegment:student-c` is a
     client, `student` a confirmed prospect, `student-p` a potential one from the Prospect Engine;
     `ct-cltseg:1` marks a past client, whatever their segment is now);
   - the Rules Engine, by GA client id;
   - otherwise RBC's prospect chain, on pages with `prospect-test` / `prospect-engine` rows.
4. One Conductrics call for every agent on the page's slots, with everything known about the
   visitor as traits. Arm A, or an arm named `default`/`control`, keeps the authored default.
5. Apply: inline each slot's variant fragment, pre-select the tab, and add `window.pzn`, which
   `utils/pzn-analytics.js` turns into RBC's dataLayer events.

The whole decision shares one time budget (1000 ms, or `PZN_BUDGET_MS`). A call that times out,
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

A variant fragment's section metadata (`promo`, `slide-id`, `preview-*`, `background`,
`offer-ends`, `countdown`, `product`) replaces the slot's. Tab pages need no slot: the variant names a tab key.

A variant can build on another creative instead of copying it: `extends` names the base fragment,
`eyebrow` replaces its eyebrow, and the variant's own content goes in under the base's headline.
The arm C banner's per-segment versions work this way, so the $600 message lives only in
`prospect-pba`. A variant with no fragment of its own falls back to the page-wide banner.

A variant styled `dismissible` (the bar under the /bank-accounts hero) gets a close button that
hides it for the session and pushes `{ event: 'pzn_dismiss', pznFragment: '<path>' }`.

The pure-prospect test's arm reaches Conductrics as `ct-pba-prospect-test:<arm>`, which the
per-segment banner agents target. A banner arm still goes on to the gate, so those versions know
the visitor's segment; potential prospects (`-p`) stay in the test.

### `/ca/pzn-config` sheet

One row per test. If a visitor qualifies for more than one agent on a slot, the higher row wins.

| column | |
|---|---|
| `page` | Page path, e.g. `/bank-accounts/chequing-accounts`; list several, comma-separated, when they share the test (`/personal, /fr/personal`) |
| `slot` | The `pzn-slot` name on the page (`hero`), or `tab` on tab pages |
| `agent` | The Conductrics agent code |

The worker asks every agent registered for the page's slots in one call and sends everything it
knows about the visitor as traits: the segment (`ct-visitorsegment:student-c` client,
`student-p` from the Prospect Engine, `student` from RBC's cookie), every field of the Rules
Engine and Prospect Engine answers by its lowercased name (`hqhfuellcdxm:nba_cards`,
`xieyqfbtfmaz:mass`), so a new field needs no worker change, and the cookie traits
(`cust/ct-visitorsegment:student-c`). RBC's own traits all carry the `ct-` prefix
(`ct-cltseg:1` for current and past clients, `ct-segmentsource`, `ct-pixokgssecqf`). Each agent's targeting in Conductrics decides who it answers
for. An arm named after a fragment (`hisa`) shows that fragment; `default` or `control` shows the
authored default.

Two reserved slots run RBC's prospect chain for visitors nobody knows: `prospect-test` (the
pure-prospect agent; a `prospect` arm shows the prospect banner, `engine` calls the Prospect
Engine) and `prospect-engine` (the gate; its `engine` arm calls the Prospect Engine). The engine
only runs on pages with one of these.

Until RBC's agents carry that targeting and those arm names, optional columns fill in:

| column | |
|---|---|
| `audience` | Only ask this agent for these audiences, comma-separated. A visitor's audience is their segment with underscores: existing clients as is (`student`, `international_student`, `mass`, or a /personal model answer such as `nba_cards`), confirmed prospects (RBC's cookie names the segment) as `prospect_<segment>`, potential prospects (the Prospect Engine's guess, `-p`) as `potential_<segment>`. A new segment needs only rows, no code. List several to treat them alike, e.g. `student, international_student`. Youth clients are never personalized |
| `variants` | Arm to fragment, e.g. `B: hisa, D: d2d`; `{segment}`, `{pid}`, `{mmc}` come from the visitor's model output |
| `<PZN_ENV>-agent` | This deployment's agent code, e.g. `stage-agent` for RBC's DEV agents on the QA worker |
| `decision-keys` | Extra Rules Engine decision keys, e.g. `newKey, otherKey`, asked on every page of the row's family (homepage or banking). Each answer reaches Conductrics as a trait (`newkey:value`) for agent targeting; a visitor's remembered profile picks them up on their next session |

A `signals` tab lists the URL keywords that become Prospect Engine hints, so a new campaign
needs no release: `source` (`path` or `utm_campaign`), `keyword`, `kind` (`segment` or
`trait`) and `value` (`student` or `newcomer` for a segment). A `segment` row sets that
segment's indicator, any `trait` row sets `campaignInd`, and rows outside those values are
ignored. Without the tab there are no signals. Preview the sheet for stage, publish it for
production.

Everything that describes how RBC's systems work, rather than a test, is in `src/config.js`: the
base Rules Engine keys per page family (`/personal` is the homepage, everything else banking),
which the worker needs to tell clients from prospects, so the sheet can only add to them;
the Quebec consent rule, the time budget and session length.

## Environments

| var | |
|---|---|
| `ORIGIN` | The EDS origin to fetch from |
| `PUSH_INVALIDATION` | `disabled` outside production, as Adobe's worker; otherwise EDS tags responses for purging on publish |
| `ORIGIN_AUTHENTICATION` | Secret, optional. The EDS site token, if the origin requires site authentication |
| `PZN_ENV` | Unset or `production`: overrides off. Anything else: the overrides below work and every response carries an `x-pzn-trace` header. The trace is logged to Workers Logs either way |
| `CANONICAL_ORIGIN` | Optional. The host reported to Conductrics when it isn't the one the worker answers on |
| `RULES_URL`, `PROSPECT_ENGINE_URL` | Engine endpoints |
| `CONDUCTRICS_URL` | Secret. RBC's server-side agent-api URL with its `/dt-…` deploy target and apikey |
| `RULES_KEY` | Secret. Rules Engine Authorization key |
| `PE_KEY` | Secret, optional. Sent as `x-pzn-key` once RBC locks the Prospect Engine down |
| `PZN_SECRET` | Secret. Signs the session cookie; without it nothing is remembered |
| `PZN_BUDGET_MS` | Optional. The decision's time budget in ms (default 1000, at most 5000): how long a first visit's page can be held while the engines answer |

Testing overrides (non-production only): `?pzn-segment=student-c|student|student-p`,
`?pzn-model=<key:value,…>` (Rules Engine stand-in), `?pzn-region=QC`, `?pzn-ip=<address>` (asks
the Prospect Engine as that address, skipping the prospect test and gate), `?pzn-vid=<uuid>` (a
named test visitor: no session cookie is read or written, so previews in one browser stay apart).
The older `segment`, `model`, `consentregion`, `ip` (address only, no skipping) and `vid` still
work. Also `?c-conductrics-preview=<base64 agent:arm>` (repeatable), `?qa=true`,
`?pzn-variant=<slot>:<fragment>` (repeatable; shows that fragment whatever the decision). Outside
production the worker also skips its shared cache, so a sidekick preview shows through it at once,
and lets `*.aem.page` and localhost read `x-pzn-trace`, which the sidekick preview panel
(`tools/pzn-preview`) reads to show what a visitor would get.

Each outside call is a `stages` entry in the trace with its status and time. A refused one
(`http_403` and so on) also has a `detail`: the responding server and, from an Akamai block page,
its reference number (`AkamaiGHost · ref 18.…`), which RBC can look up in Akamai.

Locally, copy `.dev.vars.example` to `.dev.vars`, run `npx aem up` in the repo root, then
`npx wrangler dev`. The worker fronts the dev server, which serves local `content/`.

`npx wrangler deploy --env stage` updates the QA worker, `rbc-pzn-stage.<account>.workers.dev`.
Until the `pzn` branch is merged, the poc-lab one fronts it instead of `main`:
`npx wrangler deploy --env stage --var ORIGIN:https://pzn--rbc--aemsites.aem.page`. Its `CONDUCTRICS_URL` must be RBC's server-side agent-api URL, including the
`/dt-…` deploy target segment; the browser's Express key answers "No relevant commands". The
trace's `conductrics` field shows Conductrics' own per-agent outcome when an agent stays silent.

Tests: `npm test` in `pzn-worker/` (`node:test`, no network).

## Production

Every request goes through what Adobe's EDS Cloudflare worker does (`src/origin.js`): ports
redirect, `/drafts/` is a 404, pages lose their query (media and JSON keep theirs), HTML is cached
at the edge, redirects keep the query, 304s drop CSP, `age` goes, and production drops EDS's
`noindex`. So it replaces Adobe's worker in front of every EDS path without changing unpersonalized pages.

| env | host | origin | agents |
|---|---|---|---|
| `stage` | RBC's QA worker, `rbc-pzn-stage.<account>.workers.dev` | `main--rbc--aemsites.aem.page` | `stage-agent` |
| `production` | `www.rbcroyalbank.com` | `main--rbc--aemsites.aem.live` | `agent` |

The `production` env reports the request's own host to Conductrics, so it must be bound to the
public domain in RBC's Cloudflare account:

- Bind it to every EDS path, in place of Adobe's worker, so adding a page to the sheet needs no
  route change. Assets skip the sheet entirely; unpersonalized pages pass straight through.
- Set `CONDUCTRICS_URL`, `RULES_KEY` and `PZN_SECRET` (and `PE_KEY` when RBC issues one).
- Make sure nothing in front of the worker caches `private, no-store` responses.
- Turn on Workers Logs to keep the per-request decision trace.
