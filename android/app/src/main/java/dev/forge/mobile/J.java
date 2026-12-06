package dev.forge.mobile;

import org.json.JSONArray;
import org.json.JSONObject;

final class J {

  static JSONObject obj(Object... pairs) {
    JSONObject object = new JSONObject();
    try {
      for (int i = 0; i < pairs.length; i += 2) object.put(
        (String) pairs[i],
        pairs[i + 1] == null ? JSONObject.NULL : pairs[i + 1]
      );
    } catch (Exception e) {
      throw new IllegalArgumentException(e);
    }
    return object;
  }

  static JSONArray arr(Object... values) {
    JSONArray array = new JSONArray();
    for (Object value : values) array.put(value);
    return array;
  }

  static String nullable(JSONObject object, String key) {
    return object.isNull(key) ? null : object.optString(key);
  }

  static final class ApiError extends Exception {

    final int status;

    ApiError(int status, String message) {
      super(message);
      this.status = status;
    }
  }
}
