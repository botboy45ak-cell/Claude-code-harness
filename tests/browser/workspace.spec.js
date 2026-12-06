import { test, expect } from "@playwright/test";

test("onboarding, API configuration, MCP guide, and manual handoff", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /Great ideas need/ }),
  ).toBeVisible();
  await page.screenshot({
    path: ".playwright/setup-desktop.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: /Bring your API key/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.locator("#api-key").fill("test-key-not-real");
  await page
    .getByRole("button", { name: "Add connection", exact: true })
    .click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(
    page.getByRole("button", { name: /Bring your API key/ }),
  ).toContainText("1 ADDED");
  await page.getByRole("button", { name: /Use the Claude app/ }).click();
  await expect(page.locator(".mcp-code")).toContainText("mcpServers");
  await expect(page.locator(".mcp-code")).not.toContainText("FORGE_MCP_WRITE");
  await page.getByLabel("Enable immediate file writes through MCP").check();
  await expect(page.locator(".mcp-code")).toContainText("FORGE_MCP_WRITE");
  await page
    .getByRole("button", { name: "Manual handoff", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Enable manual handoff", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Open workspace", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: /Edit README.md/ }),
  ).toBeVisible();
  await page
    .getByRole("textbox", { name: "Task for your agent" })
    .fill("Help me make a portfolio");
  await page.getByRole("button", { name: "Send task", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your handoff, ready to go" }),
  ).toBeVisible();
  await expect(page.locator(".handoff-text")).toContainText(
    "Help me make a portfolio",
  );
  await page.getByRole("button", { name: "Back to workspace" }).click();
  await page.screenshot({
    path: ".playwright/editor-desktop.png",
    fullPage: true,
  });
  expect(errors).toEqual([]);
});

test("editor creates, saves and reloads real files", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Explore workspace", exact: true })
    .click();
  await page
    .getByRole("button", { name: "New file", exact: true })
    .first()
    .click();
  const name = `.forge-browser-test-${Date.now()}.txt`;
  await page.getByLabel("File path", { exact: true }).pressSequentially(name);
  await expect(page.getByLabel("File path", { exact: true })).toBeFocused();
  await page.getByRole("button", { name: "Create file", exact: true }).click();
  const editor = page.getByRole("textbox", { name: `Edit ${name}` });
  await expect(editor).toBeVisible();
  await editor.fill("This file was saved by the browser test.\n");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Saved", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "README.md", exact: true })
    .first()
    .click();
  await page.getByRole("button", { name, exact: true }).first().click();
  await expect(editor).toHaveValue(
    "This file was saved by the browser test.\n",
  );
});

test("responsive onboarding has no horizontal overflow and all paths open", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /Great ideas need/ }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: ".playwright/setup-mobile.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: /Keep it local/ }).click();
  await expect(page.getByLabel("Local endpoint")).toHaveValue(
    "http://127.0.0.1:11434/v1",
  );
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page.getByRole("button", { name: /Connect a coding agent/ }).click();
  await expect(page.getByRole("dialog")).toContainText(
    /Checking this machine|not found|detected/,
  );
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page
    .getByRole("button", { name: "Explore workspace", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: /Edit README.md/ }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: ".playwright/editor-mobile.png",
    fullPage: true,
  });
  const panels = page.getByRole("navigation", { name: "Workspace panels" });
  await panels.getByRole("button", { name: "Agent" }).click();
  await expect(
    page.getByRole("textbox", { name: /Edit README.md/ }),
  ).toBeHidden();
  await expect(page.getByTitle("Send task")).toBeVisible();
  await panels.getByRole("button", { name: "Files" }).click();
  await expect(page.getByTitle("New file")).toBeVisible();
  await panels.getByRole("button", { name: "Editor" }).click();
  await expect(
    page.getByRole("textbox", { name: /Edit README.md/ }),
  ).toBeVisible();
});

