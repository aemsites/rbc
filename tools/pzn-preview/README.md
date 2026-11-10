# Personalization preview

An in-page panel for previewing personalized slots on `.aem.page` (and localhost), opened from
the sidekick. Everything renders in the same tab: the panel reloads the page with
`?pzn-variant=<slot>:<fragment>`, and `utils/pzn-preview.js` inlines those fragments into their
`pzn-slot` sections before decoration, the way the edge worker does. The panel reopens itself
after the reload. Production hosts ignore the parameter.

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
- **Variant**: that audience's arms from the sheet's `variants` column, with `{segment}`, `{pid}`
  and `{mmc}` filled in for the visitor. Picking one stands in for that agent's pick (Conductrics'
  `c-conductrics-preview` override), so a creative shows even while its agent gives nothing, but
  the worker's rules still apply: a Quebec visitor without consent, or an audience the row doesn't
  serve, still gets the default. Unpublished fragments work, since `.page` serves previewed
  content. To show a fragment no matter what, edit `pzn-variant` in the URL.
- **Reset** shows the page as authored; **Copy link** shares the current preview: the fragments
  it shows (`?pzn-variant=tab:student`), not the visitor. To share the visitor, use **Open on
  stage**, whose link carries it (`?pzn-segment=student-c&pzn-region=QC`).
- **Agents on this page → Check all audiences** asks every agent as each audience would and
  marks the ones that give nothing: *not attached* (Conductrics says the agent isn't on the
  Server-Side API deploy target) or *not targeted* (it is, but its targeting doesn't match that
  audience's traits). **Open on stage** opens the same visitor on the stage (QA) worker, for
  end-to-end QA of the real delivery path.

Works the same whether a page is personalized server-side (worker) or client-side (Express):
both put the same fragments into the same slots.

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
