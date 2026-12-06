import test from "node:test";
import assert from "node:assert/strict";
import { createRelay } from "../server/relay.mjs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
const deviceToken = "d".repeat(40),
  mcpToken = "m".repeat(40);
test("MCP relay uses distinct credentials, dispatches once and returns phone results", async () => {
  assert.throws(
    () => createRelay({ deviceToken, mcpToken: deviceToken }),
    /distinct/,
  );
  const relay = createRelay({ deviceToken, mcpToken, timeout: 2000 });
  const listener = relay.app.listen(0, "127.0.0.1");
  await new Promise((r) => listener.once("listening", r));
  const base = `http://127.0.0.1:${listener.address().port}`;
  const device = (route, body = {}) =>
    fetch(base + route, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${deviceToken}`,
      },
      body: JSON.stringify(body),
    });
  const client = new Client({ name: "test-client", version: "1" });
  try {
    assert.equal((await fetch(base + "/device/info")).status, 401);
    assert.equal(
      (
        await fetch(base + "/mcp", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${deviceToken}`,
            "Content-Type": "application/json",
          },
          body: "{}",
        })
      ).status,
      401,
    );
    await device("/device/poll");
    await client.connect(
      new StreamableHTTPClientTransport(new URL(base + "/mcp"), {
        requestInit: { headers: { Authorization: `Bearer ${mcpToken}` } },
      }),
    );
    const tools = await client.listTools();
    assert(tools.tools.some((t) => t.name === "propose_file"));
    assert(!tools.tools.some((t) => t.name === "write_file"));
    const result = client.callTool({
      name: "request_command",
      arguments: { command: "ls -la" },
    });
    let request;
    for (let i = 0; i < 80; i++) {
      request = await (await device("/device/poll")).json();
      if (!request.id) {
        await new Promise((r) => setTimeout(r, 5));
        continue;
      }
      break;
    }
    assert.equal(request.tool, "request_command");
    assert.equal(
      (await (await device("/device/poll")).json()).idle,
      true,
      "delivered requests cannot be dispatched twice",
    );
    await device(`/device/result/${request.id}`, {
      result: {
        id: "approval-1",
        status: "awaiting_phone_approval",
        executed: false,
      },
    });
    const completed = await result;
    assert.equal(JSON.parse(completed.content[0].text).executed, false);
    assert.equal(
      (await device(`/device/result/${request.id}`, { result: {} })).status,
      404,
    );
  } finally {
    await client.close();
    relay.close();
    await new Promise((r) => listener.close(r));
  }
});
test("offline phones fail rather than pretending a tool ran", async () => {
  const relay = createRelay({ deviceToken, mcpToken });
  try {
    await assert.rejects(() => relay.call("list_files", {}), /offline/);
  } finally {
    relay.close();
  }
});
