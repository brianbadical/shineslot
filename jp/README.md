# Japanese Card Converter

## Scan a case (main tab)
Take a photo of a shop's case, drag a box around one card and its price tag, type the ¥ price and the
Pokémon (in English), and tap the matching Japanese card. The app compares the tag price (yen ÷ your
yen-per-dollar rate) to the Japanese card's Cardmarket price, or to the English card's TCGplayer price
(unlimited, not 1st edition) when there is no Japanese price, and says Good deal (80% or less), Fair or
Pricey. "This case" lists every card checked, best deals first. Old cards often have no picture in the
data, so their tile shows the Japanese name (match it to the name on the card).
Free text reading (Tesseract) was tried on a sample photo and was too unreliable on glare and small tags, so
you type the price and Pokémon. A paid photo-reading service could fill them in later, only with Brian's yes.

## Look up

Phone web app at `shineslot/jp/` (beside Card Show Pricer). Type the set code and number from the
bottom left of a Japanese Pokémon card (like `SV2a` and `173`) and it shows:

- the Japanese card and the English card with the same picture, side by side
- the English price (TCGplayer market) and the Japanese price (Cardmarket, in euros, with a rough dollar figure)
- buttons for eBay sold (Japanese and English), TCGplayer and PriceCharting
- a History tab of past look-ups that opens with no signal

How the match works: TCGdex (free, no key) has Japanese and English cards with their Pokédex number and
artist. Same Pokémon + same artist + same era = same picture. Trainer cards can't be translated by name,
so the app shows the artist's English trainer cards and you tap the one with the same picture.
No English card found means it is probably a Japan-only print.

No sign-in, no paid service, nothing stored off the phone. Tests: `node --test test/jp.test.mjs`.

## Auto scan (Claude)

On the Scan a case tab, after you pick a photo, **Find every card and price it** sends the photo to Claude.
Claude reads every card and ¥ tag, then looks up the Japanese card's US price on PriceCharting, eBay sold and Collectr,
and the app lists the cards with "Look closer" at the top (tag is 80% of the Japanese price or less).

It uses your own Claude API key (make one at platform.claude.com and add credit). The key is saved only on the phone.
Each scan shows what it cost. The drag-a-box tool still works without a key.

### Shortlist (Tokyo update): fails closed
- Each card found gets a close-up, a numbered colored box on the photo, and a verdict:
  **Good buy**, **Check it** (with the reasons, plus "looks cheap/high" as an unproven hint), **Skip** (a proven loss), **No sold price**.
- **Good buy needs all of:** the exact print (set, number, version) with `sure: true` (a real true, nothing else), the tag pairing
  (`tag_sure: true` plus a box), a known condition, 3+ eBay **sold** item pages (`ebay.com/itm/<number>`) in USD, same grade,
  dated in the last 90 days and not in the future, today's yen rate (dated within 3 days), the tag at or under the max price,
  and profit that survives 5 more points of fees and $2 more shipping. Cards over $300 also need the owner's own checks.
- Value = the lower middle of the matching sales after dropping repeats and outliers (under half or over double the middle).
  PriceCharting and listing prices are shown only as hints. The model cannot mark anything as checked by the owner.
- Tap a card: big close-up, the sales used (links), what was not counted and why, edit the print, condition and tag,
  tick what you checked yourself, add your own estimate (shown, never green), or add it to the shopping list.
  Changing the card clears its sales.
- Cost: one request per scan, no retries, no fallback model, 5 searches and 2 page fetches. Auto scan is **off** until you set
  "Most one scan may cost", and won't start if the worst case for the chosen model is over it (about $0.75 Sonnet, $1.44 Opus).
  For a cap Claude enforces, set a monthly spend limit on the key at platform.claude.com.
- "Get today's rate" uses frankfurter.dev (free, no key), then open.er-api.com. A typed rate counts as today's.
- No signal: a check-by-hand list shows. Past scans and the shopping list still open.
