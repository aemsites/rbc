# Personalization preview

Sidekick palette for previewing pages the pzn worker personalizes. Open it on any `.aem.page`
URL; it reads that page's rows from `/pzn-config` and its `pzn-slot` sections, then works
against the preview worker.

- **Visitor**: pretend to be one of the page's audiences (a client segment, a prospect, a homepage
  model answer) or a Quebec visitor with no consent. Conductrics then decides with the agents in
  the sheet's `stage-agent` column.
- **Show a variant**: put a fragment in a slot regardless of the decision. Unpublished fragments
  work, since the preview worker fronts `.page`.
- **Open preview** opens the page on the worker; **Check decision** shows the worker's trace for
  the same visitor in the palette; **Copy link** gives a shareable URL; **New visitor** lets
  Conductrics pick arms again.
- **Check all audiences** asks every agent on the page as each audience would, and marks the
  ones Conductrics gives no selection for.

## Registration

Add this to the `plugins` array of the site configuration's `sidekick` object:

```json
{
  "id": "pzn-preview",
  "title": "Personalization",
  "environments": ["preview"],
  "url": "https://pzn--rbc--aemsites.aem.page/tools/pzn-preview/pzn-preview.html?worker=https://rbc-pzn-preview.aem-poc-lab.workers.dev&env=stage",
  "isPalette": true,
  "passReferrer": true,
  "paletteRect": "top:100px;left:20px;height:680px;width:600px;"
}
```

Once the tool is on `main`, the `url` can be relative (`/tools/pzn-preview/pzn-preview.html?…`),
which the sidekick resolves against the current branch's preview host.

| parameter | |
|---|---|
| `worker` | The preview worker's origin |
| `env` | Which agent column to show: `stage` reads `stage-agent`, falling back to `agent` |
| `referrer`, `theme` | Added by the sidekick |
