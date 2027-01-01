#!/usr/bin/env python3
"""Trusted protected job only; no PR source execution or key output."""
import base64
import hashlib
import os
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path


def payload(apk):
    with zipfile.ZipFile(apk) as archive:
        names = archive.namelist()
        if len(names) != len(set(names)):
            raise ValueError('duplicate APK entry')
        entries = {}
        for name in names:
            digest = hashlib.sha256()
            with archive.open(name) as stream:
                while block := stream.read(1024 * 1024):
                    digest.update(block)
            entries[name] = digest.digest()
        return entries


def sign(source, output, sdk):
    os.umask(0o077)
    if (source.is_symlink() or not source.is_file() or source.stat().st_nlink != 1 or
            os.path.lexists(output) or source.resolve() == output.resolve()):
        raise ValueError('invalid signing input')
    with source.open('rb') as stream:
        digest = hashlib.sha256()
        while block := stream.read(1024 * 1024):
            digest.update(block)
    if digest.hexdigest() != os.environ['CANDIDATE_SHA256']:
        raise ValueError('APK changed after admission')
    before = payload(source)
    encoded = os.environ['ANDROID_DEV_KEYSTORE_BASE64']
    password = os.environ['ANDROID_DEV_KEYSTORE_PASSWORD']
    key_password = os.environ['ANDROID_DEV_KEY_PASSWORD']
    if not password or not key_password:
        raise ValueError('missing signing credential')
    key_bytes = base64.b64decode(encoded, validate=True)
    if not 1000 <= len(key_bytes) <= 65536:
        raise ValueError('invalid signing key size')
    with tempfile.TemporaryDirectory(prefix='tanik-dev-sign-', dir=output.parent) as directory:
        staged = Path(directory) / 'signed.apk'
        keyfile = Path(directory) / 'development.p12'
        keyfile.write_bytes(key_bytes)
        keyfile.chmod(0o600)
        del key_bytes
        tool = sdk / 'build-tools' / '37.0.0' / 'apksigner'
        env = {'PATH': '/usr/bin:/bin', 'JAVA_HOME': os.environ['JAVA_HOME'],
               'HOME': directory, 'ANDROID_DEV_KEYSTORE_PASSWORD': password,
               'ANDROID_DEV_KEY_PASSWORD': key_password}
        subprocess.run([str(tool), 'sign', '--ks', str(keyfile), '--ks-type', 'PKCS12',
                        '--ks-key-alias', 'tanik-dbr07c-development',
                        '--ks-pass', 'env:ANDROID_DEV_KEYSTORE_PASSWORD',
                        '--key-pass', 'env:ANDROID_DEV_KEY_PASSWORD',
                        '--v1-signing-enabled', 'false', '--v2-signing-enabled', 'true',
                        '--v3-signing-enabled', 'false', '--v4-signing-enabled', 'false',
                        '--out', str(staged), str(source)], env=env, check=True,
                       stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL, timeout=180)
        if before != payload(staged):
            raise ValueError('APK payload changed during signing')
        os.link(staged, output)


if __name__ == '__main__':
    try:
        if len(sys.argv) != 4:
            raise ValueError('arguments')
        sign(Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]))
        print('Protected development APK signing and payload equality passed.')
    except (ValueError, KeyError, OSError, subprocess.CalledProcessError, subprocess.TimeoutExpired,
            zipfile.BadZipFile, base64.binascii.Error):
        print('Protected development APK signing denied.', file=sys.stderr)
        sys.exit(1)
