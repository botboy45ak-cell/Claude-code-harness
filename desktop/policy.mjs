export function validateRemote(value) {
  const url = new URL(value);
  if (url.protocol !== "https:")
    throw new Error(
      "Remote hosts must use HTTPS with a trusted certificate. For local work, use this device mode.",
    );
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (url.pathname !== "/" && url.pathname !== "")
  )
    throw new Error(
      "Enter an HTTPS origin only, without credentials, path, query, or fragment.",
    );
  return url.origin;
}
export function validateRoute(value) {
  if (
    typeof value !== "string" ||
    !value.startsWith("/api/") ||
    value.includes("\\") ||
    value.includes("#") ||
    /%2f|%5c|%2e/i.test(value.split("?")[0])
  )
    throw new Error("Invalid API route.");
  const url = new URL(value, "https://forge.invalid");
  if (
    url.origin !== "https://forge.invalid" ||
    !url.pathname.startsWith("/api/")
  )
    throw new Error("Invalid API route.");
  return url.pathname + url.search;
}
