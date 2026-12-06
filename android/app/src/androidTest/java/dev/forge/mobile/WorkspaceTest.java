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

  @Test
  public void testMixedBinaryAssetsAndUtf8ArePreserved() throws Exception {
    byte[] image = new byte[] { (byte) 0x89, 0x50, 0x4e, 0x47, 0, (byte) 0xff };
    ByteArrayOutputStream bytes = new ByteArrayOutputStream();
    try (ZipOutputStream zip = new ZipOutputStream(bytes)) {
      zip.putNextEntry(new ZipEntry("assets/picture.png"));
      zip.write(image);
      zip.closeEntry();
      zip.putNextEntry(new ZipEntry("src/example.unusual-extension"));
      zip.write(
        "hello दुनिया".getBytes(java.nio.charset.StandardCharsets.UTF_8)
      );
      zip.closeEntry();
      zip.putNextEntry(new ZipEntry("document.pdf"));
      zip.write(new byte[] { '%', 'P', 'D', 'F', 0, (byte) 0xff });
      zip.closeEntry();
    }
    workspace.importZip(new ByteArrayInputStream(bytes.toByteArray()));
    assertArrayEquals(
      image,
      java.nio.file.Files.readAllBytes(
        workspace.safe("assets/picture.png").toPath()
      )
    );
    assertTrue(workspace.view("assets/picture.png").getBoolean("binary"));
    assertTrue(workspace.view("document.pdf").getBoolean("binary"));
    assertEquals(
      "hello दुनिया",
      workspace.read("src/example.unusual-extension")
    );
    java.nio.file.Files.write(
      workspace.safe("invalid.txt").toPath(),
      new byte[] { (byte) 0xc3, 0x28 }
    );
    assertTrue(workspace.view("invalid.txt").getBoolean("binary"));
    byte[] large = new byte[Workspace.LIMIT + 1];
    java.nio.file.Files.write(workspace.safe("large.dat").toPath(), large);
    assertTrue(workspace.view("large.dat").getBoolean("binary"));
    ByteArrayOutputStream exported = new ByteArrayOutputStream();
    workspace.exportZip(exported);
    try (
      ZipInputStream zip = new ZipInputStream(
        new ByteArrayInputStream(exported.toByteArray())
      )
    ) {
      ZipEntry entry;
      boolean found = false;
      while ((entry = zip.getNextEntry()) != null) {
        if (entry.getName().equals("assets/picture.png")) {
          assertArrayEquals(image, Workspace.readEntry(zip, 100));
          found = true;
        }
      }
      assertTrue(found);
    }
  }

  @Test
  public void testPhoneFolderNamesAndSnapshotGuards() throws Exception {
    for (String name : new String[] { "..", "a/b", "a\\b", "", "." }) {
      try {
        PhoneProjects.validateName(name);
        fail("Unsafe name accepted");
      } catch (IOException expected) {}
    }
    PhoneProjects.validateName("image.webp");
    workspace.write("src/index.ts", "export const ready = true;");
    java.util.Map<String, File> files = new java.util.LinkedHashMap<>();
    PhoneProjects.collect(workspace.root, "", files, 0, new long[] { 0 });
    assertTrue(files.containsKey("src/index.ts"));
    assertEquals(64, PhoneProjects.hash(new byte[] { 1, 2, 3 }).length());
  }

  @Test
  public void testNativeShellStagesChangesWithoutTermux() throws Exception {
    ForgeEngine engine = ForgeEngine.get(
      ApplicationProvider.getApplicationContext()
    );
    File previous = engine.workspace.root;
    String id = null;
    try {
      File project = new File(
        engine.workspace.projects,
        "native-test-" + System.nanoTime()
      );
      engine.workspace.select(project.getPath());
      engine.workspace.write("input.txt", "original");
      byte[] binary = new byte[] { 0, 1, (byte) 0xff };
      java.nio.file.Files.write(
        engine.workspace.safe("image.bin").toPath(),
        binary
      );
      JSONObject job = engine.newJob(
        "cat input.txt; printf changed > input.txt; printf new > generated.txt; test -f image.bin",
        "android-shell",
        "command"
      );
      id = job.getString("id");
      NativeCommandRunner.run(engine, id);
      assertEquals(job.toString(), "complete", job.getString("status"));
      assertEquals(0, job.getInt("exitCode"));
      assertTrue(job.getString("output").contains("original"));
      assertEquals("original", engine.workspace.read("input.txt"));
      assertFalse(engine.workspace.safe("generated.txt").exists());
      assertArrayEquals(
        binary,
        java.nio.file.Files.readAllBytes(
          engine.workspace.safe("image.bin").toPath()
        )
      );
      assertEquals(2, job.getJSONArray("proposals").length());
      assertFalse(
        new File(engine.context.getCacheDir(), "commands/" + id).exists()
      );
    } finally {
      File project = engine.workspace.root;
      engine.workspace.root = previous;
      if (!project.equals(previous)) Workspace.deleteTree(project);
      if (id != null) {
        engine.jobs.remove(id);
        engine.saveJobs();
      }
    }
  }

  @Test
  public void testPhoneFolderSyncPreservesBinaryAndRejectsConflicts() throws Exception {
    android.content.Context context =
      ApplicationProvider.getApplicationContext();
    android.content.ContentResolver resolver = context.getContentResolver();
    android.net.Uri tree = TestDocumentsProvider.TREE;
    resolver.call(tree, "reset", null, null);
    byte[] binary = new byte[] { 0, 3, (byte) 0xff };
    seedDocument(
      resolver,
      "src/main.js",
      "phone original".getBytes(java.nio.charset.StandardCharsets.UTF_8)
    );
    seedDocument(resolver, "picture.png", binary);
    PhoneProjects projects = new PhoneProjects(context);
    projects.open(workspace, tree);
    File firstCopy = workspace.root;
    try {
      assertTrue(projects.status(workspace).getBoolean("linked"));
      assertEquals("phone original", workspace.read("src/main.js"));
      assertArrayEquals(
        binary,
        java.nio.file.Files.readAllBytes(workspace.safe("picture.png").toPath())
      );
      workspace.write("src/main.js", "changed on Forge");
      workspace.write("new/folder/file.weird", "new file");
      assertEquals(2, projects.sync(workspace).getInt("written"));
      assertEquals(
        "changed on Forge",
        new String(
          readDocument(resolver, "src/main.js"),
          java.nio.charset.StandardCharsets.UTF_8
        )
      );
      assertEquals(
        "new file",
        new String(
          readDocument(resolver, "new/folder/file.weird"),
          java.nio.charset.StandardCharsets.UTF_8
        )
      );
      assertArrayEquals(binary, readDocument(resolver, "picture.png"));
      assertEquals(0, projects.sync(workspace).getInt("written"));
      seedDocument(
        resolver,
        "src/main.js",
        "edited outside Forge".getBytes(java.nio.charset.StandardCharsets.UTF_8)
      );
      workspace.write("src/main.js", "unsynced local work");
      workspace.write("do-not-write.txt", "not before conflict preflight");
      try {
        projects.sync(workspace);
        fail("External edit should conflict");
      } catch (J.ApiError error) {
        assertEquals(409, error.status);
      }
      assertNull(readDocument(resolver, "do-not-write.txt"));
      assertEquals(
        "edited outside Forge",
        new String(
          readDocument(resolver, "src/main.js"),
          java.nio.charset.StandardCharsets.UTF_8
        )
      );
      projects.open(workspace, tree);
      assertNotEquals(firstCopy, workspace.root);
      assertEquals("edited outside Forge", workspace.read("src/main.js"));
      assertEquals(
        "unsynced local work",
        new String(
          java.nio.file.Files.readAllBytes(
            new File(firstCopy, "src/main.js").toPath()
          ),
          java.nio.charset.StandardCharsets.UTF_8
        )
      );
    } finally {
      Workspace.deleteTree(firstCopy);
      Workspace.deleteTree(workspace.root);
      resolver.call(tree, "reset", null, null);
    }
  }

  private void seedDocument(
    android.content.ContentResolver resolver,
    String path,
    byte[] bytes
  ) {
    android.os.Bundle extras = new android.os.Bundle();
    extras.putString("path", path);
    extras.putByteArray("bytes", bytes);
    resolver.call(TestDocumentsProvider.TREE, "seed", null, extras);
  }

  private byte[] readDocument(
    android.content.ContentResolver resolver,
    String path
  ) {
    android.os.Bundle extras = new android.os.Bundle();
    extras.putString("path", path);
    return resolver
      .call(TestDocumentsProvider.TREE, "read", null, extras)
      .getByteArray("bytes");
  }
}
