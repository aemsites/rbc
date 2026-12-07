# RBC Product Cards

DA library plugin that builds a `cards (product)` block: pick products, choose
each card's settings, see the real cards rendered with the page's own legal
list, and insert the finished block at the cursor. Plain ES modules; no build
step. Offer analytics IDs live in the separate [offer tracking](../offer-tracking/README.md)
plugin.

## Registration

Add this entry to the DA site configuration's library sheet (it replaces the
old "RBC Products & Offers" entry):

| title | path | experience |
| --- | --- | --- |
| RBC Product Cards | `https://main--rbc--aemsites.aem.live/tools/card-builder/card-builder.html` | `fullsize-dialog` |

Launch it from DA. It needs the editor's org, site, document path and token.

## How it works

- `preview.html` is a static site page (header, footer and martech off) that
  loads the site's own scripts and styles. The plugin embeds it and calls
  `window.cardBuilder.render(blockHtml, legalHtml)`, so the preview is the real
  `cards.js` output, not a lookalike. The plugin and preview must be served from
  the same origin.
- The preview takes the destination page's path (`history.replaceState`), so
  rules that depend on a card being on its own product page match the page.
- Products come from the site's `/products/query-index.json`, so only
  published record changes show up.
- The destination page's legal list is read from DA source
  (`admin.da.live/source/...`) with the editor's token, so it reflects the
  document as autosaved, not the last preview. Pages with one legal list per
  tab get a **Legal list on this page** picker.

## What can be set

Block: style (full, compact, picture), hide category label, hide offers, category
label as a yellow band, button label (`cta` row), and the cards: every product in a
category (`category` row) or picked products. It opens on every Chequing product so
the preview shows something right away; switching to **Pick products** starts from
the category's cards, ready to reorder and customize.

Per card: order, hide offer and highlights (the record's defaults, or a chosen
and ordered set of highlight keys, including the rate line). Under **Customize**:
lines under the price, and replacement name, category label (the pill, or the yellow band), tagline,
highlight list, image and links. Highlights and price lines take legal at the
cursor ("Add legal at the cursor"), written as `[[id]]` markers the page numbers.
Fields the chosen style ignores are hidden.

Some styles only render as intended for some products, so the builder offers
them only where they fit (`FITS` in `card-builder.js`), and narrows the product
list while one is on:

- **Picture** needs a product image (savings, foreign currency, youth).
- **Category label as a yellow band** is for student and youth accounts.

Not covered yet: `featured`, `category-ctas`, `persona` rows and
`no-calculator`. Rebuilding a block that uses them drops them.

## Legal check

Each render reports how the cards' superscripts resolved:

- **Missing legal** (error): a card cites an id this page doesn't list and the
  symbol can't be borrowed from the product page, so the superscript is
  dropped. The check names the card part that cites it and shows the row from
  the product page's legal list with a **Copy legal text** button.
- **Info**: a superscript links to the product page's legal in a new tab, or an
  offer symbol shows as plain text. Both match live.

Edit the page's legal list, then **Recheck legal**.

## Insert

**Insert block** sends the block as a table, the way the DA library inserts
blocks, then closes the dialog; **Block to insert** shows it first. Editing an existing block isn't
supported: build a new one and delete the old one.

The link button on each card sends only a bare product link (and closes the
dialog), for blocks that take a product reference in a cell:

| Block | Product-reference placement |
| --- | --- |
| `product-summary` | First row; an optional second cell holds a `/modals/` link for "View More Account Benefits" |
| `cards (product)` | First cell of each product row; one product per row |
| `product-rail` | First row; optionally add a two-cell `cta` / label row to override the apply CTA label |
| `product-picker` | First cell of each product row; one product per row |
| `bundle-selector` | First cell of each account row, one account per row; the second cell holds the account's apply link and an optional third cell its card fee line |
| `account-selector` | Explicit product-reference links in the block |
| `account-comparison` | One product per header cell after the first label cell |

## Shared UI

Both RBC plugins use da-nx styles and `nx-picker` from `https://da.live/nx2/`
(an import map points `da-lit` at da.live's Lit build). `tools/nx/nx.js` loads
the picker and points da-nx's `codeBase` at `tools/nx/`, which serves the
picker's chevron icon: SVG `<use>` references only resolve same-origin.
