# Claude → Forge Android MCP bridge (single-user development deployment)

This implements a real Streamable HTTP MCP endpoint and an outbound Android bridge. It is not a deployed hosted service, a social connector or a one-click OAuth product. A regular Claude conversation remains in Claude; no chat-session credentials are extracted and no subscription is turned into a model API.

## Deployment

On a server you control, install Node 22.12+ and project dependencies, then set two **distinct random secrets** of at least 32 characters. Generate them locally with `openssl rand -hex 32`; never commit them or send them in chat.

```sh
FORGE_DEVICE_TOKEN='your-device-secret' \
FORGE_MCP_TOKEN='a-different-claude-secret' \
PORT=4000 npm run relay
```

Place the service behind a trusted HTTPS reverse proxy on standard port 443. Do not expose plaintext port 4000 on a public network. The phone and Claude must reach the same deployment. TLS termination, domain/certificate and service hosting are operator setup, not automatically provisioned by this repository. The relay is single-user: separate deployment/credentials are required for another user.

## Phone pairing

1. Open the intended project in Forge Android.
2. Open **Connectors** and enter the HTTPS relay origin and its **device** token.
3. Pair the current project. The token is encrypted using Android Keystore, not stored in the renderer or project files.
4. A foreground notification indicates the bridge is running. Inspect last-successful-poll/error status. A running service is not proof that the Claude client is connected.
5. In Claude custom connectors, use `https://YOUR-DOMAIN/mcp` and configure its **MCP** bearer token where your Claude account/client supports fixed credentials. Enable the connector for the conversation and test `list_files`.

**Compatibility gate:** this relay uses bearer authentication, not OAuth. Claude clients/accounts that require OAuth cannot connect to this version. Do not advertise a universal one-click Connect flow or pretend OAuth is implemented. Real Claude-client authorization has not been tested here; end-to-end validation requires a public deployment and authorized account.

Changing projects does not silently grant access to a new folder: tool requests are rejected until you explicitly re-pair. Disconnect stops polling and removes saved credentials. Rotate the server's MCP token separately to revoke Claude's access. A tool result already in flight cannot be recalled.

## Tools and approvals

- `list_files`, `read_file`: scoped project inspection.
- `propose_file`: creates a saved proposal for review in Forge; never writes directly. Open Activity to inspect remote-created tasks.
- `request_command`: queues a command; it never executes immediately. Approve/reject the exact command under Connectors. Native execution retains its documented same-UID security limitations.
- `task_status`: inspect a request/task. For a started request, use its returned job ID to inspect execution.

Tools are dispatched once, bounded and time-limited. If a result is lost, the relay reports a timeout; it never automatically repeats side effects. Inspect phone history before retrying. Pending transport requests are memory-only and are lost on relay restart. Phone task history and command approvals persist. Outstanding commands are not auto-approved after a restart.

## Optional specialist delegation

Pairing includes a separate opt-in to let Claude start up to four API/local specialist tasks with your configured provider accounts. `list_agents` reports only connections authorized at pairing; `delegate_agent` starts a review-only task and `task_status` returns its result. The lead must review suggestions and use `propose_file` for final content; direct application of specialist suggestions is blocked. This consumes your configured model credits, not free inference from the Claude subscription. See AGENT-TEAMS.md.

## Operational limits

Android foreground execution is not perpetual; network/battery/vendor restrictions and Android data-sync time limits can stop the bridge. Keep the phone reachable, inspect notification/status and explicitly re-pair to restart after a stop. No automatic boot restart, tunnel installation, cloud deployment, multi-user authorization, account identity service or billing is included. Avoid sharing a single-user deployment.

The relay sees tool arguments/results. It is not end-to-end encrypted through an untrusted relay. TLS protects each transport hop. Repository/tool output is untrusted data; neither it nor model text grants new permissions.

YouTube/Instagram OAuth and publishing adapters remain separate unfinished work. Their cards explicitly show that status and never count as connected.
