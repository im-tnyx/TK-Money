"""Credential-free archive inspection for the future protected Android signer.

Do not use this program with signing secrets or run an input archive's code.
Only a trusted current-run artifact, authenticated by the caller, is eligible.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import sys
import tempfile
import zipfile

MIB = 1024 * 1024
LIMITS = {"Tanik-debug.apk": 512 * MIB, "build-info.json": 2 * MIB, "SHA256SUMS": 1024}
MAX_ARCHIVE = 1024 * MIB
MAX_APK_ENTRIES = 40000
MAX_EXPANDED_APK = 1536 * MIB
# Independently enforce the same two-ABI inventory at protected intake.
QA_ABIS = ("arm64-v8a", "x86_64")
NATIVE_LIBRARY = re.compile(r"lib/(?:arm64-v8a|x86_64)/[A-Za-z0-9_.+-]+\.so", re.ASCII)
# Exact public Expo Updates 58.0.24/58.0.25 root CA, never an arbitrary PEM exception.
EXPO_ROOT_PATH = "assets/expo-root.pem"
EXPO_ROOT_BYTES = 1310
EXPO_ROOT_SHA256 = "901e7b0da287ca154fc09d982d37769b09ee291255b239265b5b0a8b75165baa"
V1_SIGNATURE = re.compile(r"META-INF/(?:MANIFEST\.MF|[A-Za-z0-9_-]{1,8}\.(?:SF|RSA|DSA|EC))", re.ASCII)
SENSITIVE = re.compile(
    r"(?:^|/)(?:\.env(?:\.[^/]*)?|google-services\.json|[^/]+\.(?:db|sqlite[0-9]*|pem|key|jks|p12|pfx|pkcs12|keystore))(?:$|/)",
    re.IGNORECASE,
)


def require(condition):
    if not condition:
        raise ValueError("Archive policy rejected input.")


def open_regular(path, limit):
    # The signing lane is Linux. Reject symlinks before opening and never
    # follow a final symlink or block on a FIFO during validation.
    require(Path(path).is_absolute() and str(Path(path).resolve()) == path)
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    try:
        st = os.fstat(fd)
        require(stat.S_ISREG(st.st_mode) and 0 < st.st_size <= limit)
        return os.fdopen(fd, "rb"), st.st_size
    except BaseException:
        os.close(fd)
        raise


def measure(stream, limit, target=None):
    h = hashlib.sha256()
    size = 0
    while True:
        chunk = stream.read(1024 * 1024)
        if not chunk:
            break
        size += len(chunk)
        require(size <= limit)
        h.update(chunk)
        if target is not None:
            target.write(chunk)
    return h.hexdigest(), size


def archive_hash(stream, size):
    stream.seek(0)
    digest, count = measure(stream, size)
    require(count == size)
    stream.seek(0)
    return digest


def file_entry(info, directory=False):
    require(info.orig_filename == info.filename and not info.flag_bits & (1 | 64))
    require(info.compress_type in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED))
    mode = (info.external_attr >> 16) & 0xFFFF
    kind = stat.S_IFMT(mode)
    require(kind in (0, stat.S_IFDIR if directory else stat.S_IFREG))
    require(info.is_dir() == directory and info.file_size >= 0 and info.compress_size >= 0)
    if directory:
        require(info.file_size == 0)
    else:
        require(not info.external_attr & 0x10)


def strict_object(pairs):
    result = {}
    for name, value in pairs:
        require(name not in result)
        result[name] = value
    return result


def reject_constant(_):
    raise ValueError("Invalid JSON constant.")


def unpack_handoff(path, parent, expected_digest, expected_size):
    require(re.fullmatch(r"[0-9a-f]{64}", expected_digest) is not None)
    require(type(expected_size) is int and 0 < expected_size <= MAX_ARCHIVE)
    require(Path(parent).is_absolute() and str(Path(parent).resolve()) == parent and Path(parent).is_dir())
    stream, size = open_regular(path, MAX_ARCHIVE)
    output = None
    try:
        with stream:
            require(size == expected_size and archive_hash(stream, size) == expected_digest)
            with zipfile.ZipFile(stream) as z:
                entries = z.infolist()
                require(len(entries) == len(LIMITS) and {e.filename for e in entries} == set(LIMITS))
                for e in entries:
                    file_entry(e)
                    require(0 < e.file_size <= LIMITS[e.filename] and e.compress_size <= size)
                output = tempfile.mkdtemp(prefix="tanik-signing-intake.", dir=parent)
                measured = {}
                for e in entries:
                    # The output path uses only the exact three-name allowlist;
                    # there is no general-purpose extraction or symlink creation.
                    dest = os.path.join(output, e.filename)
                    with z.open(e) as source, open(dest, "xb") as target:
                        os.chmod(dest, 0o600)
                        digest, count = measure(source, LIMITS[e.filename], target)
                    require(count == e.file_size)
                    measured[e.filename] = (digest, count)
            require(archive_hash(stream, size) == expected_digest)
        with open(os.path.join(output, "build-info.json"), encoding="utf-8") as f:
            info = json.load(f, object_pairs_hook=strict_object, parse_constant=reject_constant)
        require(type(info) is dict)
        return {
            "directory": output, "archiveSha256": expected_digest, "archiveBytes": size,
            "apkSha256": measured["Tanik-debug.apk"][0], "apkBytes": measured["Tanik-debug.apk"][1],
            "infoSha256": measured["build-info.json"][0],
        }
    except BaseException:
        if output is not None:
            shutil.rmtree(output)
        raise


def apk_snapshot(path):
    stream, size = open_regular(path, LIMITS["Tanik-debug.apk"])
    with stream:
        digest = archive_hash(stream, size)
        with zipfile.ZipFile(stream) as z:
            entries = z.infolist()
            require(0 < len(entries) <= MAX_APK_ENTRIES)
            seen = {}
            files = []
            expanded = 0
            for e in entries:
                name = e.filename
                directory = e.is_dir()
                logical = name[:-1] if directory else name
                parts = logical.split("/")
                sensitive = SENSITIVE.search(name) is not None
                require(
                    0 < len(name) <= 1024
                    and not any(c in name for c in ("\\", ":"))
                    and not any(ord(c) < 32 or ord(c) == 127 for c in name)
                    and all(p not in ("", ".", "..") and p == p.strip() for p in parts)
                    and logical not in seen
                    and (not sensitive or (name == EXPO_ROOT_PATH and not directory and e.file_size == EXPO_ROOT_BYTES))
                )
                file_entry(e, directory)
                seen[logical] = directory
                require(e.file_size <= LIMITS["Tanik-debug.apk"] and e.compress_size <= size)
                expanded += e.file_size
                require(expanded <= MAX_EXPANDED_APK)
                # Read every entry, including signature metadata, to check CRC
                # and local-header names. Exclude only known v1 signature names
                # from the payload comparison, not arbitrary META-INF files.
                with z.open(e) as source:
                    entry_hash, count = measure(source, e.file_size)
                require(count == e.file_size)
                if sensitive:
                    require(count == EXPO_ROOT_BYTES and entry_hash == EXPO_ROOT_SHA256)
                if not directory and not V1_SIGNATURE.fullmatch(name):
                    files.append({"name": name, "sha256": entry_hash, "bytes": count, "method": e.compress_type})
            for name in seen:
                parts = name.split("/")
                for i in range(1, len(parts)):
                    parent = "/".join(parts[:i])
                    require(parent not in seen or seen[parent])
            required_paths = ("AndroidManifest.xml", "classes.dex", "assets/index.android.bundle") + tuple(
                f"lib/{abi}/{library}" for abi in QA_ABIS for library in ("libreactnative.so", "libhermesvm.so")
            )
            for required in required_paths:
                require(required in seen and not seen[required])
            for name, directory in seen.items():
                if name.startswith("lib/") and name.endswith(".so"):
                    require(not directory and NATIVE_LIBRARY.fullmatch(name) is not None)
        require(archive_hash(stream, size) == digest)
    files.sort(key=lambda x: x["name"])
    return {"apkSha256": digest, "apkBytes": size, "entries": files}


def main():
    os.umask(0o077)
    try:
        args = sys.argv[1:]
        if len(args) == 5 and args[0] == "handoff":
            require(re.fullmatch(r"[1-9][0-9]{0,9}", args[4]) is not None)
            result = unpack_handoff(args[1], args[2], args[3], int(args[4]))
        elif len(args) == 2 and args[0] == "snapshot":
            result = apk_snapshot(args[1])
        else:
            raise ValueError("Invalid command.")
        print(json.dumps(result, ensure_ascii=True, separators=(",", ":")))
    except Exception:
        # Never echo paths, archive-controlled names, content or process env.
        print("Mobile QA archive inspection failed.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
