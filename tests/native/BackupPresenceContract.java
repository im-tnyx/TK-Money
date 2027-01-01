import java.io.*;import java.nio.file.*;import java.lang.reflect.*;import java.security.*;import java.security.cert.Certificate;import java.util.*;
/** Host fixtures only: no device execution, production inventory substitution or credential values. */
public final class BackupPresenceContract {
  static final String DATA="expo.modules.kotlin.PersistentDataManager.xml", UI="expo_ui_preferences.xml", ID="tkmoney.maintenance.installation.v1";
  static List<String> aliases=new ArrayList<>();static int keyReads=0,count=0;static boolean baseline;static boolean failLoad=false;static Object owner;static Method inspect;
  public static final class Store extends KeyStoreSpi {
    public Enumeration<String> engineAliases(){return Collections.enumeration(aliases);} public void engineLoad(InputStream in,char[] p){if(failLoad)throw new IllegalStateException("inaccessible fixture store");} public int engineSize(){return aliases.size();}
    public Key engineGetKey(String a,char[] p){keyReads++;throw new AssertionError("Keys must never be read");} public Certificate[] engineGetCertificateChain(String a){throw new AssertionError();} public Certificate engineGetCertificate(String a){throw new AssertionError();}
    public Date engineGetCreationDate(String a){return null;}public void engineSetKeyEntry(String a,Key k,char[] p,Certificate[] c){throw new AssertionError();}public void engineSetKeyEntry(String a,byte[] k,Certificate[] c){throw new AssertionError();}public void engineSetCertificateEntry(String a,Certificate c){throw new AssertionError();}public void engineDeleteEntry(String a){throw new AssertionError();}public boolean engineContainsAlias(String a){return aliases.contains(a);}public boolean engineIsKeyEntry(String a){return aliases.contains(a);}public boolean engineIsCertificateEntry(String a){return false;}public String engineGetCertificateAlias(Certificate c){return null;}public void engineStore(OutputStream o,char[] p){throw new AssertionError();}
  }
  static android.content.Context context()throws Exception {Path p=Files.createTempDirectory("backup-presence-");File cp=Files.createDirectory(p.resolve("cp")).toFile(),dp=Files.createDirectory(p.resolve("dp")).toFile();aliases=new ArrayList<>();failLoad=false;return new android.content.Context(cp,dp);}
  static void put(File root,String name,String xml)throws Exception {Path p=root.toPath().resolve("shared_prefs");Files.createDirectories(p);Files.writeString(p.resolve(name),xml);}
  static void check(String label,android.content.Context c,String expected)throws Exception {String actual=inspect.invoke(owner,c).toString();if(!actual.equals(expected))throw new AssertionError(label+" expected "+expected+" got "+actual);System.out.println(label+"|"+actual);count++;}
  static void file(String label,String name,String xml,String expected,boolean observed)throws Exception {var c=context();put(c.root,name,xml);check(label,c,baseline&&observed?"UNKNOWN":expected);}
  public static void main(String[] args)throws Exception {
    baseline=args.length>0&&args[0].equals("baseline");Provider provider=new Provider("FixtureAndroidKeyStore","1","metadata-only unit fixtures"){};provider.put("KeyStore.AndroidKeyStore",Store.class.getName());Security.addProvider(provider);
    Class<?> t=Class.forName("com.tanik.backup.google.BackupPresence");owner=t.getField("INSTANCE").get(null);inspect=t.getDeclaredMethod("inspect",android.content.Context.class);
    file("observed-empty-activity-store",DATA,"<?xml version='1.0'?><map />","VERIFIED_ABSENT",true);
    file("observed-ui-color",UI,"<map><int name='expoRootBackgroundColor' value='-1'/></map>","VERIFIED_ABSENT",true);
    file("empty-ui-store",UI,"<map/>","VERIFIED_ABSENT",true);
    for(String x:List.of("<map><string name='bundle'>synthetic-opaque</string><long name='expire' value='1'/></map>","<map><long name='expire' value='1'/></map>","<map><string name='oauth'>synthetic</string></map>"))file("populated-activity-unknown",DATA,x,"UNKNOWN",false);
    for(String name:List.of(DATA,UI))for(String x:List.of("<map>unexpected text</map>","<map><x/></map>","<map broken='1'/>","<!DOCTYPE map><map/>","<map><!-- opaque --></map>","<map><?opaque x?></map>","<map>","<map/><map/>"))file("malformed-framework",name,x,"UNKNOWN",false);
    for(String x:List.of("<map><string name='expoRootBackgroundColor'>synthetic</string></map>","<map><int name='other' value='1'/></map>","<map><int name='expoRootBackgroundColor' value='2147483648'/></map>","<map><int name='expoRootBackgroundColor' value='1'/><int name='expoRootBackgroundColor' value='2'/></map>","<map><int name='expoRootBackgroundColor' value='1' extra='x'/></map>","<map><int name='expoRootBackgroundColor' value='1'>opaque</int></map>"))file("unexpected-ui-entry",UI,x,"UNKNOWN",false);
    for(String n:List.of(DATA,UI)){file("framework-atomic-backup",n+".bak","<map/>","UNKNOWN",false);var c=context();put(c.deviceRoot,n,"<map/>");check("device-protected-framework-not-owned",c,"UNKNOWN");}
    file("empty-framework",UI,"","UNKNOWN",false);file("oversized-framework",DATA,"<map>"+" ".repeat(262145)+"</map>","UNKNOWN",false);
    file("identity-only","SecureStore.xml","<map><string name='"+ID+"'>synthetic</string></map>","VERIFIED_ABSENT",false);
    file("credential-entry","SecureStore.xml","<map><string name='tkmoney.backup.fixture'>synthetic</string></map>","VERIFIED_PRESENT",false);
    file("Google-sign-in-file","com.google.android.gms.signin.xml","<map/>","VERIFIED_PRESENT",false);
    file("unknown-namespace","expo.unreviewed.xml","<map/>","UNKNOWN",false);
    var c=context();c.user.unlocked=false;check("locked-user",c,"UNKNOWN");c=context();failLoad=true;check("inaccessible-keystore",c,"UNKNOWN");c=context();c.packageName="other";check("foreign-package",c,"UNKNOWN");c=context();c.root=new File(c.root,"missing");check("inaccessible-root",c,"UNKNOWN");
    c=context();aliases.add("AES/GCM/NoPadding:"+ID+":keystoreUnauthenticated");check("identity-alias",c,"VERIFIED_ABSENT");c=context();aliases.add("unexpected");check("unknown-alias",c,"UNKNOWN");c=context();aliases.add("tkmoney.backup.fixture");check("backup-alias",c,"VERIFIED_PRESENT");
    c=context();put(c.root,DATA,"<map><string name='bundle'>synthetic</string></map>");put(c.deviceRoot,"SecureStore.xml","<map><string name='tkmoney.backup.fixture'>synthetic</string></map>");check("device-protected-credential-dominates",c,"VERIFIED_PRESENT");if(keyReads!=0)throw new AssertionError("key read");System.out.println("PASS "+count+"/"+count+" keyReads=0");
  }
}
