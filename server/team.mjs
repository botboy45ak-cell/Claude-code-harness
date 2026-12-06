import { runApi } from "./providers.mjs";

export const delegationTool = {
  name: "delegate_task",
  description:
    "Assign a focused task to a specialist. Results and suggested file contents return for YOUR review. Specialists cannot write files, execute commands, or delegate again.",
  parameters: {
    type: "object",
    properties: { member: { type: "string" }, task: { type: "string" } },
    required: ["member", "task"],
    additionalProperties: false,
  },
};
export function teamRoster(connections, lead, requested = []) {
  const available = [...connections.values()].filter(
    (c) => ["api", "local"].includes(c.kind) && (c.kind !== "api" || c.apiKey),
  );
  if (!["api", "local"].includes(lead.kind))
    throw new Error(
      "Team mode requires an API or local-model lead. The regular Claude app requires the separate MCP connection, not an API impersonation.",
    );
  if (!Array.isArray(requested) || requested.length > 2)
    throw new Error("Choose at most two specialists.");
  const workers = requested.length
    ? requested.map((id) => {
        const c = available.find((c) => c.id === id);
        if (!c)
          throw new Error(
            "A selected specialist is unavailable or needs its API key.",
          );
        return c;
      })
    : available.filter((c) => c.id !== lead.id).slice(0, 2);
  // Independent contexts may use the same model; never silently select an unconfigured provider.
  if (!workers.length) workers.push(lead);
  return workers.map((c, i) => ({
    id: `specialist-${i + 1}`,
    connection: c.id,
    name: c.name,
    model: c.model,
    role:
      i === 0
        ? "implementation and investigation"
        : "testing and critical review",
  }));
}
export async function runTeam(
  lead,
  connections,
  job,
  history = [],
  invoke = runApi,
) {
  let calls = 0;
  job.teamEvents = [];
  const roster = job.team;
  const instructions = `You are the team lead. Available specialists: ${JSON.stringify(roster)}. Use delegate_task to assign focused work, guide follow-ups, and request independent critique. You must review specialist outputs and proposed contents before using propose_file yourself. Specialist proposals are suggestions, NOT applied or even added to the user's review queue. Never claim tests ran unless a tool actually ran them. Max four delegations; specialists cannot delegate. You remain accountable for the final answer and changes. State what remains unverified.`;
  await invoke(lead, job, history, {
    system: instructions,
    tools: [delegationTool],
    callTool: async (name, args) => {
      if (name !== "delegate_task") throw new Error("Unknown team tool.");
      job.signal.throwIfAborted();
      if (calls >= 4)
        throw new Error(
          "Team delegation budget exhausted (4). Finish your review.",
        );
      const member = roster.find((m) => m.id === args.member);
      if (
        !member ||
        typeof args.task !== "string" ||
        !args.task.trim() ||
        args.task.length > 12000
      )
        throw new Error(
          "Choose an available specialist and a task under 12,000 characters.",
        );
      const worker = connections.get(member.connection);
      if (!worker || (worker.kind === "api" && !worker.apiKey))
        throw new Error("Specialist connection unavailable.");
      calls++;
      const event = {
        member: member.id,
        role: member.role,
        task: args.task,
        status: "running",
        started: new Date().toISOString(),
      };
      job.teamEvents.push(event);
      job.activity = `${member.id}: ${args.task.slice(0, 100)}`;
      const child = {
        id: job.id,
        root: job.root,
        prompt: `Lead assignment: ${args.task}\nRole: ${member.role}\nProject goal: ${job.prompt.slice(0, 12000)}`,
        output: "",
        proposals: [],
        signal: job.signal,
      };
      try {
        await invoke(worker, child, [], {
          turnLimit: 6,
          system:
            "You are a specialist reporting to a lead. Inspect files, explain evidence and limitations. You cannot delegate, execute commands or save files. Use propose_file only for suggested complete contents that the lead must review.",
        });
        const result = JSON.stringify({
          report: child.output.slice(0, 18000),
          suggestions: child.proposals.map(({ path, content }) => ({
            path,
            content,
          })),
        });
        if (result.length > 55000)
          throw new Error(
            "Specialist result exceeds review-context limit. Assign a smaller task.",
          );
        event.status = "complete";
        event.summary = child.output.slice(0, 2000);
        return result;
      } catch (error) {
        event.status = job.signal.aborted ? "cancelled" : "error";
        event.error = error.message;
        throw error;
      } finally {
        event.finished = new Date().toISOString();
      }
    },
  });
}
