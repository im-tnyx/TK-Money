package android.content;
import java.io.File;
import android.content.pm.ApplicationInfo;
import android.os.UserManager;
/** JVM fixture context only; production classifier reads real fixture files. */
public final class Context {
  public File root, deviceRoot; public String packageName = "com.tanik"; public UserManager user = new UserManager();
  public Context(File cp, File dp) { root = cp; deviceRoot = dp; }
  public String getPackageName() { return packageName; }
  public ApplicationInfo getApplicationInfo() { ApplicationInfo a = new ApplicationInfo(); a.dataDir = root.toString(); return a; }
  public File getDataDir() { return root; }
  public Context createDeviceProtectedStorageContext() { return new Context(deviceRoot, deviceRoot); }
  public <T> T getSystemService(Class<T> type) { return type.cast(user); }
}
