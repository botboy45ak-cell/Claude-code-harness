package dev.forge.mobile;

import java.time.Instant;
import java.util.*;
import org.json.*;

final class AgentTeam {

  static JSONArray roster(
    Map<String, JSONObject> connections,
    JSONObject lead,
    JSONObject config
  ) throws Exception {
    if (
      !Arrays.asList("api", "local").contains(lead.optString("kind"))
    ) throw new J.ApiError(
      400,
      "Team mode needs an API or local-model lead. Regular Claude uses the separate MCP connection."
    );
    JSONArray requested = config.optJSONArray("members"),
      result = new JSONArray();
    if (requested != null && requested.length() > 2) throw new J.ApiError(
      400,
      "Choose at most two specialists."
    );
    ArrayList<JSONObject> workers = new ArrayList<>();
    if (requested != null && requested.length() > 0) {
      for (int i = 0; i < requested.length(); i++) {
        JSONObject c = connections.get(requested.getString(i));
        if (!available(c)) throw new J.ApiError(
          400,
          "A specialist is unavailable or needs its API key."
        );
        workers.add(c);
      }
    } else {
      for (JSONObject c : connections.values())
        if (
          available(c) &&
          !c.optString("id").equals(lead.optString("id")) &&
          workers.size() < 2
        ) workers.add(c);
      if (workers.isEmpty()) workers.add(lead);
    }
    for (int i = 0; i < workers.size(); i++) {
      JSONObject c = workers.get(i);
      result.put(
        J.obj(
          "id",
          "specialist-" + (i + 1),
          "connection",
          c.getString("id"),
          "name",
          c.optString("name"),
          "model",
          c.optString("model"),
          "role",
          i == 0
            ? "implementation and investigation"
            : "testing and critical review"
        )
      );
    }
    return result;
  }

  private static boolean available(JSONObject c) {
    return (
      c != null &&
      Arrays.asList("api", "local").contains(c.optString("kind")) &&
      (!c.optString("kind").equals("api") || !c.optString("apiKey").isEmpty())
    );
  }

  static JSONObject toolDefinition() {
    return J.obj(
      "name",
      "delegate_task",
      "description",
      "Assign focused work to a specialist. Results are suggestions for your review, not applied changes. Specialists cannot delegate or execute commands.",
      "parameters",
      J.obj(
        "type",
        "object",
        "properties",
        J.obj(
          "member",
          J.obj("type", "string"),
          "task",
          J.obj("type", "string")
        ),
        "required",
        J.arr("member", "task"),
        "additionalProperties",
        false
      )
    );
  }

  static String instructions(JSONArray roster) {
    return (
      "\nYou are the team lead. Specialists: " +
      roster.toString() +
      ". Use delegate_task to assign work and follow-up critique. Review specialist suggestions yourself before calling propose_file. Their suggestions are NOT in the user's change queue. Max four delegations. You remain responsible for the final result; never claim tests ran without execution evidence. State remaining uncertainty."
    );
  }

  static String now() {
    return Instant.now().toString();
  }
}
