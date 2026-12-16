import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { basename, dirname, extname, join } from "node:path";
import { validateRaw, type ValidationResult } from "./validate.js";
import { buildRetryMessage } from "./retry.js";

const args = process.argv.slice(2);
const paths: string[] = [];
let logFile: string | null = null;
let exitZero = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--log") logFile = args[++i];
  else if (args[i] === "--exit-zero") exitZero = true;
  else paths.push(args[i]);
}
if (paths.length === 0) {
  console.error("usage: tsx src/cli.ts <file|dir>... [--log logs/validation.log] [--exit-zero]");
  process.exit(2);
}

function collect(p: string): string[] {
  if (statSync(p).isDirectory())
    return readdirSync(p).filter((f) => [".json", ".txt"].includes(extname(f))).sort().map((f) => join(p, f));
  return [p];
}

const files = paths.flatMap(collect);
const results: ValidationResult[] = files.map((f) => validateRaw(f.replace(/\\/g, "/"), readFileSync(f, "utf8")));

const out: string[] = [];
out.push(`Invoice extraction validation log`);
out.push(`Run at: ${new Date().toISOString()}`);
out.push(`Schema: schema/invoice.schema.json (JSON Schema 2020-12, via ajv) + semantic checks`);
out.push("=".repeat(72));

for (const r of results) {
  out.push("");
  out.push(`${r.ok ? "PASS" : "FAIL"}  ${r.file}${r.ok ? "" : `  (${r.issues.length} issue${r.issues.length === 1 ? "" : "s"})`}`);
  for (const i of r.issues) out.push(`  - [${i.layer}] ${i.path || "(root)"}: ${i.message}`);
  if (!r.ok) {
    out.push("  --- retry message ---");
    for (const l of buildRetryMessage(r).split("\n")) out.push("  | " + l);
    out.push("  --- end retry message ---");
  }
}

const passed = results.filter((r) => r.ok).length;
out.push("");
out.push("=".repeat(72));
out.push(`Summary: ${results.length} files checked, ${passed} passed, ${results.length - passed} failed`);

const text = out.join("\n") + "\n";
process.stdout.write(text);
if (logFile) {
  mkdirSync(dirname(logFile), { recursive: true });
  writeFileSync(logFile, text, "utf8");
  const dir = join(dirname(logFile), "retry_messages");
  mkdirSync(dir, { recursive: true });
  for (const r of results)
    if (!r.ok) writeFileSync(join(dir, basename(r.file, extname(r.file)) + ".retry.txt"), buildRetryMessage(r) + "\n", "utf8");
}
process.exit(!exitZero && passed !== results.length ? 1 : 0);
