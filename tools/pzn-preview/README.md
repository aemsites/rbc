# Personalization preview

An in-page panel on `.aem.page` (and localhost), opened from the sidekick, for previewing what a
visitor gets. **Preview on stage** opens the page on the stage worker, the real delivery path,
as that visitor, in one reused tab, and shows the decision in the panel. The stage URL names the
visitor (`?pzn-segment=student-c&pzn-region=QC`, `?pzn-ip=…`), so a copied link decides again
when opened. The stage worker fronts `main`'s previewed content, so unpublished fragments and
sheet changes show; branch code doesn't.

Each site previews on the stage worker that fronts its content, picked by host so RBC's code sync
never needs to change it:

| Site | Stage worker |
|---|---|
| `*--rbc--aemsites` and localhost | `rbc-pzn-stage.aem-poc-lab.workers.dev` |
| `main--crw0-nonprod--rbc` | `dxp-qa.sterbcroyalbank.com` |
| `main--crw0--rbc` (prod content) | none: production workers ignore test parameters, so the panel only shows slots and client-side preview there |

Add a row to `WORKERS` in `pzn-preview.js` when a site gets a stage worker.

Developers can still show fragments on a `.page` or branch URL by hand with
`?pzn-variant=<slot>:<fragment>`: `utils/pzn-preview.js` inlines them into their `pzn-slot`
sections before decoration, the way the worker does. Production hosts ignore the parameter.

- **Audience**: one of the page's audiences from `/pzn-config`, grouped as existing clients,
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
- **Reset** starts a new test visitor; **Copy link** copies the stage URL for the visitor in the
  form. The panel's requests name their test visitor (`pzn-vid`), so the stage worker neither
  reads nor keeps a session cookie for them and one preview never leaks into the next.
- **Agents on this page → Check all audiences** asks every agent as each audience would and
  marks the ones that give nothing: *not attached* (Conductrics says the agent isn't on the
  Server-Side API deploy target) or *not targeted* (it is, but its targeting doesn't match that
  audience's traits).
- **Slots on this page** lists each `pzn-slot` section with the fragments it names or its
  `pzn-fragments` folder, plus the tabs strip. After a preview, each shows what the decision
  put there, or why it shows the default (no fragment for that variant, no matching tab). Click
  a slot to scroll to it on the page. Sheet rows for a slot the page doesn't have are flagged,
  since they never apply.
- **Copy for bug report** copies the stage URL and the worker's full decision trace, labelled, to
  paste into a bug report or Slack. To share the preview itself, use **Copy link**.
- The sun/moon button switches the panel between light and dark; it follows the system until
  picked.

## Client-side (Express) preview

For experiences Conductrics' browser script decides, shown on pages whose slots name their
fragments (`pzn-<variant>` section metadata, e.g. the savings-accounts hero); they stay out of
`/pzn-config`, which is the worker's.

- **Fragment** lists each slot's variants from the page itself and shows the one picked in this
  tab (`?pzn-variant=hero:d2d`), so a creative can be checked without knowing its agent.
- **Check a Conductrics arm** forces an agent's arm through Conductrics' own preview
  (`?c-conductrics-preview`), to check the arm fires the right fragment. Conductrics keeps a
  forced arm for the rest of the tab's session; **Clear** drops it and the fragment. RBC's
  agents only run on `main--rbc--aemsites.aem.page` and RBC's hosts, not localhost or branches.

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

The preview worker's origin and agent column are constants in `pzn-preview.js`.
