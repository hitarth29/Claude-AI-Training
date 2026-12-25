import type { Orders } from "./cancel-order.js";

/** A fresh copy each time, because cancelling changes the orders. */
export const sampleOrders = (): Orders => ({
  "ORD-13215": { customer: "Shah Electronics", status: "processing" },
  "ORD-58911": { customer: "Mehta Foods", status: "cancelled" },
  "ORD-85242": { customer: "Patel Traders", status: "delivered" },
  "ORD-12186": { customer: "Joshi Textiles", status: "shipped" },
  "ORD-19877": { customer: "Desai Motors", status: "pending" },
});

export const calls = [
  { order_id: "ORD-13215", reason: "Customer ordered twice" },
  { order_id: "ORD-58911", reason: "Duplicate request" },
  { reason: "Wrong item" },
  { order_id: "ORD-68527", reason: "Not needed" },
  { order_id: "ORD-85242", reason: "Late delivery" },
  { order_id: "ORD-19877", reason: "Price too high" },
  { order_id: "ord19877", reason: "Address change" },
  { order_id: "ORD-12186", reason: "   " },
];
