Day 10 Notes: Tool Interface Design

Source: Claude docs, "Define tools" and "Handle tool calls".

1. Tool definition
- name: letters, digits, underscore, hyphen, up to 128 characters.
- description: what the tool does, when to use it, how it behaves.
- input_schema: JSON Schema for the parameters.
- input_examples (optional): example inputs that must be valid against the schema.
- strict (optional): true guarantees the tool input matches the schema.

2. Names
- Clear verb plus the thing. Add a prefix when tools span services (github_list_prs, slack_send_message).
- Combine related actions into fewer tools with an action parameter, so there is less ambiguity.

3. Descriptions (most important)
- Say what it does, when to use it and when not to, what each parameter means, and what it does not return.
- Write at least 3 to 4 sentences. Short descriptions like "Gets the stock price" leave the model guessing.
- Do not ask a parameter for step-by-step reasoning (can trigger a refusal). Ask for a short explanation or evidence.

4. Input schema
- Describe every property. Use enum for fixed choices, required for mandatory keys, additionalProperties: false.
- Make optional values nullable so the model can say "not present".
- strict: true removes invalid calls. A schema guarantees the shape, not correctness, so still validate in code.
- Return only the useful fields from a tool, with stable ids.

5. tool_choice
- auto (default with tools): Claude decides whether to call a tool.
- any: Claude must call one of the tools.
- tool (with a name): Claude must call that tool.
- none (default with no tools): Claude cannot call tools.
- A forced call skips explanation and thinking.
- Forced calls (any, tool) return a 400 error on Claude Fable 5.2 and 5.1, Mythos 5.2 and 5.1, Claude Opus 5.5 and Claude Sonnet 5.5. Use auto and name the tool in the prompt, strict: true, or structured outputs instead.
- Changing tool_choice between requests invalidates the cached messages.

6. Returning errors
- Send one tool_result for every tool_use, even if the tool failed. tool_result blocks come first, text after.
- On failure set is_error: true and explain in content. Claude may retry, so limit retries in your loop.
- Make errors instructive: what went wrong and what to try next, not just "failed".
- Server tools (like web search) report errors inside their own result block. You do not send is_error for them.
- Treat tool results as untrusted data.

7. My tool (invoice extraction project)

Name: submit_invoice_extraction

Description: Records the structured data you extracted from ONE Indian GST tax invoice or bill of supply. Call it exactly once per invoice, after you have read the whole document; do not use it to ask questions or to submit partial data. Use only values printed on the invoice and use null for anything that is not printed: never guess, and never calculate a value (do not derive a PAN from a GSTIN, and do not turn "Net 30" into a due date). Dates must be YYYY-MM-DD (invoices are day-first, so 03/09/2026 is 3 September 2026), numbers must be plain JSON numbers without the rupee sign or commas, and "total" is this invoice's grand total, excluding any previous outstanding balance and ignoring advances paid. On success it returns the invoice number it stored. If an input is invalid it returns an error that lists each bad field with its path and how to fix it; correct only those fields and call the tool again with the full object. It only stores the extraction: it does not look anything up, send anything, or verify tax registrations.

Input schema (21 fields, all required, nullable where optional, additionalProperties false, strict true):
- invoice_number, issue_date, due_date, payment_terms
- vendor_name, vendor_address, vendor_gstin, vendor_pan
- customer_name, customer_gstin, place_of_supply, currency
- line_items: list of {description, hsn_sac, quantity, unit_price, amount}
- subtotal, discount_amount, taxable_value
- cgst_amount, sgst_amount, igst_amount, round_off, total
Full schema: tool_definition.json

Error returned when the input is wrong (tool_result with is_error: true):

{
  "status": "error",
  "error_type": "invalid_input",
  "retryable": true,
  "attempts_remaining": 2,
  "message": "3 fields failed validation. Nothing was stored.",
  "issues": [
    { "path": "/line_items/0/quantity", "problem": "Expected number or null, got string (\"1\").", "fix": "Use a plain JSON number: no quotes, currency symbol or commas." },
    { "path": "/total", "problem": "Expected number or null, got string (\"₹5,61,090.00\").", "fix": "Use a plain JSON number: no quotes, currency symbol or commas." },
    { "path": "/issue_date", "problem": "\"18/08/2026\" is not a valid ISO date (YYYY-MM-DD).", "fix": "Convert to YYYY-MM-DD. Indian invoices are day-first (dd/mm/yyyy)." }
  ],
  "next_step": "Correct only the fields listed in 'issues' and call submit_invoice_extraction again with the complete object."
}

This error is real output from my Day 7 validator, run on a deliberately broken test file. The model can recover because each issue gives the path, the problem and the exact fix, and retryable and attempts_remaining stop endless loops.

8. Remember
- Description matters most.
- tool_choice has four values: auto, any, tool, none. Forced calls return a 400 on the newest models.
- Errors use is_error: true with a helpful message. One tool_result per tool_use, results first.
- strict: true removes invalid calls, but still validate in code.
