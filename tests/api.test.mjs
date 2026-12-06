import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { createServer as createHttpServer } from "node:http";

test("API: auth, file CRUD, conflicts, connections and workspace boundaries", async () => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), "forge-api-"));
  const socket = createServer();
  socket.listen(0, "127.0.0.1");
  await once(socket, "listening");
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  const model = createHttpServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw);
    const toolResult = body.messages.at(-1)?.role === "tool";
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        choices: [
          {
            message: toolResult
              ? { role: "assistant", content: "Please review the staged file." }
              : {
                  role: "assistant",
                  content: "I will propose a change.",
                  tool_calls: [
                    {
                      id: "proposal",
                      type: "function",
                      function: {
                        name: "propose_file",
                        arguments: JSON.stringify({
                          path: "hello.txt",
                          content: "agent update",
                        }),
                      },
                    },
                  ],
                },
          },
        ],
      }),
    );
  });
  model.listen(0, "127.0.0.1");
  await once(model, "listening");
  const child = spawn(process.execPath, ["server/index.mjs"], {
    env: {
      ...process.env,
      PORT: String(port),
      NODE_ENV: "production",
      FORGE_WORKSPACE: temp,
      FORGE_ALLOWED_ROOT: temp,
      FORGE_DATA_DIR: path.join(temp, ".forge"),
      FORGE_ACCESS_TOKEN: "test-secret",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  const ready = new Promise((resolve, reject) => {
    child.stdout.on("data", (chunk) => {
      output += chunk;
      if (output.includes("Forge is ready")) resolve();
    });
    child.stderr.on("data", (chunk) => {
      output += chunk;
    });
    child.on("error", reject);
    child.on("exit", (code) =>
      reject(new Error(`Server exited ${code}: ${output}`)),
    );
  });
  const timeout = setTimeout(() => child.kill(), 20000);
  const request = async (route, method = "GET", body, headers = {}) => {
    const res = await fetch(`http://127.0.0.1:${port}/api${route}`, {
      method,
      headers: {
        Authorization: "Bearer test-secret",
        "Content-Type": "application/json",
        "X-Forge-Client": "ide",
        ...headers,
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: res.status, data: await res.json() };
  };
  try {
    await ready;
    assert.equal(
      (await request("/bootstrap", "GET", null, { Authorization: "" })).status,
      401,
    );
    assert.equal((await request("/bootstrap")).data.workspace, temp);
    assert.equal(
      (
        await request("/file", "POST", {
          path: "hello.txt",
          content: "hello",
          expected: null,
        })
      ).status,
      200,
    );
    assert.equal((await request("/file?path=hello.txt")).data.content, "hello");
    assert.equal(
      (
        await request("/file", "POST", {
          path: "hello.txt",
          content: "overwrite",
          expected: null,
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await request("/file", "POST", {
          path: "hello.txt",
          content: "new",
          expected: "hello",
        })
      ).status,
      200,
    );
    assert.equal(
      (await request("/file", "POST", { path: "../escape.txt", content: "no" }))
        .status,
      400,
    );
    assert.equal(
      (await request("/file", "POST", { path: ".env", content: "no" })).status,
      400,
    );
    assert.equal(
      (
        await request(
          "/file",
          "POST",
          { path: "x", content: "no" },
          { Origin: "https://evil.invalid" },
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await request(
          "/file",
          "POST",
          { path: "x", content: "no" },
          { "X-Forge-Client": "" },
        )
      ).status,
      403,
    );
    assert.equal(
      (await request("/workspace", "POST", { path: "/" })).status,
      400,
    );
    assert.equal(
      (await request("/connections", "POST", { provider: "openrouter" }))
        .status,
      400,
    );
    const config = await request("/connections", "POST", {
      provider: "openrouter",
      apiKey: "must-not-leak",
      model: "openrouter/free",
    });
    assert.equal(config.status, 200);
    assert.equal(JSON.stringify(config.data).includes("must-not-leak"), false);
    assert.equal(
      JSON.stringify((await request("/bootstrap")).data).includes(
        "must-not-leak",
      ),
      false,
    );
    assert.equal(
      (
        await request("/connections", "POST", {
          provider: "ollama",
          url: "http://169.254.169.254/v1",
        })
      ).status,
      400,
    );
    assert.equal(
      (await request("/connections", "POST", { provider: "manual" })).status,
      200,
    );
    assert.equal(
      (
        await request("/jobs", "POST", {
          connection: "manual",
          prompt: "hello",
        })
      ).status,
      400,
    );
    assert.equal(
      (await request("/connections/openrouter", "DELETE", {})).status,
      200,
    );
    assert.equal(
      (await request("/connections", "POST", { provider: "missing" })).status,
      400,
    );
    assert.equal(
      (
        await request("/connections", "POST", {
          provider: "ollama",
          model: "mock",
          url: `http://127.0.0.1:${model.address().port}/v1`,
        })
      ).status,
      200,
    );
    const run = async () => {
      const started = await request("/jobs", "POST", {
        connection: "ollama",
        prompt: "Propose a small improvement",
      });
      assert.equal(started.status, 200);
      for (let attempt = 0; attempt < 100; attempt++) {
        const state = (await request(`/jobs/${started.data.id}`)).data;
        if (state.status !== "running") {
          assert.equal(state.status, "complete", state.error);
          return state;
        }
        await new Promise((resolve) => setTimeout(resolve, 15));
      }
      assert.fail("Mock task did not finish");
    };
    const job = await run();
    assert.equal(job.proposals.length, 1);
    assert.equal(
      await fs.readFile(path.join(temp, "hello.txt"), "utf8"),
      "new",
    );
    const reviewRoute = `/jobs/${job.id}/proposals/${job.proposals[0].id}`;
    assert.equal(
      (await request(reviewRoute, "POST", { action: "approve" })).status,
      200,
    );
    assert.equal(
      await fs.readFile(path.join(temp, "hello.txt"), "utf8"),
      "agent update",
    );
    assert.equal(
      (await request(reviewRoute, "POST", { action: "approve" })).status,
      404,
    );
    const second = await run();
    await fs.writeFile(path.join(temp, "hello.txt"), "external edit");
    const secondRoute = `/jobs/${second.id}/proposals/${second.proposals[0].id}`;
    assert.equal(
      (await request(secondRoute, "POST", { action: "approve" })).status,
      409,
    );
    assert.equal(
      await fs.readFile(path.join(temp, "hello.txt"), "utf8"),
      "external edit",
    );
    assert.equal(
      (await request(secondRoute, "POST", { action: "reject" })).status,
      200,
    );
  } finally {
    clearTimeout(timeout);
    child.kill();
    if (child.exitCode === null) await once(child, "exit");
    await new Promise((resolve) => model.close(resolve));
    await fs.rm(temp, { recursive: true, force: true });
  }
});
