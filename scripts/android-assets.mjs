import fs from "node:fs/promises";
const target = new URL("../android/app/src/main/assets/web/", import.meta.url);
await fs.rm(target, { recursive: true, force: true });
await fs.mkdir(target, { recursive: true });
await fs.cp(new URL("../dist/", import.meta.url), target, { recursive: true });
console.log(
  "Copied the production interface into Android assets. The Java runtime implements the API on-device.",
);
