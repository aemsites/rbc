# Personalized hero version

DA library plugin for writing a personalized version of a hero that builds on a base hero
instead of copying it. The author picks the base, sets the version's eyebrow and what goes under
the headline, sees the real hero rendered with them, and inserts the version into the open
fragment. Plain ES modules; no build step.

## Registration

Add this entry to the DA site configuration's library sheet:

| title | path | experience |
| --- | --- | --- |
| Personalized hero version | `https://main--rbc--aemsites.aem.live/tools/pzn-builder/pzn-builder.html` | `fullsize-dialog` |

Open it from a new, empty fragment, e.g. `/fragments/pzn/pba-hero/prospect-pba-senior`. It needs
the editor's org, site, document path and token.

## How a version works

A version is a fragment with section metadata `extends` (the base's path). It can:

- add content under the base's headline: everything in the version (bullets, paragraphs);
- replace the eyebrow, the yellow label above the headline, with `eyebrow`;
- add a style, e.g. `checklist` for ticked bullets.

Everything else (headline, button, image, date, legal, promo) comes from the base. The worker
builds versions server side (`extendFragment` in `pzn-worker/src/render.js`), and the sidekick
panel's Static preview the same way (`extendVersion` in `utils/pzn-preview.js`).

## The plugin

- **Builds on** lists the heroes the worker can show: those the slots of the pages in
  `/ca/pzn-config` name, or that sit in their slot folders (`pzn-fragments`), grouped by folder, and
  only full heroes (a hero block, no `extends` of its own). It opens on `prospect-pba` in the open
  fragment's folder, if there is one.
- **Eyebrow** and **Under the headline** (one line per paragraph, or per bullet with
  **As checkmark bullets**, which adds `style` `checklist`). Formatting is finished in the document
  after inserting.
- The preview (`preview.html`) builds the version on the base from DA source, as autosaved, with
  `extendVersion`, and renders it with the site's own code beside the legal list of
  **Number legal from** so `[[id]]` markers number. That page is the one whose slot showed the
  base; authors can type another.
- **Insert** sends the content and the `section-metadata` table to the cursor.
- **Preview this document** renders the open fragment as saved, after it's edited in DA.
