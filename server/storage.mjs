import fs from "node:fs/promises";
import path from "node:path";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  randomUUID,
} from "node:crypto";

// All metadata is private to the server account. Secrets are persisted only with an explicit vault key.
export class Storage {
  constructor(directory, vaultKey) {
    this.directory = directory;
    if (vaultKey && !/^[a-f0-9]{64}$/i.test(vaultKey))
      throw new Error("FORGE_VAULT_KEY must be 64 hexadecimal characters.");
    this.key = vaultKey ? Buffer.from(vaultKey, "hex") : null;
    this.queue = Promise.resolve();
  }
  async init() {
    await fs.mkdir(this.directory, { recursive: true, mode: 0o700 });
  }
  async read(name, fallback) {
    try {
      return JSON.parse(
        await fs.readFile(path.join(this.directory, `${name}.json`), "utf8"),
      );
    } catch (e) {
      if (e.code === "ENOENT") return fallback;
      throw new Error(
        `Cannot load ${name}. Restore or move the damaged state file before starting Forge.`,
      );
    }
  }
  write(name, value) {
    const serialized = JSON.stringify(value);
    const action = async () => {
      const target = path.join(this.directory, `${name}.json`);
      const temporary = `${target}.${randomUUID()}.tmp`;
      await fs.writeFile(temporary, serialized, { mode: 0o600 });
      await fs.rename(temporary, target);
    };
    const result = this.queue.then(action);
    this.queue = result.catch(() => {});
    return result;
  }
  encrypt(secret) {
    if (!this.key)
      throw new Error(
        "Persistent secret storage is unavailable. Configure a vault key or use a session-only key.",
      );
    const iv = randomBytes(12),
      cipher = createCipheriv("aes-256-gcm", this.key, iv);
    const content = Buffer.concat([
      cipher.update(secret, "utf8"),
      cipher.final(),
    ]);
    return {
      iv: iv.toString("base64"),
      tag: cipher.getAuthTag().toString("base64"),
      content: content.toString("base64"),
    };
  }
  decrypt(record) {
    if (!this.key || !record) return "";
    try {
      const decipher = createDecipheriv(
        "aes-256-gcm",
        this.key,
        Buffer.from(record.iv, "base64"),
      );
      decipher.setAuthTag(Buffer.from(record.tag, "base64"));
      return Buffer.concat([
        decipher.update(Buffer.from(record.content, "base64")),
        decipher.final(),
      ]).toString("utf8");
    } catch {
      return "";
    }
  }
  bucket(root) {
    return createHash("sha256").update(root).digest("hex").slice(0, 24);
  }
  async checkpoint(root, file, content) {
    if (content === null) return;
    const key = `versions-${this.bucket(root)}`;
    const records = await this.read(key, []);
    if (records[0]?.path === file && records[0]?.content === content) return;
    records.unshift({
      id: randomUUID(),
      path: file,
      content,
      created: new Date().toISOString(),
    });
    // 40 snapshots total per workspace; at most ~20 MB at the text-file size limit.
    await this.write(key, records.slice(0, 40));
  }
  async versions(root, file) {
    return (await this.read(`versions-${this.bucket(root)}`, [])).filter(
      (v) => !file || v.path === file,
    );
  }
}
export function serializeJob(job) {
  const { controller, child, signal, ...data } = job;
  return data;
}
export function recoverJob(data) {
  return {
    ...data,
    ...(data.status === "running"
      ? {
          status: "interrupted",
          activity: "Interrupted by restart",
          error:
            "The runtime restarted. No task was silently retried; review pending proposals and start a new task.",
        }
      : {}),
  };
}
