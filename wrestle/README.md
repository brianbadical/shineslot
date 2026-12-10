# Wrestler Finder

Type any wrestling name. The app searches YouTube for that name's matches and promos, counts them
(matches, promos, total views, years, matches by year, who they faced most, which promotions posted them)
and links to every video. "Not me" hides a video that belongs to someone with the same name.
Links at the bottom open Cagematch, Google, Instagram and X searches, since those sites can't be read by a phone app.

- Live (after merge): https://brianbadical.github.io/shineslot/wrestle/  · share a name: `?n=Name`
- YouTube key: `config.js` (`WRESTLE_YT_KEY`, free YouTube Data API v3 key locked to brianbadical.github.io),
  or each person pastes their own under Settings (kept on their phone).
- Cost: 3 searches (100 points each) + 1 details call per name ≈ 301 of 10,000 free points a day, so about 30 new names a day.
  Results are kept on the phone for 24 hours, so looking at the same name again is free.
- Rules and tests: `logic.js`, `node --test test/wrestle.test.mjs`.
- Icon is a placeholder; the real one comes from ChatGPT.
