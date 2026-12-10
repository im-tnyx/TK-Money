import java.io.DataInputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.PrivateKey;
import java.security.SecureRandom;
import java.security.Signature;
import java.security.cert.X509Certificate;
import java.security.interfaces.RSAPublicKey;
import java.util.Arrays;
import java.util.HexFormat;

// Trusted JDK 17 source-file program. No APK, selected-source code,
// secret output, exported private key or externally supplied challenge.
class VerifyAndroidTestKey {
    private static void require(boolean ok) {
        if (!ok) throw new IllegalArgumentException("Invalid test key.");
    }

    public static void main(String[] args) {
        char[] storePass = null;
        char[] keyPass = null;
        int exitCode = 0;
        try {
            require(args.length == 2 && args[1].matches("[0-9a-f]{64}"));
            Path path = Path.of(args[0]);
            require(Files.isRegularFile(path) && !Files.isSymbolicLink(path));
            require(Files.size(path) >= 32 && Files.size(path) <= 49152);
            // Java's JKS implementation can auto-detect other store formats;
            // require the actual JKS header as well as the configured type.
            try (var in = new DataInputStream(Files.newInputStream(path))) {
                require(in.readInt() == 0xfeedfeed && in.readInt() == 2);
                require(in.readInt() == 1);
            }
            storePass = System.getenv("TANIK_TEST_STORE_PASSWORD").toCharArray();
            keyPass = System.getenv("TANIK_TEST_KEY_PASSWORD").toCharArray();
            require(storePass.length >= 6 && keyPass.length >= 6);
            var store = KeyStore.getInstance("JKS");
            try (var in = Files.newInputStream(path)) {
                store.load(in, storePass);
            }
            String alias = "tanik-test";
            require(store.size() == 1 && store.isKeyEntry(alias));
            var chain = store.getCertificateChain(alias);
            require(chain != null && chain.length == 1 && chain[0] instanceof X509Certificate);
            var cert = (X509Certificate) chain[0];
            cert.checkValidity();
            require(cert.getSubjectX500Principal().equals(cert.getIssuerX500Principal()));
            cert.verify(cert.getPublicKey());
            require(cert.getPublicKey() instanceof RSAPublicKey);
            require(((RSAPublicKey) cert.getPublicKey()).getModulus().bitLength() >= 2048);
            byte[] fingerprint = MessageDigest.getInstance("SHA-256").digest(cert.getEncoded());
            require(MessageDigest.isEqual(fingerprint, HexFormat.of().parseHex(args[1])));
            var key = store.getKey(alias, keyPass);
            require(key instanceof PrivateKey && "RSA".equals(key.getAlgorithm()));
            // Prove private-key access and its match to the pinned certificate.
            // Only a fresh random local challenge is signed, never caller input.
            byte[] challenge = new byte[32];
            new SecureRandom().nextBytes(challenge);
            var signer = Signature.getInstance("SHA256withRSA");
            signer.initSign((PrivateKey) key);
            signer.update(challenge);
            byte[] proof = signer.sign();
            signer.initVerify(cert);
            signer.update(challenge);
            require(signer.verify(proof));
            Arrays.fill(challenge, (byte) 0);
            Arrays.fill(proof, (byte) 0);
            System.out.println(HexFormat.of().formatHex(fingerprint));
        } catch (Exception e) {
            System.err.println("Android test key verification failed.");
            exitCode = 1;
        } finally {
            if (storePass != null) Arrays.fill(storePass, '\0');
            if (keyPass != null) Arrays.fill(keyPass, '\0');
        }
        if (exitCode != 0) System.exit(exitCode);
    }
}
