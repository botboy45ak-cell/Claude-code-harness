package dev.forge.mobile;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.security.KeyStore;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

final class CredentialVault {

  private SecretKey key() throws Exception {
    KeyStore store = KeyStore.getInstance("AndroidKeyStore");
    store.load(null);
    if (!store.containsAlias("forge-provider-v1")) {
      KeyGenerator generator = KeyGenerator.getInstance(
        KeyProperties.KEY_ALGORITHM_AES,
        "AndroidKeyStore"
      );
      generator.init(
        new KeyGenParameterSpec.Builder(
          "forge-provider-v1",
          KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
        )
          .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
          .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
          .build()
      );
      generator.generateKey();
    }
    return (SecretKey) store.getKey("forge-provider-v1", null);
  }

  JSONObject encrypt(String text) throws Exception {
    Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
    cipher.init(Cipher.ENCRYPT_MODE, key());
    return J.obj(
      "iv",
      Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP),
      "content",
      Base64.encodeToString(
        cipher.doFinal(text.getBytes(java.nio.charset.StandardCharsets.UTF_8)),
        Base64.NO_WRAP
      )
    );
  }

  String decrypt(JSONObject record) {
    if (record == null) return "";
    try {
      Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
      cipher.init(
        Cipher.DECRYPT_MODE,
        key(),
        new GCMParameterSpec(
          128,
          Base64.decode(record.getString("iv"), Base64.NO_WRAP)
        )
      );
      return new String(
        cipher.doFinal(
          Base64.decode(record.getString("content"), Base64.NO_WRAP)
        ),
        java.nio.charset.StandardCharsets.UTF_8
      );
    } catch (Exception e) {
      return "";
    }
  }
}
