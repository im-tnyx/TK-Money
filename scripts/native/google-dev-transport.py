#!/usr/bin/env python3
"""Encrypted-only transport for the manual Google development APK lane."""
import argparse
import hashlib
import os
import ssl
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

INPUT_NAMES = {'Tanik-debug.apk', 'build-info.json', 'debug-dependencies.log', 'release-dependencies.log'}
MAX_INPUT = 800 * 1024 * 1024


def require(ok):
    if not ok:
        raise ValueError('Invalid Google development artifact transport.')


def pack(directory, output):
    require({p.name for p in directory.iterdir()} == INPUT_NAMES)
    require(all((directory / n).is_file() and not (directory / n).is_symlink() for n in INPUT_NAMES))
    require((directory / 'Tanik-debug.apk').stat().st_size <= MAX_INPUT)
    with zipfile.ZipFile(output, 'x', compression=zipfile.ZIP_STORED, allowZip64=False) as archive:
        for name in sorted(INPUT_NAMES):
            archive.write(directory / name, name)


def unpack(archive_path, directory):
    require(archive_path.stat().st_size <= MAX_INPUT)
    with zipfile.ZipFile(archive_path) as archive:
        infos = archive.infolist()
        require({i.filename for i in infos} == INPUT_NAMES and len(infos) == len(INPUT_NAMES))
        require(all(i.is_dir() is False and i.file_size <= MAX_INPUT and i.compress_type == zipfile.ZIP_STORED for i in infos))
        require(sum(i.file_size for i in infos) <= MAX_INPUT)
        for info in infos:
            with archive.open(info) as source, (directory / info.filename).open('xb') as target:
                while block := source.read(1024 * 1024):
                    target.write(block)
        require(archive.testzip() is None)


def cms(mode, source, output, certificate_pem, private_key_pem=None):
    require(source.is_file() and source.stat().st_size <= MAX_INPUT)
    require(certificate_pem.startswith('-----BEGIN CERTIFICATE-----'))
    expected_certificate = os.environ.get('TANIK_TRANSPORT_CERT_SHA256', '')
    require(len(expected_certificate) == 64 and all(c in '0123456789abcdef' for c in expected_certificate))
    require(hashlib.sha256(ssl.PEM_cert_to_DER_cert(certificate_pem)).hexdigest() == expected_certificate)
    if mode == 'decrypt':
        require(private_key_pem and private_key_pem.startswith('-----BEGIN PRIVATE KEY-----'))
    with tempfile.TemporaryDirectory(prefix='tanik-google-transport-') as temp:
        cert = Path(temp) / 'recipient.pem'
        cert.write_text(certificate_pem)
        cert.chmod(0o600)
        if mode == 'encrypt':
            command = ['openssl', 'cms', '-encrypt', '-binary', '-aes256', '-outform', 'DER',
                       '-in', str(source), '-out', str(output), str(cert)]
        else:
            key = Path(temp) / 'private.pem'
            key.write_text(private_key_pem)
            key.chmod(0o600)
            command = ['openssl', 'cms', '-decrypt', '-binary', '-inform', 'DER',
                       '-in', str(source), '-out', str(output), '-recip', str(cert), '-inkey', str(key)]
        child_env = dict(os.environ)
        child_env.pop('TANIK_TRANSPORT_PRIVATE_KEY_PEM', None)
        subprocess.run(command, env=child_env, check=True, stdin=subprocess.DEVNULL,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=180)
    require(output.is_file() and 0 < output.stat().st_size <= MAX_INPUT)


def main():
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
            unpack(args.source, args.output)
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
