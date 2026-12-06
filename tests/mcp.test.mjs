import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

for (const writable of [false, true]) {
  test(`MCP stdio round trip (${writable ? "writes enabled" : "read only"})`, async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "forge-mcp-"));
    await fs.writeFile(path.join(root, "hello.txt"), "Hello MCP");
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: ["server/mcp.mjs"],
      env: {
        ...process.env,
        FORGE_WORKSPACE: root,
        FORGE_MCP_WRITE: writable ? "1" : "0",
      },
      stderr: "pipe",
    });
    const client = new Client({ name: "forge-tests", version: "1.0.0" });
    try {
      await client.connect(transport);
      const tools = await client.listTools();
      assert.equal(
        tools.tools.some((t) => t.name === "write_file"),
        writable,
      );
      const read = await client.callTool({
        name: "read_file",
        arguments: { path: "hello.txt" },
      });
      assert.equal(read.content[0].text, "Hello MCP");
      const traversal = await client.callTool({
        name: "read_file",
        arguments: { path: "../outside.txt" },
      });
      assert.equal(traversal.isError, true);
      if (writable) {
        const result = await client.callTool({
          name: "write_file",
          arguments: { path: "new.txt", content: "Created via MCP" },
        });
        assert.equal(result.isError, undefined);
        assert.equal(
          await fs.readFile(path.join(root, "new.txt"), "utf8"),
          "Created via MCP",
        );
      }
    } finally {
      await client.close();
      await fs.rm(root, { recursive: true, force: true });
    }
  });
}
