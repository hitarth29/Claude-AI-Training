/** Starts the server over stdio with the official MCP client and calls every tool with good and bad input. */
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const client = new Client({ name: "order-test-client", version: "1.0.0" });
await client.connect(new StdioClientTransport({ command: process.execPath, args: ["--import", "tsx", "src/server.ts"] }));

const log: string[] = [];
const print = (s: string) => { console.log(s); log.push(s); };

const { tools } = await client.listTools();
assert.equal(tools.length, 3);
print(`tools/list -> ${tools.map((t) => t.name).join(", ")}\n`);

// [tool, arguments, expected error_code or null for success]
const cases: [string, Record<string, unknown>, string | null][] = [
  ["get_order", { order_id: "ORD-1003" }, null],
  ["get_order", { order_id: "1003" }, "INVALID_INPUT"],
  ["get_order", { order_id: "ORD-9999" }, "ORDER_NOT_FOUND"],
  ["list_orders_by_customer", { customer_id: "CUST-001" }, null],
  ["list_orders_by_customer", { customer_id: "CUST-004" }, null],
  ["list_orders_by_customer", { customer_id: "CUST-001", status: "lost", limit: 0 }, "INVALID_INPUT"],
  ["list_orders_by_customer", { customer_id: "CUST-999" }, "CUSTOMER_NOT_FOUND"],
  ["cancel_order", { order_id: "ORD-1003" }, "INVALID_INPUT"],
  ["cancel_order", { order_id: "ORD-1002", reason: "Ordered by mistake" }, "ORDER_NOT_CANCELLABLE"],
  ["cancel_order", { order_id: "ORD-1003", reason: "Ordered by mistake" }, null],
  ["cancel_order", { order_id: "ORD-1003", reason: "Ordered by mistake" }, "ORDER_NOT_CANCELLABLE"],
];

for (const [name, args, expected] of cases) {
  const result = await client.callTool({ name, arguments: args });
  const text = (result.content as { text: string }[])[0].text;
  const code = result.isError ? JSON.parse(text).error_code : null;
  assert.equal(code, expected, `${name} ${JSON.stringify(args)} -> ${text}`);
  print(`tools/call ${name} ${JSON.stringify(args)}\nisError: ${result.isError ?? false}\n${text}\n`);
}

await assert.rejects(client.callTool({ name: "delete_order", arguments: {} }), /Unknown tool/);
print("tools/call delete_order -> protocol error: Unknown tool (as expected)\n");
print(`All ${cases.length + 1} calls behaved as expected.`);

await client.close();
writeFileSync("logs/client-test.log", log.join("\n") + "\n", "utf8");
