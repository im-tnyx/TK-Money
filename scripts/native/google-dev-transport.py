#!/usr/bin/env python3
"""Encrypted-only transport for the manual Google development APK lane."""
import argparse
import hashlib
import os
import ssl
import stat
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

INPUT_NAMES = {'Tanik-debug.apk', 'build-info.json', 'debug-dependencies.log', 'release-dependencies.log'}
MAX_INPUT = 800 * 1024 * 1024
LIMITS = {'Tanik-debug.apk': 512 * 1024**2, 'build-info.json': 64 * 1024,
          'debug-dependencies.log': 32 * 1024**2, 'release-dependencies.log': 32 * 1024**2}


def require(ok):
    if not ok:
        raise ValueError('Invalid Google development artifact transport.')


def regular(path, limit=MAX_INPUT):
    metadata = path.lstat()
    require(stat.S_ISREG(metadata.st_mode) and metadata.st_nlink == 1 and 0 < metadata.st_size <= limit)


def pack(directory, output):
    require(stat.S_ISDIR(directory.lstat().st_mode))
    require({p.name for p in directory.iterdir()} == INPUT_NAMES)
    for name in INPUT_NAMES:
        regular(directory / name, LIMITS[name])
    with zipfile.ZipFile(output, 'x', compression=zipfile.ZIP_STORED, allowZip64=False) as archive:
        for name in sorted(INPUT_NAMES):
            archive.write(directory / name, name)


def unpack(archive_path, directory):
    regular(archive_path)
    with zipfile.ZipFile(archive_path) as archive:
        infos = archive.infolist()
        require({i.filename for i in infos} == INPUT_NAMES and len(infos) == len(INPUT_NAMES))
        require(not archive.comment and all(
            i.filename == i.orig_filename and stat.S_ISREG(i.external_attr >> 16) and
            not i.flag_bits and not i.extra and not i.comment and
            0 < i.file_size == i.compress_size <= LIMITS[i.filename] and i.compress_type == zipfile.ZIP_STORED
            for i in infos))
        require(sum(i.file_size for i in infos) <= MAX_INPUT)
        for info in infos:
            with archive.open(info) as source, (directory / info.filename).open('xb') as target:
                while block := source.read(1024 * 1024):
                    target.write(block)
        require(archive.testzip() is None)


def cms(mode, source, output, certificate_pem, private_key_pem=None):
    regular(source)
    require(mode in {'encrypt', 'decrypt'} and not os.path.lexists(output))
    require(certificate_pem.startswith('-----BEGIN CERTIFICATE-----'))
    expected_certificate = os.environ.get('TANIK_TRANSPORT_CERT_SHA256', '')
    require(len(expected_certificate) == 64 and all(c in '0123456789abcdef' for c in expected_certificate))
    require(hashlib.sha256(ssl.PEM_cert_to_DER_cert(certificate_pem)).hexdigest() == expected_certificate)
    if mode == 'decrypt':
        require(private_key_pem and private_key_pem.startswith('-----BEGIN PRIVATE KEY-----'))
    with tempfile.TemporaryDirectory(prefix='tanik-google-transport-', dir=output.parent) as temp:
        staged = Path(temp) / 'result'
        cert = Path(temp) / 'recipient.pem'
        cert.write_text(certificate_pem)
        cert.chmod(0o600)
        if mode == 'encrypt':
            command = ['openssl', 'cms', '-encrypt', '-binary', '-aes256', '-outform', 'DER',
                       '-in', str(source), '-out', str(staged), str(cert)]
        else:
            key = Path(temp) / 'private.pem'
            key.write_text(private_key_pem)
            key.chmod(0o600)
            command = ['openssl', 'cms', '-decrypt', '-binary', '-inform', 'DER',
                       '-in', str(source), '-out', str(staged), '-recip', str(cert), '-inkey', str(key)]
        subprocess.run(command, env={'PATH': '/usr/bin:/bin'}, check=True, stdin=subprocess.DEVNULL,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=180)
        regular(staged)
        os.link(staged, output)  # Atomically publish only a complete, private file. Never overwrite.


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    parser.add_argument('mode', choices=('pack', 'unpack', 'encrypt', 'decrypt'))
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    try:
        if args.mode == 'pack':
            pack(args.source, args.output)
        elif args.mode == 'unpack':
            args.output.mkdir(mode=0o700, parents=False, exist_ok=False)
            try:
                unpack(args.source, args.output)
            except Exception:
                shutil.rmtree(args.output)
                raise
        else:
            certificate = os.environ['TANIK_TRANSPORT_CERT_PEM']
            key = os.environ.get('TANIK_TRANSPORT_PRIVATE_KEY_PEM') if args.mode == 'decrypt' else None
            cms(args.mode, args.source, args.output, certificate, key)
        print('Encrypted transport operation passed: ' + args.mode)
    except (ValueError, KeyError, OSError, subprocess.CalledProcessError, subprocess.TimeoutExpired, zipfile.BadZipFile):
        print('Encrypted transport operation denied.', file=sys.stderr)
        sys.exit(1)


if __name__ == '__main__':
    main()
