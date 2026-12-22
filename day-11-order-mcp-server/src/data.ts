export type OrderStatus = "pending" | "processing" | "shipped" | "delivered" | "cancelled";

export interface Order {
  order_id: string;
  customer_id: string;
  status: OrderStatus;
  created_at: string; // YYYY-MM-DD
  currency: "INR";
  items: { sku: string; name: string; quantity: number; unit_price: number }[];
  total: number;
  cancel_reason?: string;
}

/** Fictional sample data. It lives in memory, so changes are lost when the server stops. */
export const customers = new Map<string, string>([
  ["CUST-001", "Asha Mehta"],
  ["CUST-002", "Ravi Kumar"],
  ["CUST-003", "Neha Shah"],
  ["CUST-004", "Imran Khan"], // has no orders
]);

const order = (
  order_id: string,
  customer_id: string,
  status: OrderStatus,
  created_at: string,
  items: Order["items"],
): Order => ({
  order_id,
  customer_id,
  status,
  created_at,
  currency: "INR",
  items,
  total: items.reduce((sum, i) => sum + i.quantity * i.unit_price, 0),
});

export const orders = new Map<string, Order>(
  [
    order("ORD-1001", "CUST-001", "delivered", "2026-11-28", [{ sku: "KB-01", name: "Keyboard", quantity: 1, unit_price: 1499 }]),
    order("ORD-1002", "CUST-001", "shipped", "2026-12-12", [{ sku: "MS-02", name: "Mouse", quantity: 2, unit_price: 699 }]),
    order("ORD-1003", "CUST-001", "pending", "2026-12-20", [{ sku: "MN-24", name: "24-inch monitor", quantity: 1, unit_price: 10999 }]),
    order("ORD-1004", "CUST-002", "processing", "2026-12-19", [{ sku: "HD-07", name: "Headset", quantity: 1, unit_price: 2299 }]),
    order("ORD-1005", "CUST-002", "cancelled", "2026-12-01", [{ sku: "WC-03", name: "Webcam", quantity: 1, unit_price: 1899 }]),
    order("ORD-1006", "CUST-003", "pending", "2026-12-21", [{ sku: "CB-11", name: "USB-C cable", quantity: 3, unit_price: 299 }]),
  ].map((o) => [o.order_id, o]),
);
