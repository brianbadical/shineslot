# PSA 10 Values

Live (after merge): https://brianbadical.github.io/shineslot/psa10/

Give it a Collectr export or any card list. It finds what a PSA 10 copy of each card sells for.

- **Upload or paste.** Collectr CSV columns are read by name. Plain lines work too: `name, set, number`. The same card twice becomes one line with a quantity. Sealed product is skipped.
- **Find PSA 10 values.** Uses Brian's own Claude key (the same key and PIN as the Japanese Card Converter, saved only on the phone). Cards go 5 at a time; Claude checks PriceCharting's PSA 10 price, eBay sold PSA 10 listings, PSA auction prices and Collectr. Each card shows the value, the source, and how many sales it rests on. About 6¢ a card on Sonnet, 12¢ on Opus; the app shows the real cost after each run.
- **Japanese cards** (Collectr category "Pokemon Japan", "Japanese" in the set, or Japanese text) get the Japanese PSA 10 price only, never the English one.
- **Check this** = Claude wasn't sure of the exact card, or fewer than 3 recent sales. Tap a card for eBay sold / PriceCharting / PSA / Collectr links and to type your own value.
- **Save as a spreadsheet** exports CSV. That same CSV loads back in with its prices, so a list priced elsewhere (for example by Claude in HQ) can be opened here.
- Raw price comes from the Collectr file when it has one; the row shows PSA 10 ÷ raw to spot grading candidates.

Tests: `node --test test/psa10.test.mjs`
