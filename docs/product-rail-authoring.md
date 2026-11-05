# Product rail fee note

A product-reference rail can override its fee note on one page without changing
the shared product or translated placeholders.

Keep the product reference in the first row. Add a two-cell row beneath it:

| First cell | Second cell |
| --- | --- |
| `fee-disclaimer` | The complete fee note, including any authored link and final punctuation. |

Use plain inline content or a single paragraph in the second cell. Do not include
the opening superscript marker: the rail generates the same marker for the first
fee label and the note. When the page has an asterisk legal item beginning with
the product's fee disclaimer copy, both markers link to that legal item.
Otherwise the rail retains a separate, unlinked marker for the local fee note.
An empty value retains the product's default fee note.
Other authored rows retain their existing placement above the CTA.

This option applies only to product-reference rails. Existing rails without the
override keep the shared product copy and fee-details link.
