import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import Ajv2020Import from "ajv/dist/2020.js";
import type { ErrorObject, ValidateFunction } from "ajv";

// ajv ships CommonJS; under NodeNext ESM the class can arrive as `.default`.
const Ajv2020 = ((Ajv2020Import as any).default ?? Ajv2020Import) as new (opts: object) => { compile(s: object): ValidateFunction };

const here = dirname(fileURLToPath(import.meta.url));
export const SCHEMA_PATH = join(here, "..", "schema", "invoice.schema.json");

export type Layer = "parse" | "schema" | "semantic";

export interface Issue {
  layer: Layer;
  /** JSON-pointer style path, e.g. /line_items/0/hsn_sac ("" = whole document) */
  path: string;
  message: string;
  /** Instruction for the model on how to fix it */
  fix: string;
}

export interface ValidationResult {
  file: string;
  ok: boolean;
  issues: Issue[];
  raw: string;
}

const schema = JSON.parse(readFileSync(SCHEMA_PATH, "utf8"));
const ajv = new Ajv2020({ allErrors: true, strict: false });
const validateSchema = ajv.compile(schema);

const typeOf = (v: unknown): string =>
  v === null ? "null" : Array.isArray(v) ? "array" : typeof v;

function valueAt(data: unknown, pointer: string): unknown {
  if (pointer === "") return data;
  let cur: any = data;
  for (const part of pointer.split("/").slice(1)) {
    if (cur == null) return undefined;
    cur = cur[part.replace(/~1/g, "/").replace(/~0/g, "~")];
  }
  return cur;
}

const preview = (v: unknown): string => {
  const s = JSON.stringify(v);
  return s === undefined ? "undefined" : s.length > 40 ? s.slice(0, 37) + "..." : s;
};

function schemaIssue(err: ErrorObject, data: unknown): Issue {
  const base = err.instancePath;
  switch (err.keyword) {
    case "required": {
      const key = (err.params as { missingProperty: string }).missingProperty;
      return {
        layer: "schema",
        path: `${base}/${key}`,
        message: `Required key "${key}" is missing.`,
        fix: `Add "${key}". Use null if the value is not printed on the invoice.`,
      };
    }
    case "additionalProperties": {
      const key = (err.params as { additionalProperty: string }).additionalProperty;
      return {
        layer: "schema",
        path: `${base}/${key}`,
        message: `Unexpected key "${key}" is not in the schema.`,
        fix: `Remove "${key}". Only schema keys are allowed.`,
      };
    }
    case "type": {
      const want = ([] as string[]).concat((err.params as { type: string | string[] }).type).join(" or ");
      const got = valueAt(data, base);
      return {
        layer: "schema",
        path: base,
        message: `Expected ${want}, got ${typeOf(got)} (${preview(got)}).`,
        fix: want.includes("number")
          ? "Use a plain JSON number: no quotes, currency symbol or commas."
          : want.includes("string")
            ? "Use a JSON string in quotes (e.g. HSN/SAC codes keep leading zeros)."
            : `Provide a value of type ${want}.`,
      };
    }
    default:
      return {
        layer: "schema",
        path: base,
        message: `${err.keyword}: ${err.message ?? "invalid"}.`,
        fix: "Correct this value so it satisfies the schema.",
      };
  }
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const near = (a: number, b: number, tol = 0.011) => Math.abs(a - b) <= tol;
const r2 = (n: number) => Math.round(n * 100) / 100;

const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const PAN = /^[A-Z]{5}\d{4}[A-Z]$/;

function isRealIsoDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Business-rule checks that JSON Schema cannot express. */
export function semanticIssues(d: Record<string, any>): Issue[] {
  const out: Issue[] = [];
  const add = (path: string, message: string, fix: string) =>
    out.push({ layer: "semantic", path, message, fix });

  for (const k of ["issue_date", "due_date"]) {
    const v = d[k];
    if (typeof v === "string" && !isRealIsoDate(v))
      add(`/${k}`, `"${v}" is not a valid ISO date (YYYY-MM-DD).`,
        "Convert to YYYY-MM-DD. Indian invoices are day-first (dd/mm/yyyy).");
  }
  for (const k of ["vendor_gstin", "customer_gstin"]) {
    const v = d[k];
    if (typeof v === "string" && !GSTIN.test(v))
      add(`/${k}`, `"${v}" is not a valid 15-character GSTIN.`,
        "Copy the GSTIN exactly as printed (15 characters, no spaces) or use null.");
  }
  if (typeof d.vendor_pan === "string" && !PAN.test(d.vendor_pan))
    add("/vendor_pan", `"${d.vendor_pan}" is not a valid 10-character PAN.`,
      "Copy the PAN exactly as printed or use null.");
  if (typeof d.currency === "string" && !/^[A-Z]{3}$/.test(d.currency))
    add("/currency", `"${d.currency}" is not an ISO 4217 code.`, 'Use a 3-letter code such as "INR".');

  if (Array.isArray(d.line_items)) {
    d.line_items.forEach((li: any, i: number) => {
      const q = num(li?.quantity), p = num(li?.unit_price), a = num(li?.amount);
      if (q !== null && p !== null && a !== null && !near(q * p, a))
        add(`/line_items/${i}/amount`,
          `amount ${a} does not equal quantity x unit_price (${q} x ${p} = ${r2(q * p)}).`,
          "Re-read this line from the invoice and correct quantity, unit_price or amount.");
    });
  }

  const cgst = num(d.cgst_amount), sgst = num(d.sgst_amount), igst = num(d.igst_amount);
  if (igst !== null && (cgst !== null || sgst !== null))
    add("/igst_amount", "IGST and CGST/SGST are both filled; an invoice has one or the other.",
      "Keep only the tax type printed on the invoice and set the others to null.");

  const total = num(d.total);
  const taxable = num(d.taxable_value);
  const sub = num(d.subtotal);
  const disc = num(d.discount_amount) ?? 0;
  const base = taxable ?? (sub !== null ? sub - disc : null);
  if (total !== null && base !== null) {
    const expected = base + (cgst ?? 0) + (sgst ?? 0) + (igst ?? 0) + (num(d.round_off) ?? 0);
    if (!near(expected, total))
      add("/total", `total ${total} does not reconcile: base ${base} + taxes + round_off = ${r2(expected)}.`,
        "Re-read the grand total and tax amounts from the invoice. Exclude previous balances; do not subtract advances.");
  }
  return out;
}

export function validateRaw(file: string, raw: string): ValidationResult {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch (e) {
    const wrapped = /```|^\s*[A-Za-z]/.test(raw.trimStart());
    return {
      file, raw, ok: false,
      issues: [{
        layer: "parse", path: "",
        message: `Response is not valid JSON (${(e as Error).message})${wrapped ? "; it looks wrapped in prose or markdown fences" : ""}.`,
        fix: "Return ONLY the JSON object: no explanation, no ``` fences.",
      }],
    };
  }

  const issues: Issue[] = [];
  if (!validateSchema(data)) for (const err of validateSchema.errors ?? []) issues.push(schemaIssue(err, data));
  if (data && typeof data === "object" && !Array.isArray(data)) issues.push(...semanticIssues(data as Record<string, any>));
  return { file, raw, ok: issues.length === 0, issues };
}
