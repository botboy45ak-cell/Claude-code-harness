import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  safePath,
  readText,
  writeText,
  listFiles,
  within,
  originalText,
} from "../server/workspace.mjs";

async function fixture(fn) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "forge-fs-"));
  try {
    await fn(root);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}
test("creates nested files and reads exact UTF-8 text", () =>
  fixture(async (root) => {
    await writeText(root, "src/hello.js", 'const hello = "नमस्ते";\n');
    assert.equal(
      await readText(root, "src/hello.js"),
      'const hello = "नमस्ते";\n',
    );
    assert.equal(await originalText(root, "new.js"), null);
    assert.equal((await listFiles(root))[0].children[0].path, "src/hello.js");
  }));
test("blocks traversal, sibling prefixes and absolute paths outside workspace", () =>
  fixture(async (root) => {
    for (const relative of [
      "../outside.txt",
      `${root}-other/file.txt`,
      "/etc/passwd",
      "nested/../../outside.txt",
    ]) {
      await assert.rejects(
        () => safePath(root, relative, { write: true }),
        /inside the workspace/,
      );
    }
    assert.equal(within("/tmp/a", "/tmp/ab/file"), false);
    assert.equal(within(root, root), true);
  }));
test("protects secrets and Git internals", () =>
  fixture(async (root) => {
    for (const file of [
      ".env",
      ".env.production",
      ".git/config",
      "keys/private.pem",
      "secret.key",
    ]) {
      await assert.rejects(() => writeText(root, file, "secret"), /protected/);
    }
    await fs.writeFile(path.join(root, ".env"), "KEY=hidden");
    await writeText(root, "safe.txt", "okay");
    assert.deepEqual(
      (await listFiles(root)).map((f) => f.name),
      ["safe.txt"],
    );
  }));
test("rejects symlinks on reads and writes, including broken links", () =>
  fixture(async (root) => {
    await fs.symlink("/tmp", path.join(root, "escape"));
    await fs.symlink("/nonexistent-forge-link", path.join(root, "broken"));
    await assert.rejects(
      () => writeText(root, "escape/file.txt", "x"),
      /Symbolic links/,
    );
    await assert.rejects(
      () => writeText(root, "broken", "x"),
      /Symbolic links/,
    );
    assert.deepEqual(await listFiles(root), []);
  }));
test("refuses binary and oversized files", () =>
  fixture(async (root) => {
    await fs.writeFile(path.join(root, "image.bin"), Buffer.from([0, 1, 2]));
    await assert.rejects(() => readText(root, "image.bin"), /Binary/);
    await assert.rejects(
      () => writeText(root, "big.txt", "x".repeat(524289)),
      /512 KB/,
    );
    await assert.rejects(() => writeText(root, ".", "x"), /file name/);
  }));
