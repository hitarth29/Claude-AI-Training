import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { validateRaw } from "./validate.js";
import { buildRetryMessage } from "./retry.js";

const load = (p: string) => validateRaw(p, readFileSync(p, "utf8"));

test("all five saved Claude outputs pass", () => {
  for (const f of readdirSync("outputs")) {
    const r = load(`outputs/${f}`);
    assert.equal(r.ok, true, `${f}: ${JSON.stringify(r.issues)}`);
  }
});

const expect: Record<string, [string, string]> = {
  "bad_1_missing_and_extra_key.json": ["schema", "/vendor_gstin"],
  "bad_2_wrong_types_and_date.json": ["schema", "/total"],
  "bad_3_line_item_types.json": ["schema", "/line_items/0/hsn_sac"],
  "bad_4_semantic_errors.json": ["semantic", "/total"],
  "bad_5_not_json.txt": ["parse", ""],
};

for (const [file, [layer, path]] of Object.entries(expect)) {
  test(`${file} fails with ${layer} issue at "${path}"`, () => {
    const r = load(`fixtures/bad/${file}`);
    assert.equal(r.ok, false);
    assert.ok(r.issues.some((i) => i.layer === layer && i.path === path), JSON.stringify(r.issues));
    const msg = buildRetryMessage(r);
    assert.match(msg, /failed validation/);
    assert.match(msg, /<previous_response>/);
  });
}
