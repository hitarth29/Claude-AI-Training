export type Status = "pending" | "processing" | "shipped" | "delivered" | "cancelled";
export type Orders = Record<string, { customer: string; status: Status }>;

export type ErrorCode = "INVALID_INPUT" | "NOT_FOUND" | "ALREADY_CANCELLED" | "NOT_CANCELLABLE";

export interface ToolError {
  isError: true;
  code: ErrorCode;
  message: string;
  next_step: string;
  retryable: false;
}

export type Result = ToolError | { order_id: string; status: "cancelled" };

const fail = (code: ErrorCode, message: string, next_step: string): ToolError => ({
  isError: true,
  code,
  message,
  next_step,
  retryable: false,
});

/** MCP-style handler for cancel_order. Changes `orders` only when the cancellation succeeds. */
export function cancel_order(input: unknown, orders: Orders): Result {
  const { order_id, reason } = (input ?? {}) as { order_id?: unknown; reason?: unknown };

  // 1) Input. Both fields are checked so the model can fix everything in one go.
  const problems: string[] = [];
  const fixes: string[] = [];
  if (order_id === undefined || order_id === "") {
    problems.push("order_id is missing.");
    fixes.push("Add order_id as ORD- followed by 5 digits (e.g. ORD-12345); ask the user for it, do not guess.");
  } else if (typeof order_id !== "string" || !/^ORD-\d{5}$/.test(order_id)) {
    problems.push(`order_id ${JSON.stringify(order_id)} is not ORD- followed by 5 digits.`);
    fixes.push("Send order_id in upper case with the hyphen, e.g. ORD-12345; confirm the number with the user.");
  }
  if (typeof reason !== "string" || reason.trim() === "") {
    problems.push(reason === undefined ? "reason is missing." : "reason is blank or not text.");
    fixes.push("Add reason as a short sentence saying why; ask the user, do not invent one.");
  }
  if (problems.length > 0) return fail("INVALID_INPUT", problems.join(" "), fixes.join(" "));

  // 2) Existence. The ID format is already checked, so only real keys or unknown IDs reach here.
  const id = order_id as string;
  if (!Object.hasOwn(orders, id))
    return fail("NOT_FOUND", `No order ${id} exists.`, "Ask the user to check the order ID. Do not try other IDs.");

  // 3) Status.
  const order = orders[id];
  if (order.status === "cancelled")
    return fail("ALREADY_CANCELLED", `Order ${id} is already cancelled.`, "Do nothing more. Tell the user it was already cancelled.");
  if (order.status === "shipped" || order.status === "delivered")
    return fail(
      "NOT_CANCELLABLE",
      `Order ${id} cannot be cancelled because its status is '${order.status}'.`,
      `Do not call cancel_order again for this order. Tell the user it is ${order.status} and suggest a return.`,
    );

  // 4) pending or processing
  order.status = "cancelled";
  return { order_id: id, status: "cancelled" };
}
