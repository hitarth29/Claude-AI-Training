import type { ValidationResult } from "./validate.js";

/**
 * Builds the follow-up user message to send back to the model after a failed extraction.
 * It lists every problem with a path and a concrete fix, includes the previous output,
 * and restates the output contract so the retry is a complete, corrected JSON object.
 */
export function buildRetryMessage(result: ValidationResult): string {
  if (result.ok) throw new Error(`${result.file} passed; no retry message needed`);

  const n = result.issues.length;
  const lines = result.issues.map((i, k) => {
    const where = i.path === "" ? "(whole response)" : i.path;
    return `${k + 1}. [${i.layer}] ${where}: ${i.message}\n   Fix: ${i.fix}`;
  });

  return [
    `Your previous response failed validation with ${n} problem${n === 1 ? "" : "s"}.`,
    "",
    "Problems:",
    ...lines,
    "",
    "Previous response:",
    "<previous_response>",
    result.raw.trim(),
    "</previous_response>",
    "",
    "Return the COMPLETE corrected JSON object and nothing else:",
    "- no prose, no markdown fences, no keys outside the schema;",
    "- every schema key present, using null for values not printed on the invoice;",
    "- change only what the problems above require; keep every other value exactly as it was.",
  ].join("\n");
}
