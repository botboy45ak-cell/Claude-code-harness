const nativeRequests = new Map();
if (typeof window !== "undefined") {
  window.__forgeResolve = (id, result) => {
    const pending = nativeRequests.get(id);
    if (!pending) return;
    nativeRequests.delete(id);
    clearTimeout(pending.timer);
    pending.resolve(result);
  };
}
export const platform = () =>
  window.ForgeAndroid ? "android" : window.forgeDesktop ? "desktop" : "web";
export async function api(url, options = {}) {
  let result;
  const method = options.method || "GET";
  if (window.ForgeAndroid) {
    result = await new Promise((resolve, reject) => {
      const id = crypto.randomUUID();
      const timer = setTimeout(() => {
        nativeRequests.delete(id);
        reject(
          new Error(
            "The on-device runtime did not respond. Reopen Forge and check task history before retrying.",
          ),
        );
      }, 35000);
      nativeRequests.set(id, { resolve, reject, timer });
      try {
        window.ForgeAndroid.request(
          id,
          `/api${url}`,
          method,
          JSON.stringify(options.body || {}),
        );
      } catch (error) {
        clearTimeout(timer);
        nativeRequests.delete(id);
        reject(error);
      }
    });
  } else if (window.forgeDesktop)
    result = await window.forgeDesktop.request({
      path: `/api${url}`,
      method,
      body: options.body,
    });
  else {
    const token = sessionStorage.getItem("forge-token");
    const response = await fetch(`/api${url}`, {
      method,
      signal: AbortSignal.timeout(35000),
      headers: {
        "Content-Type": "application/json",
        "X-Forge-Client": "ide",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(options.body ? { body: JSON.stringify(options.body) } : {}),
    });
    result = { status: response.status, body: await response.json() };
  }
  if (result.status < 200 || result.status >= 300) {
    const error = new Error(result.body.error || "Request failed");
    error.status = result.status;
    throw error;
  }
  return result.body;
}
export async function copyText(text) {
  if (window.ForgeAndroid)
    return api("/device/copy", { method: "POST", body: { text } });
  if (window.forgeDesktop?.copy) return window.forgeDesktop.copy(text);
  return navigator.clipboard.writeText(text);
}
