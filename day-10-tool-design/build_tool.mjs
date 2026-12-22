// Builds tool_definition.json from the Day 6 schema and tool_error_example.json from the Day 7 validator.
import { readFileSync, writeFileSync } from "node:fs";
const schema = JSON.parse(readFileSync("day-10-tool-design/invoice.schema.json", "utf8"));
delete schema.$schema; delete schema.title;

const tool = {
  name: "submit_invoice_extraction",
  description:
    "Records the structured data you extracted from ONE Indian GST tax invoice or bill of supply. " +
    "Call it exactly once per invoice, after you have read the whole document; do not use it to ask questions or to submit partial data. " +
    "Use only values printed on the invoice and use null for anything that is not printed: never guess, and never calculate a value (do not derive a PAN from a GSTIN, and do not turn 'Net 30' into a due date). " +
    "Dates must be YYYY-MM-DD (invoices are day-first, so 03/09/2026 is 3 September 2026), numbers must be plain JSON numbers without the rupee sign or commas, and 'total' is this invoice's grand total, excluding any previous outstanding balance and ignoring advances paid. " +
    "On success it returns the invoice number it stored. If an input is invalid it returns an error that lists each bad field with its path and how to fix it; correct only those fields and call the tool again with the full object. " +
    "It only stores the extraction: it does not look anything up, send anything, or verify tax registrations with the government.",
  strict: true,
  input_schema: schema,
};
writeFileSync("day-10-tool-design/tool_definition.json", JSON.stringify(tool, null, 2) + "\n");
console.log("tool_definition.json written");
