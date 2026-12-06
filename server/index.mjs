import "dotenv/config";
import express from "express";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { randomUUID, timingSafeEqual } from "node:crypto";
import {
  listFiles,
  readText,
  writeText,
  originalText,
  within,
} from "./workspace.mjs";
import { catalog, checkCli, runApi, runCli } from "./providers.mjs";
import { Storage, serializeJob, recoverJob } from "./storage.mjs";
import { runTeam, teamRoster } from "./team.mjs";
import { runCommand } from "./execution.mjs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const app = express();
const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const allowedRoot = await fs.realpath(
  process.env.FORGE_ALLOWED_ROOT || os.homedir(),
);
let workspace = await fs.realpath(
  process.env.FORGE_WORKSPACE || path.join(projectRoot, "examples/starter"),
);
if (!within(allowedRoot, workspace))
  throw new Error("FORGE_WORKSPACE must be inside FORGE_ALLOWED_ROOT.");
const storage = new Storage(
  process.env.FORGE_DATA_DIR || path.join(os.homedir(), ".forge", "state"),
  process.env.FORGE_VAULT_KEY,
);
await storage.init();
const connections = new Map(
  (await storage.read("connections", [])).map((record) => [
    record.id,
    { ...record, apiKey: storage.decrypt(record.secret) },
  ]),
);
const jobs = new Map(
  (await storage.read("jobs", [])).map((record) => [
    record.id,
    recoverJob(record),
  ]),
);
const persistConnections = () =>
  storage.write(
    "connections",
    [...connections.values()].map(({ apiKey, ...record }) => record),
  );
let storageWarning = null;
const persistJobs = async () => {
  try {
    await storage.write("jobs", [...jobs.values()].map(serializeJob));
    storageWarning = null;
  } catch (error) {
    storageWarning =
      "Task history could not be saved. Check free disk space and directory permissions.";
    throw error;
  }
};
const registerJob = async (job) => {
  jobs.set(job.id, job);
  try {
    await persistJobs();
  } catch (error) {
    jobs.delete(job.id);
    throw error;
  }
};
const commandsEnabled = process.env.FORGE_ENABLE_COMMANDS === "1";
const exec = promisify(execFile);
let mutationQueue = Promise.resolve();
app.use("/api", async (req, res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const before = mutationQueue;
  let release;
  mutationQueue = new Promise((resolve) => {
    release = resolve;
  });
  await before;
  let done = false;
  const finish = () => {
    if (!done) {
      done = true;
      release();
    }
  };
  res.once("finish", finish);
  res.once("close", finish);
  next();
});
app.disable("x-powered-by");
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  const token = process.env.FORGE_ACCESS_TOKEN;
  if (token) {
    const supplied = Buffer.from(
      req.get("Authorization")?.replace(/^Bearer /, "") || "",
    );
    const expected = Buffer.from(token);
    if (
      supplied.length !== expected.length ||
      !timingSafeEqual(supplied, expected)
    )
      return res.status(401).json({
        error: "Enter your Forge access token to connect to this server.",
      });
  }
  if (!["GET", "HEAD"].includes(req.method)) {
    if (req.get("X-Forge-Client") !== "ide" || !req.is("application/json"))
      return res
        .status(403)
        .json({ error: "Only the Forge interface can make this request." });
    const origin = req.get("Origin");
    const hosts = [
      req.get("host"),
      req.get("x-forwarded-host")?.split(",")[0].trim(),
    ].filter(Boolean);
    if (origin && !hosts.includes(new URL(origin).host))
      return res
        .status(403)
        .json({ error: "Cross-origin requests are not allowed." });
  }
  next();
});
app.use(express.json({ limit: "2mb" }));
const publicConnections = () =>
  [...connections.values()].map(({ apiKey, secret, ...rest }) => ({
    ...rest,
    needsKey: rest.kind === "api" && !apiKey,
  }));
