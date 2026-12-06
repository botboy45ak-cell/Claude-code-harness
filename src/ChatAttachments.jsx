import React, { useEffect, useState } from "react";
import { Paperclip, Plus, Trash2 } from "lucide-react";
import { api, platform } from "./transport";
export default function ChatAttachments({
  selected,
  onChange,
  disabled,
  notify,
}) {
  const [files, setFiles] = useState([]),
    [error, setError] = useState("");
  const android = platform() === "android";
  const refresh = () => {
    if (android)
      api("/attachments")
        .then(setFiles)
        .catch((e) => setError(e.message));
  };
  useEffect(() => {
    refresh();
    window.addEventListener("forge:attachments", refresh);
    window.addEventListener("forge:workspace", refresh);
    return () => {
      window.removeEventListener("forge:attachments", refresh);
      window.removeEventListener("forge:workspace", refresh);
    };
  }, []);
  if (!android) return null;
  return (
    <details className="chat-attachments">
      <summary>
        <Paperclip size={15} />
        Attachments {selected.length ? `· ${selected.length} selected` : ""}
      </summary>
      <p>
        Text/code: extracted UTF-8. Images: sent to a vision-capable model (≤2
        MB each). PDF: forwarded to Anthropic document-capable models (≤5 MB).
        Other formats are stored with metadata only—not silently analyzed. Model
        support varies; audio/video/office conversion is not bundled.
      </p>
      <button
        className="button secondary"
        disabled={disabled}
        onClick={async () => {
          try {
            await api("/attachments/pick", { method: "POST", body: {} });
          } catch (e) {
            notify(e.message);
          }
        }}
      >
        <Plus size={14} />
        Choose multiple files
      </button>
      {files.map((file) => (
        <div className="attachment-row" key={file.id}>
          <label>
            <input
              type="checkbox"
              disabled={
                disabled ||
                (!selected.includes(file.id) && selected.length >= 8)
              }
              checked={selected.includes(file.id)}
              onChange={(e) =>
                onChange(
                  e.target.checked
                    ? [...selected, file.id]
                    : selected.filter((id) => id !== file.id),
                )
              }
            />
            <span>
              {file.name}
              <small>
                {(file.size / 1024).toFixed(1)} KB · {file.context}
              </small>
            </span>
          </label>
          <button
            title={`Remove attachment ${file.name}`}
            disabled={disabled}
            onClick={async () => {
              try {
                await api(`/attachments/${file.id}`, {
                  method: "DELETE",
                  body: {},
                });
                onChange(selected.filter((id) => id !== file.id));
                refresh();
              } catch (e) {
                notify(e.message);
              }
            }}
          >
            <Trash2 size={14} />
          </button>
        </div>
      ))}
      {!files.length && (
        <p>
          No attachments yet. Stored privately, separately from your project
          files.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
