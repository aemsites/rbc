# Personalization preview

An in-page panel on `.aem.page` (and localhost), opened from the sidekick, for previewing what a
visitor gets. It has three tabs, one per way of previewing; each shows only where it can work, and
the panel remembers the last one picked for the session.

| Tab | Answers | Works on |
|---|---|---|
| **Server side** | What does the worker decide for this visitor? | Sites with a stage worker, on pages in `/ca/pzn-config` |
| **Static** | What does this fragment look like here? | Any page with a slot or section tabs, including branch URLs and localhost |
| **Express** | Does this Conductrics arm fire the right fragment? | Pages with a slot the sheet doesn't give the worker, where RBC's Express agents run |

The panel opens on Server side where it's available, else Static. **Slots on this page** sits
below the tabs for all three.

**Preview date** shows offer countdowns (`countdown` on a hero) as on that day: Static and
Server side add it as `?countdown-date=`, which only preview hosts and the stage worker read.
Empty is today. It starts from the page's own `countdown-date`, and the panel remembers it for
the session.

## Server side

**Preview on stage** opens the page on the stage worker, the real delivery path, as that visitor,
in one reused tab, and shows the decision in the panel. The stage URL names the visitor
(`?pzn-segment=student-c&pzn-region=QC`, `?pzn-ip=…`), so a copied link decides again when
opened. The stage worker fronts its site's previewed content, so unpublished fragments and sheet
changes show; branch code doesn't.

Each site previews on the stage worker that fronts its content, picked by host so RBC's code sync
never needs to change it:

| Site | Stage worker |
|---|---|
| `*--rbc--aemsites` and localhost | `rbc-pzn-stage.aem-poc-lab.workers.dev` |
| `main--crw0-nonprod--rbc` | `dxp-qa.sterbcroyalbank.com` |
| `main--crw0--rbc` (prod content) | none: production workers ignore test parameters, so there's no Server side tab |

Add a row to `WORKERS` in `pzn-preview.js` when a site gets a stage worker.

- **Audience**: one of the page's audiences from `/ca/pzn-config`, grouped as existing clients,
  confirmed prospects (asked as `student`) and potential prospects (asked as `student-p`, as the
  Prospect Engine would say), or a Quebec visitor. The panel
  asks the preview worker what that visitor gets with the sheet's `stage-agent` agents, shows why
  (profile, strategy, each agent's arm), and previews the result.
- **Quebec visitor** asks as a visitor in Quebec with no OneTrust cookie, so without consent.
  **IP address** (unknown visitors, on pages with a `prospect-engine` row) asks the Prospect
  Engine for that address (`pzn-ip`), skipping the prospect test and gate.
  Use addresses RBC knows to map to a segment; a random one only shows the call works. Consent
  and region still come from your own location.
- The decision shows whether the visitor consented, and each outside call with its result and
  time, so a timeout against the worker's 1-second budget is visible.
- **Variant**: the agents on this page that serve the chosen visitor, grouped by row (slot ·
  audience), with their arms from the `variants` column. A known audience gets the rows that list
  it plus rows with no audience; an unknown visitor gets the prospect test and gate (and, with an
  IP, the potential-prospect rows the Prospect Engine could put them in). Picking one stands in
  for that agent's pick (Conductrics' `c-conductrics-preview` override), so a creative shows even
  while its agent gives nothing, but the worker's rules still apply: a Quebec visitor without
  consent, or an IP the engine places elsewhere, still gets the default. A new sheet row shows up
  under the audiences it lists with no code change. Unpublished fragments work, since `.page`
  serves previewed content.
- **Reset** starts a new test visitor and clears the form; **Copy link** copies the stage URL for the visitor in the
  form. The panel's requests name their test visitor (`pzn-vid`), so the stage worker neither
  reads nor keeps a session cookie for them and one preview never leaks into the next.
