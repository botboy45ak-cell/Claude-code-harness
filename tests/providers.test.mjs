import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { runApi, checkCli } from "../server/providers.mjs";

const response = (data) => ({ ok: true, json: async () => data });
test("OpenAI-compatible loop reads files, stages writes, and never applies them", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "forge-provider-"));
  const originalFetch = globalThis.fetch;
  const calls = [];
  let turn = 0;
  await fs.writeFile(path.join(root, "index.js"), "old\n");
  globalThis.fetch = async (url, options) => {
    calls.push({ url, ...options, body: JSON.parse(options.body) });
    turn++;
    if (turn === 1)
      return response({
        choices: [
          {
            message: {
              role: "assistant",
              content: null,
              tool_calls: [
                {
                  id: "a",
                  type: "function",
                  function: {
                    name: "read_file",
                    arguments: JSON.stringify({ path: "index.js" }),
                  },
                },
              ],
            },
          },
        ],
      });
    if (turn === 2)
      return response({
        choices: [
          {
            message: {
              role: "assistant",
              content: "Here is a proposal.",
              tool_calls: [
                {
                  id: "b",
                  type: "function",
                  function: {
                    name: "propose_file",
                    arguments: JSON.stringify({
                      path: "index.js",
                      content: "new\n",
                    }),
                  },
                },
              ],
            },
          },
        ],
      });
    return response({
      choices: [
        {
          message: { role: "assistant", content: "Please review the change." },
        },
      ],
    });
  };
  try {
    const job = {
      root,
      prompt: "Improve the code",
      output: "",
      proposals: [],
      signal: new AbortController().signal,
    };
    await runApi(
      {
        provider: "openrouter",
        apiKey: "test-key",
        model: "test-model",
        url: "https://example.invalid/v1",
      },
      job,
    );
    assert.equal(calls.length, 3);
    assert.equal(calls[0].headers.Authorization, "Bearer test-key");
    assert.equal(calls[0].body.model, "test-model");
    assert.equal(calls[1].body.messages.at(-1).content, "old\n");
    assert.equal(job.proposals[0].before, "old\n");
    assert.equal(job.proposals[0].status, "pending");
    assert.equal(
      await fs.readFile(path.join(root, "index.js"), "utf8"),
      "old\n",
    );
    assert.match(job.output, /review/);
  } finally {
    globalThis.fetch = originalFetch;
    await fs.rm(root, { recursive: true, force: true });
  }
});
test("Anthropic tool use is converted to tool_result messages", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "forge-anthropic-"));
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    const body = JSON.parse(options.body);
    calls.push({ url, body, headers: options.headers });
    return calls.length === 1
      ? response({
          content: [
            { type: "tool_use", id: "tool-1", name: "list_files", input: {} },
          ],
        })
      : response({
          content: [{ type: "text", text: "The project is empty." }],
        });
  };
  try {
    const job = {
      root,
      prompt: "Inspect",
      output: "",
      proposals: [],
      signal: new AbortController().signal,
    };
    await runApi(
      {
        provider: "anthropic",
        apiKey: "private",
        model: "model",
        url: "https://example.invalid/v1",
      },
      job,
    );
    assert.equal(calls[0].headers["x-api-key"], "private");
    assert.equal(calls[0].body.tools[0].input_schema.type, "object");
    assert.equal(calls[1].body.messages.at(-1).content[0].type, "tool_result");
    assert.match(job.output, /empty/);
  } finally {
    globalThis.fetch = originalFetch;
    await fs.rm(root, { recursive: true, force: true });
  }
});
test("provider errors remain errors, with no fallback to another provider", async () => {
  const originalFetch = globalThis.fetch;
  let count = 0;
  globalThis.fetch = async () => {
    count++;
    return { ok: false, status: 401, text: async () => "Invalid key" };
  };
  try {
    await assert.rejects(
      () =>
        runApi(
          {
            provider: "openai",
            apiKey: "bad",
            model: "model",
            url: "https://example.invalid/v1",
          },
          { prompt: "Hi", output: "", signal: new AbortController().signal },
        ),
      /401/,
    );
    assert.equal(count, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
test("missing CLI is reported without executing a shell", async () => {
  assert.equal((await checkCli("forge-nonexistent-test-cli")).installed, false);
});
