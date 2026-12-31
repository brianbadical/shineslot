# Grade or Not

Live (after merge): https://brianbadical.github.io/shineslot/grade/

Is a raw card worth sending to PSA? Type what it sells for raw and what a PSA 10 sells for (PSA 9 and 8 if you know them), pick how clean it looks, and it shows:
- **Grade it / Close call / Sell it raw**, with the average gain after grading fee, shipping and selling fees
- what you make or lose if it comes back a 10, 9 or 8
- the PSA 10 chance where grading starts paying off

Costs are yours to set (saved on the phone). Save cards to a list sorted best-to-grade first, and export it as a spreadsheet. Works offline, no sign-in, no network calls. Links in with `?name=&raw=&v10=&v9=` (the PSA 10 Values app can send a card here).

Tests: `node --test test/grade.test.mjs`