- **Agents on this page → Check all audiences** asks every agent as each audience would and
  marks the ones that give nothing: *not attached* (Conductrics says the agent isn't on the
  Server-Side API deploy target) or *not targeted* (it is, but its targeting doesn't match that
  audience's traits).
- **Copy for bug report** copies the stage URL and the worker's full decision trace, labelled, to
  paste into a bug report or Slack. To share the preview itself, use **Copy link**.

## Static

Puts fragments straight into the page through `?pzn-variant` (`utils/pzn-preview.js`), before
decoration as the worker does, with no worker and no decision. It works whether the worker or
Express would fill the slot, on branch URLs with code changes, with unpublished fragments, and on
sites with no stage worker. Audience and consent don't apply.

- A picker per slot, plus one for the section tabs. A slot's options are its own `pzn-<variant>`
  rows and, for a folder slot (`pzn-fragments`), every name `/ca/pzn-config` can produce for it,
  e.g. `senior-feature-driven` for the /bank-accounts tiles, plus the prospect test's banners.
- **Show here** reloads this URL with them, e.g.
  `?pzn-variant=tiles:senior-feature-driven,tab:student`; **Clear** removes them. The parameter
  works by hand too; production hosts ignore it.
- A version that `extends` a base creative is built on it, as the worker builds it: the base with
  the version's `eyebrow` and its content under the headline.

Express swaps its fragment in after the page loads and doesn't carry the fragment's section
metadata (promo, background), so for an Express slot, Static shows the creative and the Express
tab checks the arm fires it.

## Express

For experiences Conductrics' browser script decides, such as the savings-accounts hero. For
returning visitors (a `_ga` or `design_test_vid` cookie), such a slot waits behind a spinner until
Conductrics decides: 300 ms after its script loads without a decision, or about 2 s at most, timed
from when `utils/pzn.js` loads. A decision that arrives later is dropped, so the content never swaps
in front of the visitor; on slow connections the script often arrives after the cap. First visits
never wait and see the default. Slots the sheet gives the worker never wait, and Express can't fill
them: the worker marks them decided, and without the worker (`.page`, `.live`) the page reads
`/ca/pzn-config` to skip them. Express fills any other slot from its `pzn-<variant>` row or its
`pzn-fragments` folder. It forces
an agent's arm through Conductrics' own preview (`?c-conductrics-preview`), to check the arm fires
the right fragment. Conductrics keeps a forced arm for the rest of the tab's session; **Clear**
drops it. RBC's agents only run on `main--rbc--aemsites.aem.page` and RBC's hosts, not localhost
or branches.

### Overlays: sliders and modals

Anything that floats over the page needs no page authoring. An Express variation names it, and
Conductrics keeps the targeting, the trigger and the frequency capping:

```js
window.dispatchEvent(new CustomEvent('pzn:overlay', { detail: { type: 'slider', tactic: 'exit-intent', variant: 'student' } }));
window.dispatchEvent(new CustomEvent('pzn:overlay', { detail: { type: 'modal', variant: 'student-check' } }));
```

`utils/pzn-overlay.js` loads `/fragments/pzn/<tactic>/<variant>` (`/fr/…` on French pages); `tactic`
defaults to `exit-intent` for a slider and `modals` for a modal. A slider shows as a tray along the
bottom of the page (`utils/exit-slider.js`), one at a time; its section metadata reports `promo`
(`name:id`) as a promotion or `product` (`/products/…`) as that product, and `countdown` adds a timer
in the offer's last week. A modal opens in the modal block, once per page; `dismiss | clear-segment`
clears the inferred segment when it is declined, and a link to `#close` closes it. Closing either
without following a link pushes
`{ event: 'overlay_dismiss', overlay_dismiss: { type, tactic, variant } }`. To try one, fire the
event from the console.

## Slots on this page

Each `pzn-slot` section with the fragments it names or its `pzn-fragments` folder (linked to DA),
plus the section tabs where the worker can preselect one (a `tab` row in `/ca/pzn-config`, or a `help-me-choose` tab for Help me choose visitors). After a Server side preview, or while
Static shows something, each says what it got, or why it shows the default (no fragment for that
variant, no matching tab). Click a slot to ring it on the page. Sheet rows for a slot the page
doesn't have are flagged, since they never apply.

The sun/moon button switches the panel between light and dark; it follows the system until picked.

## Registration

Add this to the `plugins` array of the site configuration's `sidekick` object:

```json
{
  "id": "pzn-preview",
  "title": "Personalization",
  "environments": ["preview", "dev"],
  "event": "pzn-preview"
}
```

The button fires `custom:pzn-preview`, which the page's own code listens for on preview hosts,
so the panel needs no URL and follows whichever branch the page is on.

The stage workers (`WORKERS`) and the agent column are constants in `pzn-preview.js`.
