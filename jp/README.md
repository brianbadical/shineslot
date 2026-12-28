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
  **Good buy**, **Check it** (with the reasons; "looks cheap" cards come first), **Skip** (a proven loss), **No sold price**.
- **A sale counts only after you open it and tick it** ("Sold, this exact card and version, same or worse condition, this price
  and date"). The app can't open eBay itself, so what Claude reports is never proof on its own, and nothing in Claude's reply
  can mark a sale or a card as checked. Before you tick it, a sale must also be: an eBay item page with a 12-digit item number,
  in USD, the same grade (raw for raw), dated in the last 90 days and not after today, not listed twice, and its title must not
  say English (any "English", "ENG" or "EN", even next to "Japanese"), not sold, or lack this card's number. A grade
  that can't exist (PSA 99, CGC 11, PSA 9.5, BGS 9.3) is not a condition, and sales with one are dropped.
- **Good buy needs all of:** set, number and version written down, plus Claude's `sure: true` or your tick (a tick can't
  replace a missing print); `tag_sure: true` with a box, or your tick; a real condition (状態A/B/C, NM/LP/MP/HP, or a grade like
  PSA 10; "unknown" or blank fails, and a tick can't replace it); 3+ confirmed sales; a yen rate dated today or up to 3 days
  ago (never after today); the tag at or under the max price; profit that survives 5 more points of fees and $2 more shipping.
  Over $300 also needs all three of your ticks.
- Value = lower middle of the confirmed sales after dropping outliers. Unconfirmed sales, PriceCharting and your own estimate
  are shown as hints only.
- **Check these first:** above the list, up to 5 cards whose tags look under your max price on numbers nobody has checked
  (Claude's reading, sales it reported, or a price guide), best estimated margin first. It is a "where to look" list for a
  busy case, not a buy signal; nothing on it needs ticks to show up. Green still needs your ticks.
- Every row says "Claude read (unverified)" until you tick the card; an unconfirmed price says "Unverified hint".
- Changing the card clears its sales; changing the condition un-ticks them; changing the tag un-ticks the tag pairing.
- **Paid auto scan is switched off in code (`AUTO_SCAN_ENABLED = false` in auto.js).** The $0.32 figure below is an estimate,
  not a cap Claude enforces, so it stays off until there is a real cap or Brian approves a test budget. The API key, model and
  limit settings are hidden while it is off.
- **Free route: "Read the case with the Claude app".** Tap Copy prompt, send it with the same photo in the Claude app (no extra
  cost on the plan), copy the whole reply, paste it in the box, tap Make the shortlist. Close-ups come from the photo on the phone.
- No-cost end-to-end test: `node --test test/jp.e2e.mjs` at phone width (390 px): rate fallback with an undated first provider,
  sample 6-card case photo + mock reply through the paste box, check-first list, proof-gated green, reload keeps scans and
  the shopping list, offline reload from the cache, no key box, every request off the machine blocked or mocked.
  `JP_SHOTS=<folder>` saves screenshots.
- When paid scans are on again: auto scan is **off** until you set "Most one scan may cost", which can't be over $0.50. One request, no retries, no
  fallback model, 3 searches, 1 page fetch. Highest cost is about $0.32 on Sonnet; Opus can go over $0.50, so it is blocked.
  That figure assumes search results of at most 6,000 tokens each; for a cap Claude enforces, set a spend limit on the key.
- "Get today's rate" uses frankfurter.dev (free, no key), then open.er-api.com. A reply with no date, a malformed date or a
  date after today is refused and the next provider is tried; the app never stamps today on an undated rate. The rate line
  names its source and date ("from open.er-api.com, dated 2026-12-28", or "typed by you"). A typed rate counts as today's.
- No signal: a check-by-hand list shows. Past scans and the shopping list still open.
