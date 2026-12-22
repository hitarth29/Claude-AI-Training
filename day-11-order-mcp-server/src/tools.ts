import { Ajv, type ErrorObject, type ValidateFunction } from "ajv";
import type { CallToolResult, Tool } from "@modelcontextprotocol/sdk/types.js";
import { customers, orders, type Order } from "./data.js";

const ORDER_ID = {
  type: "string",
  pattern: "^ORD-\\d{4}$",
  description: "Order ID in the form ORD-1234 (upper case, four digits), e.g. ORD-1003.",
} as const;

const CANCELLABLE = ["pending", "processing"];

export const tools: Tool[] = [
  {
    name: "get_order",
    title: "Get order",
    description:
      "Look up ONE order by its order ID and return its status, date, items and total in INR. " +
      "Use it when you already know the order ID. If you only know the customer, call list_orders_by_customer first. " +
      "It does not return delivery tracking or payment details.",
    inputSchema: {
      type: "object",
      properties: { order_id: ORDER_ID },
      required: ["order_id"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: "list_orders_by_customer",
    title: "List a customer's orders",
    description:
      "List the orders of one customer, newest first, as short summaries (order ID, status, date, total in INR). " +
      "Use it to find an order ID before get_order or cancel_order. Optionally filter by status. " +
      "It cannot search by customer name, and it does not return line items (use get_order for those). " +
      "A customer with no matching orders returns an empty list, which is not an error.",
    inputSchema: {
      type: "object",
      properties: {
        customer_id: {
          type: "string",
          pattern: "^CUST-\\d{3}$",
          description: "Customer ID in the form CUST-123 (upper case, three digits), e.g. CUST-001.",
        },
        status: {
          type: "string",
          enum: ["pending", "processing", "shipped", "delivered", "cancelled"],
          description: "Return only orders with this status. Omit for all statuses.",
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 50,
          description: "Maximum number of orders to return. Default 10.",
        },
      },
      required: ["customer_id"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: "cancel_order",
    title: "Cancel order",
    description:
      "Cancel ONE order. This changes data, so call it only when the user has clearly asked to cancel that specific order. " +
      "Only orders with status 'pending' or 'processing' can be cancelled; shipped, delivered and already cancelled orders are refused. " +
      "A reason is required and is stored with the order. It does not issue a refund.",
    inputSchema: {
      type: "object",
      properties: {
        order_id: ORDER_ID,
        reason: {
          type: "string",
          minLength: 5,
          maxLength: 200,
          description: "Why the order is being cancelled, in the user's words (5 to 200 characters).",
        },
      },
      required: ["order_id", "reason"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: true },
  },
];

const ajv = new Ajv({ allErrors: true });
const validators = new Map<string, ValidateFunction>(tools.map((t) => [t.name, ajv.compile(t.inputSchema)]));

const ok = (data: object): CallToolResult => ({
  content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
});

/** A tool execution error the model can read and recover from. */
function fail(error_code: string, message: string, hint: string, details?: string[]): CallToolResult {
  return {
    isError: true,
    content: [{ type: "text", text: JSON.stringify({ error_code, message, details, hint }, null, 2) }],
  };
}

function describe(e: ErrorObject): string {
  const field = e.instancePath.slice(1);
  if (e.keyword === "required") return `'${e.params.missingProperty}' is required.`;
  if (e.keyword === "additionalProperties") return `'${e.params.additionalProperty}' is not a known argument.`;
  if (e.keyword === "enum") return `'${field}' must be one of: ${e.params.allowedValues.join(", ")}.`;
  if (e.keyword === "pattern")
    return field === "customer_id" ? "'customer_id' must look like CUST-001." : `'${field}' must look like ORD-1001.`;
  return `'${field}' ${e.message}.`;
}

const notFound = (id: string) =>
  fail("ORDER_NOT_FOUND", `No order with ID ${id}.`, "Check the ID, or call list_orders_by_customer to find it.");

const summary = ({ order_id, status, created_at, total, currency }: Order) => ({
  order_id, status, created_at, total, currency,
});

export function isTool(name: string): boolean {
  return validators.has(name);
}

export function callTool(name: string, args: Record<string, unknown>): CallToolResult {
  const validate = validators.get(name)!;
  if (!validate(args))
    return fail(
      "INVALID_INPUT",
      `Invalid arguments for ${name}. Nothing was changed.`,
      "Fix the arguments listed in 'details' and call the tool again.",
      validate.errors!.map(describe),
    );

  if (name === "get_order") {
    const id = args.order_id as string;
    const order = orders.get(id);
    return order ? ok(order) : notFound(id);
  }

  if (name === "list_orders_by_customer") {
    const { customer_id, status, limit = 10 } = args as { customer_id: string; status?: string; limit?: number };
    const customer_name = customers.get(customer_id);
    if (!customer_name)
      return fail("CUSTOMER_NOT_FOUND", `No customer with ID ${customer_id}.`, "Ask the user to confirm the customer ID.");
    const matches = [...orders.values()]
      .filter((o) => o.customer_id === customer_id && (!status || o.status === status))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    return ok({ customer_id, customer_name, total_matches: matches.length, orders: matches.slice(0, limit).map(summary) });
  }

  // cancel_order
  const { order_id, reason } = args as { order_id: string; reason: string };
  const order = orders.get(order_id);
  if (!order) return notFound(order_id);
  if (!CANCELLABLE.includes(order.status))
    return fail(
      "ORDER_NOT_CANCELLABLE",
      `Order ${order_id} is '${order.status}' and cannot be cancelled.`,
      order.status === "cancelled"
        ? "No action is needed. Tell the user it was already cancelled."
        : "Do not retry. Tell the user; a return may be possible instead.",
    );
  order.status = "cancelled";
  order.cancel_reason = reason;
  return ok({ cancelled: true, order: summary(order), reason });
}
