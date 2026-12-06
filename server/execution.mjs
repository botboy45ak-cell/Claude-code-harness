import { spawn } from "node:child_process";

export function stopProcessTree(child, signal = "SIGTERM") {
  if (!child?.pid || child.exitCode !== null) return;
  try {
    if (process.platform !== "win32") process.kill(-child.pid, signal);
    else if (signal === "SIGKILL")
      spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
        shell: false,
        windowsHide: true,
        stdio: "ignore",
      });
    else child.kill(signal);
  } catch {
    try {
      child.kill(signal);
    } catch {}
  }
}
// This is explicitly user-authorized shell execution, never an automatically callable model tool.
export async function runCommand(command, job) {
  job.signal.throwIfAborted();
  await new Promise((resolve, reject) => {
    const child = spawn(command, {
      cwd: job.root,
      shell: true,
      detached: process.platform !== "win32",
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
      env: Object.fromEntries(
        Object.entries(process.env).filter(
          ([key]) =>
            !/TOKEN|SECRET|API_KEY|VAULT|PASSWORD|CREDENTIAL/i.test(key),
        ),
      ),
    });
    job.child = child;
    let escalation;
    const stop = () => {
      stopProcessTree(child);
      escalation = setTimeout(() => stopProcessTree(child, "SIGKILL"), 2000);
      escalation.unref();
    };
    const timer = setTimeout(() => {
      job.timedOut = true;
      stop();
    }, 120000);
    job.signal.addEventListener("abort", stop, { once: true });
    const output = (chunk) => {
      job.output = (job.output + chunk.toString()).slice(-200000);
    };
    child.stdout.on("data", output);
    child.stderr.on("data", output);
    const cleanup = () => {
      clearTimeout(timer);
      clearTimeout(escalation);
      job.signal.removeEventListener("abort", stop);
    };
    child.on("error", (error) => {
      cleanup();
      reject(error);
    });
    child.on("close", (code) => {
      cleanup();
      job.exitCode = code;
      if (job.signal.aborted) reject(new Error("Command stopped."));
      else if (job.timedOut)
        reject(new Error("Command exceeded the two-minute limit."));
      else if (code !== 0)
        reject(new Error(`Command exited with code ${code}.`));
      else resolve();
    });
  });
}