test("platform center, command approvals, checkpoints and palette are usable", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Apps & devices", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "A real agent. On your phone." }),
  ).toBeVisible();
  await expect(page.locator(".platform-build")).toHaveCount(2);
  await page.getByRole("button", { name: "Remote setup guide" }).click();
  await expect(page.getByRole("dialog")).toContainText("FORGE_ACCESS_TOKEN");
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page.screenshot({
    path: ".playwright/platforms-desktop.png",
    fullPage: true,
  });
  await page.keyboard.press("Control+k");
  await page
    .getByRole("textbox", { name: "Search files and actions" })
    .fill("README");
  await page
    .locator(".palette-results button")
    .filter({ hasText: "README.md" })
    .click();
  await expect(
    page.getByRole("textbox", { name: /Edit README.md/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Run command", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "after your explicit approval",
  );
  await expect(
    page.getByRole("button", { name: "Approve & run", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page
    .getByRole("button", { name: "New file", exact: true })
    .first()
    .click();
  const name = `.forge-browser-test-${Date.now()}.txt`;
  await page.getByLabel("File path", { exact: true }).fill(name);
  await page.getByRole("button", { name: "Create file", exact: true }).click();
  const editor = page.getByRole("textbox", { name: `Edit ${name}` });
  await expect(editor).toBeVisible();
  await editor.fill("a checkpointed change");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Saved", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Checkpoints", exact: true }).click();
  await page.locator(".checkpoint-list button").first().click();
  await page
    .getByRole("button", { name: "Restore version", exact: true })
    .click();
  await expect(editor).toHaveValue("");
});

test("Android UI uses the native bridge without a Node server API", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const apiRequests = [];
  page.on("request", (req) => {
    if (new URL(req.url()).pathname.startsWith("/api/"))
      apiRequests.push(req.url());
  });
  await page.addInitScript(() => {
    window.ForgeAndroid = {
      request(id, route, method, raw) {
        let body;
        if (route === "/api/bootstrap")
          body = {
            workspace: "/data/user/0/dev.forge.mobile/files/projects/welcome",
            name: "welcome",
            allowedRoot: "/data/user/0/dev.forge.mobile/files/projects",
            connections: [
              {
                id: "ollama",
                provider: "ollama",
                name: "Local model",
                kind: "local",
                model: "test",
              },
            ],
            platform: "android",
            runtime: "android",
            capabilities: {
              commands: true,
              vault: true,
              checkpoints: true,
              termux: true,
            },
          };
        else if (
          route === "/api/attachments" ||
          route === "/api/relay/requests"
        )
          body = [];
        else if (route === "/api/relay/config")
          body = { configured: false, running: false };
        else if (route === "/api/device/status")
          body = { linked: true, uri: "content://test/tree/project" };
        else if (route.startsWith("/api/device/") && method === "POST")
          body = { pending: true };
        else if (route === "/api/files")
          body = [{ name: "image.png", path: "image.png", type: "file" }];
        else if (route === "/api/file?path=image.png")
          body = {
            path: "image.png",
            content: "",
            binary: true,
            size: 1024,
            notice: "Binary files cannot be edited.",
          };
        else if (route === "/api/jobs") body = [];
        else body = { error: `Unexpected native mock route ${route}` };
        setTimeout(
          () =>
            window.__forgeResolve(id, { status: body.error ? 400 : 200, body }),
          0,
        );
      },
    };
  });
  await page.goto("/");
  await expect(
    page.getByRole("navigation", { name: "Main navigation" }),
  ).toBeVisible();
  await expect(page.locator(".topbar-center")).toBeHidden();
  await page
    .getByRole("button", { name: /Phone files & built-in tools/ })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "Open a phone folder using Android’s picker",
  );
  await expect(
    page.getByRole("button", { name: "Open phone folder", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Sync to phone folder", exact: true }),
  ).toBeEnabled();
  await expect(
    page.getByRole("button", {
      name: "Import files (any format)",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page.getByRole("button", { name: /Use the Claude app/ }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "A SIMPLE, NO-INTEGRATION FALLBACK",
  );
  await expect(
    page.getByRole("button", { name: "Claude via MCP", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page
    .getByRole("button", { name: "Explore workspace", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Asset preserved, not converted." }),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: /Edit image.png/ }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Run command", exact: true }).click();
  await expect(page.getByLabel("Execution engine")).toHaveValue("native");
  await expect(page.getByRole("dialog")).toContainText("No Node, Python, Git");
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  await navigation.getByRole("button", { name: "Chat", exact: true }).click();
  await page.locator(".team-controls summary").click();
  await page.getByLabel("Let the selected lead delegate and review").check();
  await expect(page.getByLabel("Specialist selection")).toBeVisible();
  await expect(page.locator(".chat-attachments summary")).toBeVisible();
  await navigation
    .getByRole("button", { name: "Connectors", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Claude app · phone workspace" }),
  ).toBeVisible();
  await expect(page.getByLabel("Relay HTTPS origin")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "YouTube", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Instagram", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Not implemented / not connected", { exact: true }),
  ).toHaveCount(2);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: ".playwright/android-connectors.png",
    fullPage: true,
  });
  expect(apiRequests).toEqual([]);
});
