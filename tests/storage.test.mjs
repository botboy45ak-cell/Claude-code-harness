import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { Storage, recoverJob, serializeJob } from "../server/storage.mjs";
import { validateRemote, validateRoute } from "../desktop/policy.mjs";

const fixture = async (fn) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "forge-storage-"));
  try {
    const store = new Storage(dir, "ab".repeat(32));
    await store.init();
    await fn(store, dir);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
};
test("vault encrypts with a random nonce and authenticates data", () =>
  fixture(async (store, dir) => {
    const secret = "private-provider-key";
    const record = store.encrypt(secret);
    assert.equal(store.decrypt(record), secret);
    assert.notEqual(store.encrypt(secret).iv, record.iv);
    await store.write("credentials", [record]);
    assert.equal(
      (await fs.readFile(path.join(dir, "credentials.json"), "utf8")).includes(
        secret,
      ),
      false,
    );
    assert.equal(new Storage(dir, "cd".repeat(32)).decrypt(record), "");
    assert.equal(
      store.decrypt({ ...record, tag: Buffer.alloc(16).toString("base64") }),
      "",
    );
    assert.throws(() => new Storage(dir).encrypt(secret), /unavailable/);
    assert.throws(() => new Storage(dir, "bad"), /64 hexadecimal/);
  }));
test("atomic state writes preserve order and reject corrupt state rather than discarding it", () =>
  fixture(async (store, dir) => {
    await Promise.all(
      Array.from({ length: 20 }, (_, n) => store.write("state", { n })),
    );
    assert.deepEqual(await store.read("state"), { n: 19 });
    await fs.writeFile(path.join(dir, "state.json"), "broken");
    await assert.rejects(() => store.read("state", {}), /damaged state/);
  }));
test("checkpoints are bounded, scoped by workspace, and omit nonexistent files", () =>
  fixture(async (store) => {
    await store.checkpoint("/one", "new.txt", null);
    assert.equal((await store.versions("/one")).length, 0);
    for (let i = 0; i < 45; i++)
      await store.checkpoint("/one", "file.txt", `version ${i}`);
    const versions = await store.versions("/one", "file.txt");
    assert.equal(versions.length, 40);
    assert.equal(versions[0].content, "version 44");
    assert.equal((await store.versions("/two")).length, 0);
  }));
test("task recovery never retries interrupted tasks or serializes process controllers", () => {
  assert.equal(recoverJob({ status: "running" }).status, "interrupted");
  assert.equal(recoverJob({ status: "complete" }).status, "complete");
  assert.deepEqual(
    serializeJob({ id: "one", controller: {}, child: {}, signal: {} }),
    { id: "one" },
  );
});
test("desktop accepts only HTTPS origins and API-scoped routes", () => {
  assert.equal(
    validateRemote("https://forge.example:443/"),
    "https://forge.example",
  );
  for (const value of [
    "http://forge.example",
    "file:///etc/passwd",
    "https://name:secret@forge.example",
    "https://forge.example/path",
    "https://forge.example/?token=secret",
  ])
    assert.throws(() => validateRemote(value));
  assert.equal(
    validateRoute("/api/file?path=src%2Findex.js"),
    "/api/file?path=src%2Findex.js",
  );
  for (const value of [
    "https://evil.example",
    "//evil.example",
    "/api/../../etc/passwd",
    "/api/%2e%2e/foo",
    "/not-api/",
  ])
    assert.throws(() => validateRoute(value));
});
