import "dotenv/config";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import fs from "node:fs/promises";
import { listFiles, readText, writeText } from "./workspace.mjs";

const root = await fs.realpath(process.env.FORGE_WORKSPACE || process.cwd());
const writable = process.env.FORGE_MCP_WRITE === "1";
const server = new McpServer({ name: "forge-workspace", version: "0.1.0" });
const text = (content) => ({
  content: [
    {
      type: "text",
      text:
        typeof content === "string"
          ? content
          : JSON.stringify(content, null, 2),
    },
  ],
});
const tool = (name, description, schema, action, annotations) =>
  server.registerTool(
    name,
    { description, inputSchema: schema, annotations },
    async (args) => {
      try {
        return text(await action(args));
      } catch (error) {
        return { ...text(error.message), isError: true };
      }
    },
  );
tool(
  "list_files",
  "List files within the Forge workspace. Credential files, Git internals, and symlinks are excluded.",
  {},
  () => listFiles(root),
  { readOnlyHint: true },
);
tool(
  "read_file",
  "Read a UTF-8 text file within the Forge workspace.",
  { path: z.string().min(1) },
  (args) => readText(root, args.path),
  { readOnlyHint: true },
);
if (writable)
  tool(
    "write_file",
    "Create or replace a workspace file immediately. Obtain user approval in the MCP client before calling. No Forge UI review step exists for MCP writes.",
    { path: z.string().min(1), content: z.string().max(524288) },
    async (args) => {
      await writeText(root, args.path, args.content);
      return `Saved ${args.path}`;
    },
    { readOnlyHint: false, destructiveHint: true },
  );
console.error(
  `Forge MCP: ${root} (${writable ? "writes enabled" : "read only"})`,
);
await server.connect(new StdioServerTransport());
