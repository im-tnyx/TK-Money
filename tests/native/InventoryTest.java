import java.io.File;
import java.lang.reflect.Method;
import java.nio.file.Files;
import java.nio.file.Path;

public final class InventoryTest {
  private static final String PKG = "com.tanik";
  private static final String ID = "tkmoney.maintenance.installation.v1";
  private static final String ENROLL = "tkmoney.maintenance.fresh-enrollment.v1";
  private static Object owner;
  private static Method inspect;
  private static int count;

  private static void check(String label, String name, String xml, String expected) throws Exception {
    Path root = Files.createTempDirectory(Path.of("."), "inventory-fixture-");
    if (name != null) {
      Path directory = Files.createDirectory(root.resolve("shared_prefs"));
      Files.writeString(directory.resolve(name), xml);
    }
    String actual = inspect.invoke(owner, root.toFile(), PKG).toString();
    if (!actual.equals(expected)) throw new AssertionError(label + ": " + actual);
    count++;
    System.out.println(label + " " + actual);
  }

  public static void main(String[] args) throws Exception {
    Class<?> type = Class.forName("com.tanik.backup.google.BackupPresence");
    owner = type.getField("INSTANCE").get(null);
    inspect = type.getDeclaredMethod("inspectPreferences", File.class, String.class);
    inspect.setAccessible(true);
    String identity = "<map><string name='" + ID + "-" + ID + "'>synthetic</string>"
      + "<string name='" + ID + "-" + ENROLL + "'>synthetic</string></map>";
    check("empty-owner-directory", null, null, "VERIFIED_ABSENT");
    check("Expo-SecureStore-identity", "SecureStore.xml", identity, "VERIFIED_ABSENT");
    check("legacy-identity-only", "com.tanik_preferences.xml",
      "<map><string name='" + ID + "'>synthetic</string></map>", "VERIFIED_ABSENT");
    check("known-notification-file", "expo.modules.notifications.SharedPreferencesNotificationsStore.xml",
      "<map/>", "VERIFIED_ABSENT");
    check("synthetic-backup-key", "SecureStore.xml",
      "<map><string name='tkmoney.backup.fixture'>synthetic</string></map>", "VERIFIED_PRESENT");
    check("legacy-sign-in-file", "com.google.android.gms.signin.xml", "<map/>", "VERIFIED_PRESENT");
    check("atomic-identity-backup", "SecureStore.xml.bak", identity, "UNKNOWN");
    check("atomic-backup-custody", "SecureStore.xml.bak",
      "<map><string name='tkmoney.backup.fixture'>synthetic</string></map>", "VERIFIED_PRESENT");
    check("unrecognized-owned-file", "other.xml", "<map/>", "UNKNOWN");
    check("unrecognized-key", "SecureStore.xml",
      "<map><string name='unknown'>synthetic</string></map>", "UNKNOWN");
    check("duplicate-key", "SecureStore.xml",
      "<map><string name='" + ID + "'>synthetic</string><string name='" + ID + "'>synthetic</string></map>", "UNKNOWN");
    check("non-string-identity", "SecureStore.xml",
      "<map><int name='" + ID + "' value='1'/></map>", "UNKNOWN");
    check("document-declaration", "SecureStore.xml",
      "<!DOCTYPE map><map/>", "UNKNOWN");
    check("simple-escaped-text", "SecureStore.xml",
      "<map><string name='" + ID + "'>a&amp;b</string></map>", "VERIFIED_ABSENT");
    check("nested-values", "SecureStore.xml",
      "<map><string name='" + ID + "'><x/></string></map>", "UNKNOWN");
    check("unexpected-map-text", "SecureStore.xml", "<map>unexpected</map>", "UNKNOWN");
    check("whitespace-map", "SecureStore.xml", "<map>  \n </map>", "VERIFIED_ABSENT");
    check("unexpected-map-cdata", "SecureStore.xml", "<map><![CDATA[unknown]]></map>", "UNKNOWN");
    System.out.println("PASS " + count + "/" + count);
  }
}
