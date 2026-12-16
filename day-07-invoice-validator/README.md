# invoice-validator

TypeScript validator for the Indian GST invoice extraction lab (Day 7).
It checks the five outputs saved from Claude.ai (`outputs/`) against `schema/invoice.schema.json` and builds a retry message for every failure.

## Layers of checking
1. **parse**: is the response a bare JSON document (no prose, no ``` fences)?
2. **schema**: JSON Schema 2020-12 via ajv (missing keys, extra keys, wrong types).
3. **semantic**: rules a schema cannot express: ISO dates, GSTIN/PAN format, `qty x rate = amount`, CGST/SGST vs IGST exclusivity, `taxable + taxes + round_off = total`.

## Retry message
`src/retry.ts` turns the issues into a follow-up user message: numbered problems (layer, path, message, concrete fix), the previous response, and the output contract (complete JSON only, null for unknowns, change only what is listed). Messages are written to `logs/retry_messages/`.

## Usage
```
npm install
npm run validate        # the 5 real outputs
npm run validate:bad    # synthetic broken fixtures (expected to fail)
npm run log             # everything -> logs/validation.log
npm test                # 6 tests
```

## Data
- `outputs/sample_1..5.json`: real outputs returned by Claude.ai on Tuesday (all pass).
- `fixtures/bad/`: **synthetic** failures made by deliberately corrupting those outputs (missing/extra key, wrong types, bad date, numeric HSN, wrong totals, bad GSTIN, prose-wrapped JSON). They exist only to exercise the retry path.
