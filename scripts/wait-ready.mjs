// Bounded readiness check for CI, not a production process manager.
const url = process.env.FORGE_TEST_URL || "http://localhost:3000";
for (let n = 0; n < 60; n++) {
  try {
    const response = await fetch(`${url}/api/bootstrap`, {
      signal: AbortSignal.timeout(1000),
    });
    if (response.ok) {
      console.log("Forge is ready");
      process.exit(0);
    }
  } catch {}
  await new Promise((resolve) => setTimeout(resolve, 1000));
}
throw new Error("Forge did not become ready within one minute.");
