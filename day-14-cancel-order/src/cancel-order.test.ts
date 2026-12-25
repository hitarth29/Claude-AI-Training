import { test } from "node:test";
import assert from "node:assert/strict";
import { cancel_order, type Result } from "./cancel-order.js";
import { calls, sampleOrders } from "./data.js";

const code = (r: Result) => ("isError" in r ? r.code : "OK");

test("the eight calls, run in order on the same orders", () => {
  const orders = sampleOrders();
  assert.deepEqual(
    calls.map((c) => code(cancel_order(c, orders))),
    ["OK", "ALREADY_CANCELLED", "INVALID_INPUT", "NOT_FOUND", "NOT_CANCELLABLE", "OK", "INVALID_INPUT", "INVALID_INPUT"],
  );
});

test("success returns only order_id and status, and changes the order", () => {
  const orders = sampleOrders();
  assert.deepEqual(cancel_order({ order_id: "ORD-19877", reason: "x" }, orders), { order_id: "ORD-19877", status: "cancelled" });
  assert.equal(orders["ORD-19877"].status, "cancelled");
});

test("cancelling twice gives ALREADY_CANCELLED", () => {
  const orders = sampleOrders();
  const input = { order_id: "ORD-13215", reason: "Ordered twice" };
  cancel_order(input, orders);
  assert.equal(code(cancel_order(input, orders)), "ALREADY_CANCELLED");
});

test("bad input", () => {
  const bad: unknown[] = [
    undefined,
    null,
    {},
    { order_id: "ORD-13215" },
    { order_id: "ORD-1321", reason: "x" },
    { order_id: "ORD-132150", reason: "x" },
    { order_id: "ord-13215", reason: "x" },
    { order_id: " ORD-13215", reason: "x" },
    { order_id: 13215, reason: "x" },
    { order_id: "ORD-13215", reason: "" },
    { order_id: "ORD-13215", reason: " \t\n" },
    { order_id: "ORD-13215", reason: 5 },
  ];
  for (const input of bad) assert.equal(code(cancel_order(input, sampleOrders())), "INVALID_INPUT", JSON.stringify(input));
});

test("input is checked before the order is looked up", () => {
  assert.equal(code(cancel_order({ order_id: "ORD-00000", reason: " " }, sampleOrders())), "INVALID_INPUT");
});

test("every error has the required fields and changes nothing", () => {
  const orders = sampleOrders();
  for (const input of [{}, { order_id: "ORD-00000", reason: "x" }, { order_id: "ORD-58911", reason: "x" }, { order_id: "ORD-12186", reason: "x" }]) {
    const r = cancel_order(input, orders);
    assert.ok("isError" in r);
    assert.deepEqual(Object.keys(r), ["isError", "code", "message", "next_step", "retryable"]);
    assert.equal(r.isError, true);
    assert.equal(r.retryable, false);
    assert.ok(r.message && r.next_step);
  }
  assert.deepEqual(orders, sampleOrders());
});

test("NOT_CANCELLABLE names the current status", () => {
  for (const [order_id, status] of [["ORD-85242", "delivered"], ["ORD-12186", "shipped"]]) {
    const r = cancel_order({ order_id, reason: "x" }, sampleOrders());
    assert.ok("isError" in r && r.message.includes(status));
  }
});
