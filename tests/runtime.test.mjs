import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";

async function host(root, commands = false) {
  const child = spawn(process.execPath, ["server/index.mjs", "--production"], {
    env: {
      ...process.env,
      PORT: "0",
      FORGE_BIND: "127.0.0.1",
      FORGE_WORKSPACE: root,
      FORGE_ALLOWED_ROOT: root,
      FORGE_DATA_DIR: path.join(root, ".forge"),
      FORGE_VAULT_KEY: "ab".repeat(32),
      FORGE_ACCESS_TOKEN: "runtime-test-token",
      FORGE_ENABLE_COMMANDS: commands ? "1" : "0",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  const port = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error("Runtime startup timed out"));
    }, 10000);
    child.stdout.on("data", (data) => {
      log += data.toString();
      const match = log.match(/ready on port (\d+)/);
      if (match) {
        clearTimeout(timeout);
        resolve(Number(match[1]));
      }
    });
    child.stderr.on("data", (data) => {
      log += data.toString();
    });
    child.on("exit", (code) => {
      clearTimeout(timeout);
      reject(new Error(`Runtime exited ${code}: ${log}`));
    });
  });
  return {
    async request(route, method = "GET", body) {
      const res = await fetch(`http://127.0.0.1:${port}/api${route}`, {
        method,
        headers: {
          Authorization: "Bearer runtime-test-token",
          "X-Forge-Client": "ide",
          "Content-Type": "application/json",
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      return { status: res.status, data: await res.json() };
    },
    async stop() {
      if (child.exitCode === null) {
        child.kill();
        await once(child, "exit");
      }
    },
  };
}
async function done(host, id) {
  for (let i = 0; i < 150; i++) {
    const result = (await host.request(`/jobs/${id}`)).data;
    if (result.status !== "running") return result;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.fail("Task did not finish");
}

test("restart restores metadata and encrypted keys; checkpoints restore without overwriting stale files", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "forge-runtime-"));
  let server;
  try {
    server = await host(root);
    await server.request("/connections", "POST", {
      provider: "openrouter",
      apiKey: "private-saved-key",
      remember: true,
    });
    await server.request("/connections", "POST", {
      provider: "openai",
      apiKey: "session-secret",
    });
    await server.request("/file", "POST", {
      path: "hello.txt",
      content: "one",
      expected: null,
    });
    await server.request("/file", "POST", {
      path: "hello.txt",
      content: "two",
      expected: "one",
    });
    const versions = (await server.request("/versions?path=hello.txt")).data;
    assert.equal(versions[0].content, "one");
    assert.equal(
      (
        await server.request(`/versions/${versions[0].id}/restore`, "POST", {
          expected: "stale",
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await server.request(`/versions/${versions[0].id}/restore`, "POST", {
          expected: "two",
        })
      ).status,
      200,
    );
    assert.equal(
      await fs.readFile(path.join(root, "hello.txt"), "utf8"),
      "one",
    );
    await server.stop();
    server = await host(root);
    const bootstrap = (await server.request("/bootstrap")).data;
    assert.equal(
      bootstrap.connections.find((c) => c.id === "openrouter").needsKey,
      false,
    );
    assert.equal(
      bootstrap.connections.find((c) => c.id === "openai").needsKey,
      true,
    );
    const stored = await fs.readFile(
      path.join(root, ".forge/connections.json"),
      "utf8",
    );
    assert.equal(stored.includes("private-saved-key"), false);
    assert.equal(stored.includes("session-secret"), false);
    assert.ok((await server.request("/versions")).data.length >= 2);
    assert.equal(
      (
        await server.request("/commands", "POST", {
          approved: true,
          command: "echo no",
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await server.request("/connections", "POST", {
          provider: "__proto__",
          apiKey: "no",
        })
      ).status,
      400,
    );
  } finally {
    await server?.stop();
    await fs.rm(root, { recursive: true, force: true });
  }
});
test("commands require opt-in and approval, serialize work, can be stopped, and have recoverable history", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "forge-execution-"));
  let server;
  try {
    server = await host(root, true);
    assert.equal(
      (await server.request("/commands", "POST", { command: "echo no" }))
        .status,
      400,
    );
    const started = await server.request("/commands", "POST", {
      approved: true,
      command: "node -e \"console.log('forge-command-ok')\"",
    });
    assert.equal(started.status, 200);
    const complete = await done(server, started.data.id);
    assert.equal(complete.status, "complete");
    assert.match(complete.output, /forge-command-ok/);
    const waiting = await server.request("/commands", "POST", {
      approved: true,
      command: 'node -e "setTimeout(()=>{},120000)"',
    });
    assert.equal(
      (await server.request("/file", "POST", { path: "no.txt", content: "no" }))
        .status,
      409,
    );
    assert.equal(
      (
        await server.request("/commands", "POST", {
          approved: true,
          command: "echo no",
        })
      ).status,
      409,
    );
    await server.request(`/jobs/${waiting.data.id}/cancel`, "POST", {});
    assert.equal((await done(server, waiting.data.id)).status, "cancelled");
    await server.stop();
    server = await host(root, true);
    const saved = (await server.request("/jobs")).data;
    assert.equal(saved.length, 2);
    assert.ok(saved.every((j) => j.status !== "running"));
    assert.match(
      saved.find((j) => j.id === complete.id).output,
      /forge-command-ok/,
    );
  } finally {
    await server?.stop();
    await fs.rm(root, { recursive: true, force: true });
  }
});
