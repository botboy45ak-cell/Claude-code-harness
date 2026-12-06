package dev.forge.mobile;

import static org.junit.Assert.*;

import androidx.test.core.app.ApplicationProvider;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.io.*;
import java.util.zip.*;
import org.json.JSONObject;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public final class WorkspaceTest {

  private File temporary;
  private Workspace workspace;

  @Before
  public void setUp() throws Exception {
    temporary = new File(
      ApplicationProvider.getApplicationContext().getCacheDir(),
      "forge-test-" + System.nanoTime()
    );
    assertTrue(temporary.mkdirs());
    workspace = new Workspace(temporary);
  }

  @After
  public void tearDown() {
    Workspace.deleteTree(temporary);
  }

  @Test
  public void testCreateReadAndBoundaries() throws Exception {
    workspace.write("src/hello.js", "const hello = 'Android';\n");
    assertEquals("const hello = 'Android';\n", workspace.read("src/hello.js"));
    for (String path : new String[] {
      "../escape",
      ".env",
      ".git/config",
      ".ssh/id_rsa",
    }) {
      try {
        workspace.write(path, "no");
        fail("Path should be blocked: " + path);
      } catch (J.ApiError expected) {
        assertTrue(expected.status >= 400);
      }
    }
  }

  @Test
  public void testKeystoreEncryption() throws Exception {
    CredentialVault vault = new CredentialVault();
    JSONObject encrypted = vault.encrypt("test-only-secret");
    assertFalse(encrypted.toString().contains("test-only-secret"));
    assertEquals("test-only-secret", vault.decrypt(encrypted));
    encrypted.put("content", "invalid");
    assertEquals("", vault.decrypt(encrypted));
  }

  @Test
  public void testZipSlipIsRejectedAndPreviousProjectKept() throws Exception {
    File previous = workspace.root;
    workspace.write("retained.txt", "previous project");
    ByteArrayOutputStream buffer = new ByteArrayOutputStream();
    try (ZipOutputStream zip = new ZipOutputStream(buffer)) {
      zip.putNextEntry(new ZipEntry("../escape.txt"));
      zip.write("no".getBytes(java.nio.charset.StandardCharsets.UTF_8));
      zip.closeEntry();
    }
    try {
      workspace.importZip(new ByteArrayInputStream(buffer.toByteArray()));
      fail("ZIP traversal should fail");
    } catch (J.ApiError | ZipException expected) {
      // Android 14+ may reject traversal in getNextEntry before our path check.
      assertEquals(previous, workspace.root);
      assertFalse(new File(temporary, "escape.txt").exists());
      assertEquals("previous project", workspace.read("retained.txt"));
    }
  }
}
