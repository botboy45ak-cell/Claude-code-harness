import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { teamRoster, runTeam } from "../server/team.mjs";

test("team roster never invents providers; one model can run separate specialist contexts", () => {
  const lead = {
    id: "a",
    provider: "openai",
    name: "Lead",
    kind: "api",
    apiKey: "test",
    model: "model",
  };
  const all = new Map([
    ["a", lead],
    ["manual", { id: "manual", kind: "manual" }],
  ]);
  assert.equal(teamRoster(all, lead)[0].connection, "a");
  assert.throws(() => teamRoster(all, lead, ["unknown"]), /unavailable/);
  assert.throws(() => teamRoster(all, { kind: "manual" }), /requires/);
  assert.throws(() => teamRoster(all, lead, ["a", "a", "a"]), /two/);
});
test("real provider loops delegate, isolate specialist changes, then let the lead review", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "forge-team-"));
  const original = globalThis.fetch;
  const c = {
    id: "openai",
    provider: "openai",
    kind: "api",
    name: "Test",
    model: "test",
    url: "https://provider.invalid/v1",
    apiKey: "test-secret",
  };
  const connections = new Map([[c.id, c]]);
  const call = (name, args) => ({
    role: "assistant",
    content: null,
    tool_calls: [
      {
        id: `call-${name}`,
        type: "function",
        function: { name, arguments: JSON.stringify(args) },
      },
    ],
  });
  const replies = [
    call("delegate_task", {
      member: "specialist-1",
      task: "Propose an implementation",
    }),
    call("propose_file", { path: "main.js", content: "unreviewed" }),
    { role: "assistant", content: "Suggestion only. Tests were not run." },
    call("propose_file", { path: "main.js", content: "reviewed by lead" }),
    {
      role: "assistant",
      content: "I reviewed the suggestion; approve the final change.",
    },
  ];
  const requests = [];
  const job = {
    id: "test",
    root,
    prompt: "Build",
    output: "",
    proposals: [],
    signal: new AbortController().signal,
    team: teamRoster(connections, c),
  };
  globalThis.fetch = async (url, options) => {
    requests.push(JSON.parse(options.body));
    if (requests.length === 4)
      assert.equal(
        job.proposals.length,
        0,
        "worker must not modify lead proposals",
      );
    return new Response(
      JSON.stringify({ choices: [{ message: replies.shift() }] }),
      { status: 200 },
    );
  };
  try {
    await runTeam(c, connections, job);
    assert.equal(requests.length, 5);
    assert(requests[0].tools.some((t) => t.function.name === "delegate_task"));
    assert(!requests[1].tools.some((t) => t.function.name === "delegate_task"));
    assert.equal(job.proposals.length, 1);
    assert.equal(job.proposals[0].content, "reviewed by lead");
    assert.equal(job.teamEvents[0].status, "complete");
    assert.equal(
      await fs.stat(path.join(root, "main.js")).catch(() => null),
      null,
    );
    assert(!JSON.stringify(job.teamEvents).includes(c.apiKey));
  } finally {
    globalThis.fetch = original;
    await fs.rm(root, { recursive: true, force: true });
  }
});
test("delegation budgets, failures and cancellation stay visible to the lead", async () => {
  const c = { id: "a", name: "A", kind: "local", model: "test" },
    connections = new Map([["a", c]]);
  const job = {
    prompt: "test",
    root: "/tmp",
    output: "",
    proposals: [],
    signal: new AbortController().signal,
    team: teamRoster(connections, c),
  };
  let workerCalls = 0;
  await runTeam(
    c,
    connections,
    job,
    [],
    async (connection, child, history, options) => {
      if (!options.tools) {
        workerCalls++;
        throw new Error("worker unavailable");
      }
      for (let i = 0; i < 4; i++)
        await assert.rejects(
          () =>
            options.callTool("delegate_task", {
              member: "specialist-1",
              task: "work",
            }),
          /unavailable/,
        );
      await assert.rejects(
        () =>
          options.callTool("delegate_task", {
            member: "specialist-1",
            task: "work",
          }),
        /budget/,
      );
    },
  );
  assert.equal(workerCalls, 4);
  assert(job.teamEvents.every((e) => e.status === "error"));
});

test("cancelled teams do not spend a specialist call", async () => {
  const c = { id: "a", name: "A", kind: "local" },
    all = new Map([["a", c]]),
    controller = new AbortController();
  const job = {
    prompt: "test",
    root: "/tmp",
    proposals: [],
    signal: controller.signal,
    team: teamRoster(all, c),
  };
  let spent = 0;
  controller.abort();
  await runTeam(
    c,
    all,
    job,
    [],
    async (connection, child, history, options) => {
      if (!options.tools) {
        spent++;
        return;
      }
      await assert.rejects(
        () =>
          options.callTool("delegate_task", {
            member: "specialist-1",
            task: "work",
          }),
        (error) => error.name === "AbortError",
      );
    },
  );
  assert.equal(spent, 0);
});
