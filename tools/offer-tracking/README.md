# RBC Offer Tracking

DA library plugin for inserting offer analytics identities (`Name:ID`) into a
hero section's `promo`/`offer` Section Metadata row. Plain ES modules; no build
step. DA configuration is managed manually. Product cards and product references
are inserted with the [card builder](../card-builder/README.md).

## Registration

Add this entry to the DA site configuration's library sheet:

| title | path | experience |
| --- | --- | --- |
| RBC Offer Tracking | `https://main--rbc--aemsites.aem.live/tools/offer-tracking/offer-tracking.html` | `fullsize-dialog` |

Opening that URL directly does not connect to the editor: launch through DA.

The plugin uses the editor's DA organization and site (`context.org` and
`context.repo`) to fetch
`https://main--{site}--{org}.preview.da.live/products/query-index.json`, including all
index pages. The DA preview endpoint supports cross-origin catalog requests;
`.aem.live` does not generally provide the CORS headers required when the tool
is hosted elsewhere.

## Offers

Create a Section Metadata row named `promo` or `offer` and put the cursor in its
value cell. Select an association, or enter one manually, and click **Insert Offer ID**.
Only plain text is sent, then the dialog closes:

```text
Test offer name for signature no limit:test_offer_sig_no_limit
```

This indexed example is test data, not an approved business identity. Both name
and ID must be nonblank strings. Names can contain colons; IDs cannot. Neither can
contain line breaks. Incomplete offers remain inspectable but cannot be inserted.
No identity is inferred from headlines, badges, URLs, or product codes.

The plugin does not create metadata rows, hero copy, or CTAs. Metadata applies to
heroes in that section. Avoid configuring both aliases: if both are present, the
analytics implementation requires matching name/ID pairs; malformed or conflicting
values prevent hero promotion tracking. Cards and product rails read identity
from their product records instead.

Offer insertion is a snapshot. Updating the index does not update previously
inserted text. Offers past their end date (Toronto time) are left out here and on the site. Offers before their start date stay listed here so they can be inserted ahead of launch, but the site hides them until that date.
The separate promotion-analytics implementation must be deployed for hero tracking.

## Finding records

Content language defaults to French for `/fr/` documents and English otherwise;
authors can switch explicitly. Authoring instructions appear in a
collapsed-by-default **Usage instructions: where to insert** accordion above the
results. Expand it to read the guidance before selection.
No cross-language fallback is performed. Search
matches names, short names, paths, product codes, and offer identities. Category
and persona filters include variants. A bottom action bar holds the Insert button,
alongside a ready-to-insert status or the reason insertion is unavailable. The
selected value uses a code style to distinguish it from the status label: the
offer's `Name:ID`. The bar stays visible while
scrolling, and content space is reserved so it does not cover the list or details.
Use Arrow Up/Down to select visible results, then Tab to reach Insert for a valid
selection; Enter/Space activate native buttons.

**Clear filters** resets search, category, and persona without reloading the
catalog or changing the content language or selection. Invalid product records are reported under **Skipped index records**. Loading
failures show **Retry loading**, not an empty catalog. Retrying reloads the index
and clears the selection. SDK insertion is a message to the editor, not an
acknowledged save; confirm the result in the document.

Insert is disabled while loading or sending an insertion, without a selection,
or when the selected offer identity is invalid. It is enabled again after the
insertion attempt if the selection is valid. A successful insert closes the dialog.
The picker does not validate the cursor location.

## Development

The index currently uses flat `offer*` fields. The normalizer adapts these to zero
or one entries in `product.offers`; UI selection already handles multiple entries.
A future external multi-offer schema needs an agreed adapter change, not an
unannounced schema guess.
