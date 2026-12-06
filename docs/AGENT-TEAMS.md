# Lead and specialist teams

## Inside Forge (Node, desktop or Android)

1. Configure an API/local-model connection. To use Claude as the lead **inside Forge**, configure the Anthropic API connection; this is distinct from signing into the normal Claude app.
2. Open chat and select the active connection as the lead.
3. Expand **Team mode** and enable delegation. Leave specialist selection empty for automatic selection from your configured, usable API/local connections, or select up to two explicitly.
4. Send a task. The lead receives a `delegate_task` tool, assigns focused work, reads specialist output and suggested code, and is instructed to review it before staging its own final changes.
5. Inspect the team activity timeline and review final file proposals. No model can auto-save a change or execute a command through the team tools.

There are two or three agents total: one lead and one/two specialists. With only one usable model connection, a separate specialist context uses that same model; it does not invent another provider, share a key with a different service, or imply three different models are connected. Specialists run sequentially, not concurrently. They cannot delegate recursively. The lead decides whether delegation is necessary; a team toggle does not prove it delegated or guarantee correctness.

Each task allows at most four delegations. Each specialist has at most six model/tool turns; the lead has at most twelve. Results passed back to the lead are bounded. Specialist suggestions remain isolated from the lead's proposals until the lead chooses to stage final content. A specialist error is returned to the lead and recorded in the timeline, not silently replaced by another provider. Stop propagates to active provider requests, including delegated calls. Interrupted tasks are never retried automatically.

**Costs:** every lead/specialist call uses your own configured account, API key or local endpoint. The turn/delegation limits bound calls, not a guaranteed currency amount. Large attachments may be sent to specialists too. There is no included free inference, external-account pooling, quota bypass, paid plan or billing system in Forge.

## Regular Claude Android app as the lead

The separate development MCP bridge exposes `list_agents`, `delegate_agent` and `task_status`, in addition to project/proposal tools. During phone pairing you must explicitly authorize up to four specialist tasks using the connections currently configured on the phone. Otherwise API delegation is disabled. A newly added model is not implicitly authorized for an existing pairing.

Claude can then assign a task and poll for its specialist result. Specialist file suggestions in these jobs have `suggestion` status and cannot be applied through Forge's normal proposal route: the lead must review them and call `propose_file` to create a final, human-reviewable proposal. The pairing budget is persisted before launch to avoid duplicate spending after a crash; a failed launch may still consume an allowance. Re-pairing is an explicit new authorization, not an automatic refill.

This still requires the relay deployment/client authentication described in CLAUDE-ANDROID-MCP.md. Bearer-only client compatibility is not universal. This is **not** a claim that a public hosted, one-click OAuth connection has been deployed or verified in the real Claude app.

## Validation

Node tests exercise real provider-loop orchestration against mocked HTTP responses, isolation of worker suggestions, failure/budget behavior and cancellation. Android emulator tests exercise the native lead/worker loops using a real local HTTP fixture and verify that specialist suggestions cannot bypass the lead-review gate. They do not establish paid-provider account access or the quality of a model's review.
