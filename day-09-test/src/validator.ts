export interface ValidationError {
  field: string;
  reason: string;
}

export interface ProcessResult {
  status: "accepted" | "human_review";
  attempts: number;
  finalOutput: unknown;
  errors: ValidationError[];
}

const REQUIRED_FIELDS = [
  "invoice_number",
  "invoice_date",
  "vendor",
  "currency",
  "po_number",
  "line_items",
  "total",
] as const;

const ALLOWED_CURRENCIES = new Set(["INR", "USD", "EUR"]);
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function validate(output: unknown): ValidationError[] {
  const errors: ValidationError[] = [];

  if (typeof output !== "object" || output === null || Array.isArray(output)) {
    return [{ field: "$", reason: "Output must be a JSON object." }];
  }

  const record = output as Record<string, unknown>;

  // 1. Check all required fields are present (po_number may be null)
  for (const field of REQUIRED_FIELDS) {
    if (!(field in record) || record[field] === undefined) {
      errors.push({ field, reason: "Missing required field." });
    }
  }

  // 2. Check top-level types and formats
  if ("invoice_number" in record && typeof record.invoice_number !== "string") {
    errors.push({ field: "invoice_number", reason: "Must be a string." });
  }

  if ("invoice_date" in record) {
    if (typeof record.invoice_date !== "string") {
      errors.push({ field: "invoice_date", reason: "Must be a string." });
    } else if (!isValidIsoDate(record.invoice_date)) {
      errors.push({
        field: "invoice_date",
        reason: `Must be a valid date in YYYY-MM-DD format (got "${record.invoice_date}").`,
      });
    }
  }

  if ("vendor" in record && typeof record.vendor !== "string") {
    errors.push({ field: "vendor", reason: "Must be a string." });
  }

  if ("currency" in record) {
    if (typeof record.currency !== "string") {
      errors.push({ field: "currency", reason: "Must be a string." });
    } else if (!ALLOWED_CURRENCIES.has(record.currency)) {
      errors.push({
        field: "currency",
        reason: `Must be one of INR, USD, or EUR (got "${record.currency}").`,
      });
    }
  }

  if (
    "po_number" in record &&
    record.po_number !== null &&
    typeof record.po_number !== "string"
  ) {
    errors.push({ field: "po_number", reason: "Must be a string or null." });
  }

  if (
    "total" in record &&
    (typeof record.total !== "number" || Number.isNaN(record.total))
  ) {
    errors.push({ field: "total", reason: "Must be a valid number." });
  }

  // 3. Check line_items and total arithmetic
  if ("line_items" in record) {
    if (!Array.isArray(record.line_items)) {
      errors.push({ field: "line_items", reason: "Must be an array." });
    } else {
      let computedSum = 0;
      let canCheckSum = true;

      record.line_items.forEach((item, index) => {
        const prefix = `line_items[${index}]`;

        if (typeof item !== "object" || item === null || Array.isArray(item)) {
          errors.push({ field: prefix, reason: "Line item must be an object." });
          canCheckSum = false;
          return;
        }

        const line = item as Record<string, unknown>;

        if (typeof line.description !== "string") {
          errors.push({
            field: `${prefix}.description`,
            reason: "Must be a string.",
          });
        }

        if (typeof line.qty !== "number" || Number.isNaN(line.qty)) {
          errors.push({
            field: `${prefix}.qty`,
            reason: `Must be a number (got ${typeof line.qty}: ${JSON.stringify(line.qty)}).`,
          });
          canCheckSum = false;
        } else if (line.qty <= 0) {
          errors.push({
            field: `${prefix}.qty`,
            reason: `Must be greater than 0 (got ${line.qty}).`,
          });
        }

        if (typeof line.unit_price !== "number" || Number.isNaN(line.unit_price)) {
          errors.push({
            field: `${prefix}.unit_price`,
            reason: `Must be a number (got ${typeof line.unit_price}: ${JSON.stringify(line.unit_price)}).`,
          });
          canCheckSum = false;
        } else if (line.unit_price < 0) {
          errors.push({
            field: `${prefix}.unit_price`,
            reason: `Must be >= 0 (got ${line.unit_price}).`,
          });
        }

        if (
          typeof line.qty === "number" &&
          !Number.isNaN(line.qty) &&
          typeof line.unit_price === "number" &&
          !Number.isNaN(line.unit_price)
        ) {
          computedSum += line.qty * line.unit_price;
        }
      });

      if (
        canCheckSum &&
        typeof record.total === "number" &&
        !Number.isNaN(record.total)
      ) {
        const diff = Math.abs(computedSum - record.total);
        if (diff > 0.01) {
          errors.push({
            field: "total",
            reason: `Sum of qty * unit_price (${computedSum.toFixed(2)}) does not equal total (${record.total.toFixed(2)}) within 0.01.`,
          });
        }
      }
    }
  }

  return errors;
}

export function build_retry_message(errors: ValidationError[]): string {
  const issueLines = errors
    .map((err, i) => `${i + 1}. Field "${err.field}": ${err.reason}`)
    .join("\n");

  return [
    "Your previous invoice extraction failed validation. Fix only the issues listed below:",
    issueLines,
    "",
    "Return the complete corrected JSON object only (no markdown fences or extra prose). Use null for po_number if it is not present on the invoice.",
  ].join("\n");
}

// Stubbed model call (no real API calls)
export function call_model(_prompt: string, previousOutput: unknown): unknown {
  // In production, this sends the retry prompt to the LLM and parses the JSON response.
  // Here it returns the previous output unchanged to demonstrate max-retry escalation.
  return previousOutput;
}

export function processInvoice(
  initialOutput: unknown,
  maxRetries = 2
): ProcessResult {
  let currentOutput = initialOutput;
  let errors = validate(currentOutput);
  let retries = 0;

  while (errors.length > 0 && retries < maxRetries) {
    const retryPrompt = build_retry_message(errors);
    retries += 1;
    console.log(`  -> Retry ${retries}/${maxRetries} prompt:\n${retryPrompt
      .split("\n")
      .map((line) => `     ${line}`)
      .join("\n")}`);
    currentOutput = call_model(retryPrompt, currentOutput);
    errors = validate(currentOutput);
  }

  if (errors.length === 0) {
    return {
      status: "accepted",
      attempts: retries + 1,
      finalOutput: currentOutput,
      errors: [],
    };
  }

  return {
    status: "human_review",
    attempts: retries + 1,
    finalOutput: currentOutput,
    errors,
  };
}