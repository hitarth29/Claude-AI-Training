import { writeFileSync } from "node:fs";
import { cancel_order } from "./cancel-order.js";
import { calls, sampleOrders } from "./data.js";

const orders = sampleOrders(); // one copy for all calls, in order
const lines = calls.map((input, i) => `Call ${i + 1}: ${JSON.stringify(input)}\n${JSON.stringify(cancel_order(input, orders))}\n`);
lines.push(`Final statuses: ${JSON.stringify(Object.fromEntries(Object.entries(orders).map(([id, o]) => [id, o.status])))}`);

const output = lines.join("\n") + "\n";
process.stdout.write(output);
writeFileSync("logs/output.txt", output, "utf8");
