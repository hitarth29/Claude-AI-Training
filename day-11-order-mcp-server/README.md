# Order system MCP server (Day 11)

A small MCP server (TypeScript, stdio) for a sample order system. The data is fictional and lives in memory, so it resets when the server restarts.

## Tools

| Tool | Input | What it does |
|---|---|---|
| `get_order` | `order_id` (`ORD-1234`) | Returns one order with items and total. Read-only. |
| `list_orders_by_customer` | `customer_id` (`CUST-123`), optional `status`, `limit` (1-50) | Lists a customer's orders, newest first. Read-only. |
| `cancel_order` | `order_id`, `reason` (5-200 characters) | Cancels a `pending` or `processing` order. Destructive. |

Descriptions and JSON input schemas are in `src/tools.ts`.

## Errors

Bad input and business-rule failures come back as a tool result with `isError: true` (MCP's name for what the Claude API calls `is_error`), so the model can read it and recover:

```json
{
  "error_code": "INVALID_INPUT",
  "message": "Invalid arguments for get_order. Nothing was changed.",
  "details": ["'order_id' must look like ORD-1001."],
  "hint": "Fix the arguments listed in 'details' and call the tool again."
}
```

Codes: `INVALID_INPUT`, `ORDER_NOT_FOUND`, `CUSTOMER_NOT_FOUND`, `ORDER_NOT_CANCELLABLE`. Calling a tool that does not exist is a protocol error, not a tool result.

## Run

Needs Node.js 22.23.4 or later (required by the current MCP Inspector).

```
npm install
npm test            # real MCP client over stdio, 12 calls, writes logs/client-test.log
npm run inspector   # open the printed URL, connect, then use the Tools tab
```

## Sample data

Customers `CUST-001` to `CUST-004` (`CUST-004` has no orders). Orders `ORD-1001` to `ORD-1006`.

## Screenshots (MCP Inspector)

`get_order` success
![get_order success](screenshots/1-get_order-success.png)

`get_order` with bad input
![get_order bad input](screenshots/2-get_order-bad-input.png)

`list_orders_by_customer`
![list orders](screenshots/3-list_orders-success.png)

`cancel_order` refused (order already shipped)
![cancel refused](screenshots/4-cancel_order-refused.png)

`cancel_order` success
![cancel success](screenshots/5-cancel_order-success.png)
