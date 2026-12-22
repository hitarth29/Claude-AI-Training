import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ErrorCode, ListToolsRequestSchema, McpError } from "@modelcontextprotocol/sdk/types.js";
import { callTool, isTool, tools } from "./tools.js";

// The low-level Server is used so the JSON Schemas and error messages are exactly the ones written in tools.ts.
const server = new Server({ name: "order-system", version: "1.0.0" }, { capabilities: { tools: {} } });

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args = {} } = request.params;
  // An unknown tool is a protocol error; bad input to a real tool is an isError result.
  if (!isTool(name)) throw new McpError(ErrorCode.InvalidParams, `Unknown tool: ${name}`);
  return callTool(name, args);
});

await server.connect(new StdioServerTransport());
console.error("order-system MCP server running on stdio"); // stdout is reserved for the protocol
