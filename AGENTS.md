# AGENTS.md

Edge Delivery Services. Read a block first. Omissions are in the repo or known.

## Avoid
- `scripts/aem.js` is vendored. Never edit.
- Markup comes from the backend. `curl localhost:3000/x.plain.html` first.
- `buildAutoBlocks` rewrites content before your block runs.
- Authors omit and add cells. Decorate defensively.
- No build step; devDependencies only.
- Scope CSS to `.blockname`; `-wrapper`/`-container` are section classes.
- `fragment/fragment.js` is the only cross-block import. Otherwise use `/scripts/`.
- `document.createElement` in block JS. Use `createElement` from `utils/dom.js`; existing blocks are pending refactor.
- Hand-built `<picture>`/`<source>`. Use `createOptimizedPicture` from `scripts/aem.js`.
- Unnecessary and extrmeely verbose code comments. Only add code comments when absolutely needed, for example, to explain something that may not be obvious at first glance. JSDocs for new functions being added are fine.

## Outdated
- `fstab.yaml`, `helix-query.yaml`, `paths.json` are retired. Config lives at tools.aem.live.

## Remember
- `npx -y @adobe/aem-cli up`: local code, previewed content.
- Merging `main` ships code; content publishes separately.
- A PR without a `{branch}--{repo}--{owner}.aem.page/{path}` link is rejected.
- All committed files are served. Use `.hlxignore`.
- Skills: `/plugin marketplace add adobe/skills`, then `aem-edge-delivery-services` (24 skills, incl. `docs-search`).
- When adding a block that accepts structured product references, or changing its
  reference placement, update the product picker's usage instructions in
  `tools/product-picker/product-picker.html` and `tools/product-picker/product-picker.js`,
  plus the supported-block placement guide in `tools/product-picker/README.md`.
- Add/update unit tests where applicable for any work done in this repo.

## PR issue references
- UAT defect numbers and spreadsheet row numbers are not GitHub issue numbers.
  Write `Savings Interest Calculator UAT defects 9 and 17`, not `#9/#17`.
  Include the workbook tab and distinguish defect numbers from row numbers.
- Use `#123` or a GitHub issue URL only after verifying that it identifies the
  intended GitHub issue.
- Use GitHub closing keywords (`Fixes`, `Closes`, `Resolves`) with an issue
  reference only when closing that verified GitHub issue is explicitly intended.
  The PR template's `Fix #<gh-issue-id>` placeholder is not a requirement to link
  an issue; replace it with a plain-language UAT reference when appropriate.

## DataLayer (`scripts/scripts.js`, `scripts/gtm.js`, `scripts/consent-check.js`)
- Maintain `LAST_UPDATED` in `scripts/scripts.js` as the DataLayer's change date,
  formatted `YYYYMMDD` (for example, `20261006` for October 6, 2026).
  Emit it as `page.last_updated`, independently of `package.json`.
- Update `LAST_UPDATED` to the current date when DataLayer payloads or behavior
  change. Documentation, tests, and behavior-preserving refactors do not require
  a date change. Do not derive it from the visitor's clock or content metadata.