const publicJob = (job) => ({
  id: job.id,
  status: job.status,
  output: job.output,
  activity: job.activity,
  error: job.error,
  proposals: job.proposals,
  provider: job.provider,
  prompt: job.prompt,
  root: job.root,
  created: job.created,
  kind: job.kind,
  exitCode: job.exitCode,
  team: job.team,
  teamEvents: job.teamEvents,
});
function busy() {
  return [...jobs.values()].some((j) => j.status === "running");
}
app.get("/api/bootstrap", (req, res) =>
  res.json({
    workspace,
    name: path.basename(workspace),
    allowedRoot,
    authenticatedHost: Boolean(process.env.FORGE_ACCESS_TOKEN),
    storageWarning,
    connections: publicConnections(),
    serverLocation: projectRoot,
    platform: process.platform,
    runtime: process.env.FORGE_DESKTOP === "1" ? "desktop" : "server",
    capabilities: {
      commands: commandsEnabled,
      git: true,
      checkpoints: true,
      persistentJobs: true,
      vault: Boolean(storage.key),
      folderPicker: process.env.FORGE_DESKTOP === "1",
    },
  }),
);
app.get("/api/files", async (req, res) => res.json(await listFiles(workspace)));
app.get("/api/file", async (req, res) =>
  res.json({
    path: req.query.path,
    content: await readText(workspace, req.query.path),
  }),
);
app.post("/api/file", async (req, res) => {
  if (busy())
    return res.status(409).json({
      error: "Wait for the current task to finish before editing files.",
    });
  const before = await originalText(workspace, req.body.path);
  if (Object.hasOwn(req.body, "expected") && before !== req.body.expected)
    return res.status(409).json({
      error:
        "This file changed on disk. Reopen it before saving to avoid overwriting changes.",
    });
  await storage.checkpoint(workspace, req.body.path, before);
  await writeText(workspace, req.body.path, req.body.content);
  res.json({ ok: true });
});
app.post("/api/workspace", async (req, res) => {
  if (busy())
    return res
      .status(409)
      .json({ error: "Stop the current task before switching workspaces." });
  if (typeof req.body.path !== "string")
    throw new Error("Enter a folder path.");
  const next = await fs.realpath(
    path.resolve(req.body.path.replace(/^~(?=$|[\\/])/, os.homedir())),
  );
  if (!within(allowedRoot, next))
    throw new Error(
      `Choose a folder inside ${allowedRoot}, or change FORGE_ALLOWED_ROOT when starting Forge.`,
    );
  if (!(await fs.stat(next)).isDirectory())
    throw new Error("Choose an existing directory.");
  workspace = next;
  res.json({ workspace, name: path.basename(workspace) });
});
app.get("/api/agents", async (req, res) => {
  const [claude, antigravity] = await Promise.all([
    checkCli("claude"),
    checkCli("agy"),
  ]);
  res.json({ claude, antigravity });
});
app.post("/api/connections", async (req, res) => {
  const { provider, model, url, remember = false } = req.body;
  const apiKey = req.body.apiKey || connections.get(provider)?.apiKey || "";
  if (busy())
    return res
      .status(409)
      .json({ error: "Stop the current task before changing a connection." });
  const def =
    typeof provider === "string" && Object.hasOwn(catalog, provider)
      ? catalog[provider]
      : null;
  if (!def) throw new Error("Unknown provider.");
  if (def.kind === "api" && (typeof apiKey !== "string" || !apiKey.trim()))
    throw new Error("An API key is required for this provider.");
  let endpoint = def.url;
  if (provider === "ollama" && url) {
    const parsed = new URL(url);
    if (
      !["http:", "https:"].includes(parsed.protocol) ||
      parsed.username ||
      parsed.password
    )
      throw new Error("Use an HTTP endpoint without credentials in the URL.");
    if (!["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname))
      throw new Error("This release only permits a local Ollama endpoint.");
    endpoint = parsed.toString().replace(/\/$/, "");
  }
  if (def.kind === "cli") {
    const result = await checkCli(def.command);
    if (!result.installed)
      throw new Error(
        `${def.name} was not found on the server. Install and sign in to its official CLI on the same machine running Forge.`,
      );
  }
  const connection = {
    id: provider,
    provider,
    name: def.name,
    kind: def.kind,
    apiKey: String(apiKey).trim(),
    model: model?.trim() || def.model,
    url: endpoint,
  };
  if (remember === true && apiKey)
    connection.secret = storage.encrypt(String(apiKey).trim());
  connections.set(provider, connection);
  await persistConnections();
  res.json({
    connections: publicConnections(),
    message:
      def.kind === "api" || def.kind === "local"
        ? "Configuration saved. The first task verifies the connection. Keys are session-only unless you explicitly enabled encrypted storage."
        : "Connection added.",
  });
});
app.delete("/api/connections/:id", async (req, res) => {
  if (busy())
    return res
      .status(409)
      .json({ error: "Stop your task before removing a connection." });
  connections.delete(req.params.id);
  await persistConnections();
  res.json({ connections: publicConnections() });
});
app.post("/api/jobs", async (req, res) => {
  if (busy())
    return res.status(409).json({
      error: "One task can run at a time. Stop the current task first.",
    });
  const connection = connections.get(req.body.connection);
  if (!connection) throw new Error("Choose a configured connection first.");
  if (["mcp", "manual"].includes(connection.kind))
    throw new Error(
      "Use the handoff guide for this connection. It does not run prompts inside Forge.",
    );
  if (
    typeof req.body.prompt !== "string" ||
    !req.body.prompt.trim() ||
    req.body.prompt.length > 32000
  )
    throw new Error("Enter a task under 32,000 characters.");
  if (connection.kind === "cli" && req.body.approveExternal !== true)
    throw new Error("Confirm external agent execution first.");
  if (connection.kind === "api" && !connection.apiKey)
    throw new Error(
      "Re-enter your API key in Connections. Session-only keys are cleared on restart.",
    );
  const controller = new AbortController();
  const job = {
    id: randomUUID(),
    created: new Date().toISOString(),
    kind: "agent",
    provider: connection.provider,
    root: workspace,
    prompt: req.body.prompt,
    status: "running",
    output: "",
    activity: "Starting task…",
    proposals: [],
    signal: controller.signal,
    controller,
  };
  if (req.body.team?.enabled === true)
    job.team = teamRoster(connections, connection, req.body.team.members || []);
  // Bound private task history; no provider keys are included.
  if (jobs.size >= 30) {
    const old = [...jobs.values()].find(
      (j) =>
        j.status !== "running" &&
        !j.proposals.some((p) => p.status === "pending"),
    );
    if (old) jobs.delete(old.id);
    else throw new Error("Review pending changes before creating more tasks.");
  }
  await registerJob(job);
  res.json(publicJob(job));
  const history = Array.isArray(req.body.history)
    ? req.body.history
        .filter(
          (m) =>
            m &&
            ["user", "assistant"].includes(m.role) &&
            typeof m.content === "string",
        )
        .slice(-12)
    : [];
  Promise.resolve()
    .then(() =>
      job.team
        ? runTeam(connection, connections, job, history)
        : connection.kind === "cli"
          ? runCli(connection, job)
          : runApi(connection, job, history),
    )
    .then(async () => {
      if (["api", "local"].includes(connection.kind)) {
        connection.verifiedAt = new Date().toISOString();
        await persistConnections();
      }
      job.status = "complete";
      job.activity = "Task finished";
    })
    .catch((error) => {
      job.status = controller.signal.aborted ? "cancelled" : "error";
      job.error = controller.signal.aborted ? "Task cancelled." : error.message;
      job.activity = "Stopped";
    })
    .finally(() =>
      persistJobs().catch((error) =>
        console.error("Could not persist task:", error.message),
      ),
    );
});
app.get("/api/jobs/:id", (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job)
    return res
      .status(404)
      .json({ error: "Task not found. The server may have restarted." });
  res.json(publicJob(job));
});
app.post("/api/jobs/:id/cancel", (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).json({ error: "Task not found." });
  job.controller?.abort();
  res.json({ ok: true });
});
app.post("/api/jobs/:id/proposals/:proposal", async (req, res) => {
  if (busy())
    return res.status(409).json({
      error: "Wait for the agent to finish before reviewing changes.",
    });
  const job = jobs.get(req.params.id);
  const proposal = job?.proposals.find((p) => p.id === req.params.proposal);
  if (!proposal || proposal.status !== "pending")
    return res.status(404).json({ error: "Pending proposal not found." });
  if (req.body.action === "approve") {
    if (job.root !== workspace)
      throw new Error(
        "Switch back to the original workspace before applying this change.",
      );
    if ((await originalText(job.root, proposal.path)) !== proposal.before)
      return res.status(409).json({
        error:
          "File changed since this proposal. Reject it and ask the agent to read the current file.",
      });
    await storage.checkpoint(job.root, proposal.path, proposal.before);
    await writeText(job.root, proposal.path, proposal.content);
    proposal.status = "approved";
  } else if (req.body.action === "reject") proposal.status = "rejected";
  else throw new Error("Choose approve or reject.");
  await persistJobs();
  res.json(publicJob(job));
});
app.get("/api/jobs", (req, res) =>
  res.json(
    [...jobs.values()]
      .filter((j) => j.root === workspace)
      .map(publicJob)
      .reverse(),
  ),
);
app.get("/api/versions", async (req, res) =>
  res.json(await storage.versions(workspace, req.query.path)),
);
app.post("/api/versions/:id/restore", async (req, res) => {
  if (busy())
    return res
      .status(409)
      .json({ error: "Stop your task before restoring a file." });
  const version = (await storage.versions(workspace)).find(
    (v) => v.id === req.params.id,
  );
  if (!version) return res.status(404).json({ error: "Checkpoint not found." });
  const before = await originalText(workspace, version.path);
  if (!Object.hasOwn(req.body, "expected") || before !== req.body.expected)
    return res.status(409).json({
      error: "File changed. Reopen the checkpoint review before restoring.",
    });
  await storage.checkpoint(workspace, version.path, before);
  await writeText(workspace, version.path, version.content);
  res.json({ ok: true, path: version.path, content: version.content });
});
app.get("/api/git", async (req, res) => {
  try {
    const { stdout: top } = await exec(
      "git",
      ["rev-parse", "--show-toplevel"],
      { cwd: workspace, timeout: 5000 },
    );
    if ((await fs.realpath(top.trim())) !== workspace)
      return res.json({
        available: false,
        reason: "The selected folder is not a Git repository root.",
      });
    const [{ stdout: status }, { stdout: branch }] = await Promise.all([
      exec("git", ["status", "--short", "--untracked-files=normal"], {
        cwd: workspace,
        timeout: 5000,
      }),
      exec("git", ["branch", "--show-current"], {
        cwd: workspace,
        timeout: 5000,
      }),
    ]);
    res.json({
      available: true,
      branch: branch.trim() || "detached HEAD",
      status,
    });
  } catch {
    res.json({
      available: false,
      reason: "Git is not installed, or this folder is not a Git repository.",
    });
  }
});
app.post("/api/commands", async (req, res) => {
  if (!commandsEnabled)
    return res.status(403).json({
      error:
        "Shell execution is disabled. Set FORGE_ENABLE_COMMANDS=1 on a trusted host to opt in.",
    });
  if (busy())
    return res.status(409).json({ error: "Only one task can run at a time." });
  if (
    req.body.approved !== true ||
    typeof req.body.command !== "string" ||
    !req.body.command.trim() ||
    req.body.command.length > 4000
  )
    throw new Error(
      "Explicit approval and a command of up to 4,000 characters are required.",
    );
  const controller = new AbortController();
  const job = {
    id: randomUUID(),
    root: workspace,
    created: new Date().toISOString(),
    kind: "command",
    provider: "terminal",
    prompt: req.body.command,
    status: "running",
    output: "",
    activity: "Running approved command…",
    proposals: [],
    signal: controller.signal,
    controller,
  };
  if (jobs.size >= 30) {
    const old = [...jobs.values()].find(
      (j) =>
        j.status !== "running" &&
        !j.proposals.some((p) => p.status === "pending"),
    );
    if (old) jobs.delete(old.id);
    else throw new Error("Review pending changes first.");
  }
  await registerJob(job);
  res.json(publicJob(job));
  runCommand(req.body.command, job)
    .then(() => {
      job.status = "complete";
      job.activity = "Command finished";
    })
    .catch((error) => {
      job.status = controller.signal.aborted ? "cancelled" : "error";
      job.error = error.message;
    })
    .finally(() =>
      persistJobs().catch((error) => console.error(error.message)),
    );
});
app.use("/api", (req, res) =>
  res.status(404).json({ error: "Unknown API route." }),
);
app.use((error, req, res, next) => {
  console.error(error.message);
  res
    .status(error.status || 400)
    .json({ error: error.message || "Request failed." });
});
if (
  process.env.NODE_ENV === "production" ||
  process.argv.includes("--production")
) {
  app.use((req, res, next) => {
    res.set(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'self'",
    );
    res.set("X-Content-Type-Options", "nosniff");
    next();
  });
  app.use(express.static(path.join(projectRoot, "dist")));
  app.get("/{*path}", (req, res) =>
    res.sendFile(path.join(projectRoot, "dist/index.html")),
  );
} else {
  const { createServer } = await import("vite");
  const vite = await createServer({
    server: { middlewareMode: true, allowedHosts: true },
    appType: "spa",
  });
  app.use(vite.middlewares);
}
const port = Number(process.env.PORT || 3000);
const server = app.listen(port, process.env.FORGE_BIND || "0.0.0.0", () =>
  console.log(
    `Forge is ready on port ${server.address().port}\nWorkspace: ${workspace}\nOnly expose Forge on a trusted network; set FORGE_ACCESS_TOKEN for shared deployments.`,
  ),
);

process.on("SIGTERM", () => {
  for (const job of jobs.values()) job.controller?.abort();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
});

let checkpointing = false;
setInterval(async () => {
  if (!busy() || checkpointing) return;
  checkpointing = true;
  try {
    await persistJobs();
  } catch (e) {
    console.error("Task history:", e.message);
  } finally {
    checkpointing = false;
  }
}, 2000).unref();
