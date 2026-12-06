import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

const ignored = new Set([
  ".git",
  "node_modules",
  "dist",
  ".cache",
  ".next",
  ".venv",
  "coverage",
]);
export function isPrivate(name) {
  return (
    [
      ".forge",
      ".claude",
      ".codex",
      ".gemini",
      ".config",
      ".git",
      ".ssh",
      ".aws",
      ".azure",
      ".gnupg",
      ".kube",
      ".npmrc",
      ".netrc",
      ".pypirc",
      ".git-credentials",
      "id_rsa",
      "id_ed25519",
    ].includes(name) ||
    name === ".env" ||
    name.startsWith(".env.") ||
    /\.(pem|key)$/i.test(name)
  );
}
export function within(root, target) {
  const relative = path.relative(root, target);
  return (
    relative === "" ||
    (!relative.startsWith(`..${path.sep}`) &&
      relative !== ".." &&
      !path.isAbsolute(relative))
  );
}
export async function safePath(root, relative = ".", { write = false } = {}) {
  if (typeof relative !== "string" || relative.includes("\0"))
    throw new Error("Invalid file path.");
  const resolved = path.resolve(root, relative);
  if (!within(root, resolved))
    throw new Error("Path must stay inside the workspace.");
  const pieces = path.relative(root, resolved).split(path.sep).filter(Boolean);
  if (pieces.some(isPrivate))
    throw new Error("Credential files and Git internals are protected.");
  let current = root;
  for (const piece of pieces) {
    current = path.join(current, piece);
    try {
      const stat = await fs.lstat(current);
      if (stat.isSymbolicLink())
        throw new Error("Symbolic links are not accessible.");
    } catch (error) {
      if (error.code === "ENOENT" && write) break;
      throw error;
    }
  }
  return resolved;
}
export async function listFiles(
  root,
  relative = ".",
  depth = 0,
  budget = { remaining: 1500 },
) {
  const dir = await safePath(root, relative);
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const nodes = [];
  for (const entry of entries.sort(
    (a, b) =>
      Number(b.isDirectory()) - Number(a.isDirectory()) ||
      a.name.localeCompare(b.name),
  )) {
    if (budget.remaining <= 0) break;
    if (
      ignored.has(entry.name) ||
      isPrivate(entry.name) ||
      entry.isSymbolicLink()
    )
      continue;
    budget.remaining--;
    const filePath = path.posix.join(
      relative === "." ? "" : relative,
      entry.name,
    );
    if (entry.isDirectory()) {
      nodes.push({
        name: entry.name,
        path: filePath,
        type: "directory",
        children:
          depth < 5 ? await listFiles(root, filePath, depth + 1, budget) : [],
      });
    } else if (entry.isFile())
      nodes.push({ name: entry.name, path: filePath, type: "file" });
    if (nodes.length >= 200) break;
  }
  return nodes;
}
export async function readText(root, relative) {
  const target = await safePath(root, relative);
  const stat = await fs.stat(target);
  if (!stat.isFile()) throw new Error("Select a file, not a folder.");
  if (stat.size > 512 * 1024)
    throw new Error("This editor supports text files up to 512 KB.");
  const buffer = await fs.readFile(target);
  if (buffer.includes(0))
    throw new Error("Binary files cannot be opened in the text editor.");
  return buffer.toString("utf8");
}
export async function writeText(root, relative, content) {
  if (typeof content !== "string" || Buffer.byteLength(content) > 512 * 1024)
    throw new Error("File content must be text under 512 KB.");
  const target = await safePath(root, relative, { write: true });
  if (target === root) throw new Error("A file name is required.");
  await fs.mkdir(path.dirname(target), { recursive: true });
  await safePath(root, relative, { write: true });
  const temporary = path.join(
    path.dirname(target),
    `.forge-write-${randomUUID()}`,
  );
  let mode = 0o600;
  try {
    mode = (await fs.stat(target)).mode & 0o777;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  try {
    await fs.writeFile(temporary, content, {
      encoding: "utf8",
      mode,
      flag: "wx",
    });
    await safePath(root, relative, { write: true });
    await fs.rename(temporary, target);
  } finally {
    await fs.unlink(temporary).catch(() => {});
  }
}
export async function originalText(root, file) {
  try {
    return await readText(root, file);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}
