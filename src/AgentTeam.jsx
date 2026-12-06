import React from "react";
import { Users, CheckCircle2, Loader2, AlertCircle } from "lucide-react";

export function TeamControls({
  enabled,
  onChange,
  connections,
  lead,
  members,
  onMembers,
  disabled,
}) {
  const eligible = connections.filter(
    (c) => ["api", "local"].includes(c.kind) && !c.needsKey,
  );
  return (
    <details className="team-controls">
      <summary>
        <Users size={15} />
        {enabled ? "Team mode · lead + specialists" : "Team mode"}
      </summary>
      <label className="checkbox-label">
        <input
          type="checkbox"
          checked={enabled}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
        />
        Let the selected lead delegate and review
      </label>
      {enabled && (
        <>
          <p>
            Your active model is the lead. Up to two specialists work in
            separate contexts. The lead reviews their suggestions; only its
            proposals reach your approval queue. Max 4 delegations / task.
            Additional model calls use your provider credits.
          </p>
          <label className="field-label">
            Specialists
            <select
              aria-label="Specialist selection"
              multiple
              value={members}
              disabled={disabled}
              onChange={(e) =>
                onMembers(
                  [...e.target.selectedOptions].map((o) => o.value).slice(0, 2),
                )
              }
            >
              {eligible.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.model}
                </option>
              ))}
            </select>
          </label>
          <p>
            Leave empty for automatic selection. With one configured model, the
            same model runs as a separate specialist.{" "}
            {lead &&
              !["api", "local"].includes(lead.kind) &&
              "This lead cannot run team tasks here. The regular Claude app needs the MCP connector; manual handoff is not orchestration."}
          </p>
        </>
      )}
    </details>
  );
}
export function TeamTimeline({ job }) {
  if (!job?.team) return null;
  return (
    <section className="team-timeline" aria-label="Team activity">
      <strong>
        <Users size={14} />
        Lead: {job.provider} · {job.team.length} specialist
        {job.team.length === 1 ? "" : "s"}
      </strong>
      {!job.teamEvents?.length && (
        <p>No assignments yet. The lead decides when to delegate.</p>
      )}
      {job.teamEvents?.map((e, i) => (
        <details key={i}>
          <summary>
            {e.status === "running" ? (
              <Loader2 size={13} className="spin" />
            ) : e.status === "complete" ? (
              <CheckCircle2 size={13} />
            ) : (
              <AlertCircle size={13} />
            )}{" "}
            {e.member} · {e.status}
          </summary>
          <p>{e.task}</p>
          <pre>{e.summary || e.error || "Working…"}</pre>
        </details>
      ))}
    </section>
  );
}
