#!/usr/bin/env python3
"""Credential-free static admission for the manual Google development APK."""
import argparse
import hashlib
import json
import re
import stat
import struct
import subprocess
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree

ANDROID_CLIENT = '335172208695-7n63krdhf85vrqlml9pogkt03naea6l1.apps.googleusercontent.com'
WEB_AUDIENCE = '335172208695-0uvkeflqk4g8rc9mrfsi41vdrt5rj45q.apps.googleusercontent.com'
CERT_SHA1 = '0b3c39b5bb0f598e83065993618f1fb0df31bdae'
CERT_SHA256 = 'e55b14e1948afa9f64fb17579c9bee70f6bb51be9bea712acd6ec3e47b695c02'
ABIS = {'arm64-v8a', 'armeabi-v7a', 'x86', 'x86_64'}
GOOGLE_DEBUG_DEPS = (
    'androidx.credentials:credentials:1.6.0',
    'androidx.credentials:credentials-play-services-auth:1.6.0',
    'com.google.android.libraries.identity.googleid:googleid:1.2.0',
    'com.google.android.gms:play-services-auth:22.0.0',
)


def run(*args):
    return subprocess.run(args, check=True, capture_output=True, text=True, timeout=120).stdout


def require(ok, label):
    if not ok:
        raise ValueError(label)


def fingerprint(report, algorithm):
    matches = re.findall(r'^V2 Signer: certificate ' + algorithm + r' digest: ([0-9a-f]+)$', report, re.M)
    require(len(matches) == 1, 'single V2 signing identity required')
    return matches[0]


def verify_dedicated_signature(signature):
    schemes = re.findall(r'^Verified using (v[\d.]+) scheme .*: (true|false)$', signature, re.M)
    require([scheme for scheme, valid in schemes if valid == 'true'] == ['v2'] and
            {('v1', 'false'), ('v2', 'true'), ('v3', 'false')} <= set(schemes) and
            re.findall(r'^Number of signers: (\d+)$', signature, re.M) == ['1'],
            'one v2 signer required')
    sha1, sha256 = fingerprint(signature, 'SHA-1'), fingerprint(signature, 'SHA-256')
    require(sha1 == CERT_SHA1 and sha256 == CERT_SHA256, 'dedicated development certificate mismatch')
    return sha1, sha256


def verify_unsigned(apk):
    # This route produces a normal, comment-free, non-ZIP64 Gradle archive.
    # No JAR signer or APK Signing Block is allowed before protected signing.
    with zipfile.ZipFile(apk) as archive, apk.open('rb') as stream:
        require(not any(re.fullmatch(r'META-INF/(?:[^/]+\.(?:SF|RSA|DSA|EC)|SIG-[^/]+)', name, re.I)
                        for name in archive.namelist()), 'unexpected JAR signature')
        stream.seek(-22, 2)
        end = stream.tell()
        marker, disk, first, on_disk, total, size, offset, comment = struct.unpack('<4s4H2IH', stream.read(22))
        require(marker == b'PK\x05\x06' and disk == first == comment == 0 and
                on_disk == total == len(archive.infolist()) < 65535 and
                24 <= offset == archive.start_dir and size + offset == end, 'unexpected ZIP layout')
        stream.seek(offset - 16)
        require(stream.read(16) != b'APK Sig Block 42', 'unexpected APK signing block')


def verify_manifest(document, resource_table=''):
    root = ElementTree.fromstring(document)
    application = root.find('application')
    require(root.tag == 'manifest' and len(root.findall('application')) == 1, 'Android manifest structure invalid')
    android = '{http://schemas.android.com/apk/res/android}'
    require(root.get('package') == 'com.tanik', 'Android package identity mismatch')
    require(application.get(android + 'debuggable') == 'true', 'Debug manifest required')
    require(application.get(android + 'allowBackup') == 'false' and android + 'backupAgent' not in application.attrib,
            'Android backup must be disabled')
    for attribute, expected in (
        ('fullBackupContent', 'secure_store_backup_rules'),
        ('dataExtractionRules', 'secure_store_data_extraction_rules'),
    ):
        reference = application.get(android + attribute)
        symbolic = reference == '@xml/' + expected
        match = re.fullmatch(r'@ref/(0x[0-9a-fA-F]{8})', reference or '')
        require(symbolic or match is not None, 'SecureStore manifest resource reference mismatch')
        lines = resource_table.splitlines()
        positions = [index for index, line in enumerate(lines) if re.fullmatch(
            r'\s*resource\s+' + (r'0x[0-9a-fA-F]{8}' if symbolic else re.escape(match.group(1))) +
            r'\s+xml/' + expected, line)]
        require(len(positions) == 1, 'SecureStore manifest resource reference mismatch')
        start = positions[0] + 1
        end = next((index for index in range(start, len(lines))
                    if re.match(r'\s*resource\s+', lines[index])), len(lines))
        values = [line.strip() for line in lines[start:end] if line.strip()]
        require(values == ['() (file) res/xml/' + expected + '.xml type=XML'],
                'SecureStore qualified resource configuration rejected')
    entries = list(application.findall('meta-data'))
    for name, value in (
        ('com.tanik.backup.GOOGLE_CLIENT', ANDROID_CLIENT),
        ('com.tanik.backup.GOOGLE_AUDIENCE', WEB_AUDIENCE),
        ('com.tanik.backup.GOOGLE_DEVELOPMENT', 'true'),
    ):
        matching = [entry for entry in entries if entry.get(android + 'name') == name]
        require(len(matching) == 1 and matching[0].get(android + 'value') == value,
                'Google development metadata mismatch')


def verify_securestore_xml(backup_document, transfer_document):
    backup = ElementTree.fromstring(backup_document)
    transfer = ElementTree.fromstring(transfer_document)
    require(backup.tag == 'full-backup-content' and transfer.tag == 'data-extraction-rules',
            'SecureStore backup rules invalid')

    def excluded(parent):
        matches = [item for item in parent.findall('exclude')
                   if item.get('domain') == 'sharedpref' and item.get('path') == 'SecureStore']
        require(len(matches) == 1, 'SecureStore exclusion missing or duplicated')
        require(not any(item.get('domain') == 'sharedpref' and item.get('path') == 'SecureStore'
                        for item in parent.findall('include')), 'SecureStore explicitly included')

    excluded(backup)
    for tag in ('cloud-backup', 'device-transfer'):
        sections = transfer.findall(tag)
        require(len(sections) == 1, 'SecureStore transfer section missing or duplicated')
        excluded(sections[0])


def verify_sensitive_entries(archive):
    # Exact public Expo trust root already measured by the standard QA verifier.
    # Never log the path or read the contents of any other denied entry.
    pattern = r'(?:^|/)(?:\.env(?:\.[^/]*)?|google-services\.json|[^/]+\.(?:db|sqlite[0-9]*|pem|key|jks|p12|pkcs12|pfx|keystore))(?:$|/)'
    matches = [name for name in archive.namelist() if re.search(pattern, name, re.I)]
    if matches:
        require(matches == ['assets/expo-root.pem'] and archive.getinfo(matches[0]).file_size == 1310 and
                hashlib.sha256(archive.read(matches[0])).hexdigest() ==
                '901e7b0da287ca154fc09d982d37769b09ee291255b239265b5b0a8b75165baa',
                'unapproved sensitive archive entry')


def verify(apk, sdk, debug_graph, release_graph, source, expected_head, expected_tree, expected_lock, dedicated,
           independently_attested_release=False):
    metadata = apk.lstat()
    require(stat.S_ISREG(metadata.st_mode) and metadata.st_nlink == 1 and
            22 < metadata.st_size <= 512 * 1024**2, 'APK file unavailable')
    require(re.fullmatch(r'[0-9a-f]{40}', expected_head) and re.fullmatch(r'[0-9a-f]{40}', expected_tree), 'exact source required')
    require(re.fullmatch(r'[0-9a-f]{64}', expected_lock), 'exact lock required')
    if source is not None:
        require(run('git', '-C', str(source), 'rev-parse', 'HEAD').strip() == expected_head, 'source HEAD mismatch')
        require(run('git', '-C', str(source), 'rev-parse', 'HEAD^{tree}').strip() == expected_tree, 'source tree mismatch')
        require(hashlib.sha256((source / 'package-lock.json').read_bytes()).hexdigest() == expected_lock, 'lock digest mismatch')
    bt = sdk / 'build-tools' / '37.0.0'
    analyzer = sdk / 'cmdline-tools' / 'latest' / 'bin' / 'apkanalyzer'
    sha1 = sha256cert = None
    if dedicated:
        signature = run(str(bt / 'apksigner'), 'verify', '--verbose', '--print-certs', str(apk))
        sha1, sha256cert = verify_dedicated_signature(signature)
    else:
        verify_unsigned(apk)
    badging = run(str(bt / 'aapt2'), 'dump', 'badging', str(apk))
    require("package: name='com.tanik'" in badging and 'application-debuggable' in badging, 'package or Debug identity mismatch')
    manifest = run(str(analyzer), 'manifest', 'print', str(apk))
    resources = run(str(bt / 'aapt2'), 'dump', 'resources', str(apk))
    verify_manifest(manifest, resources)
    registration = run(str(analyzer), 'dex', 'code', '--class', 'expo.modules.ExpoModulesPackageList', str(apk))
    require('TanikBackupGoogleModule' in registration, 'native Google module not registered')
    backup = run(str(analyzer), 'resources', 'xml', '--file', 'res/xml/secure_store_backup_rules.xml', str(apk))
    transfer = run(str(analyzer), 'resources', 'xml', '--file', 'res/xml/secure_store_data_extraction_rules.xml', str(apk))
    verify_securestore_xml(backup, transfer)
    with zipfile.ZipFile(apk) as archive:
        names = archive.namelist()
        require(len(names) == len(set(names)), 'duplicate ZIP entry')
        require(all(n and '\\' not in n and not n.startswith('/') and '..' not in Path(n).parts for n in names)
                and all(not stat.S_ISLNK(info.external_attr >> 16) and not info.flag_bits & 1 and
                        info.orig_filename == info.filename for info in archive.infolist())
                and sum(info.file_size for info in archive.infolist()) <= 1024**3, 'unsafe ZIP entry')
        verify_sensitive_entries(archive)
        abis = {n.split('/')[1] for n in names if n.startswith('lib/') and n.endswith('.so')}
        require(abis == ABIS, 'four-ABI set mismatch')
        for abi in abis:
            require(all(f'lib/{abi}/{library}' in names for library in
                        ('libreactnative.so', 'libhermesvm.so', 'libexpo-modules-core.so')),
                    'required native runtime missing')
        require(not any('index.android.bundle' in n for n in names), 'Metro Debug must not embed JS')
        require({'res/xml/secure_store_backup_rules.xml', 'res/xml/secure_store_data_extraction_rules.xml'} <= set(names),
                'SecureStore XML not packaged')
        require(archive.testzip() is None, 'APK ZIP CRC failure')
    run(str(bt / 'zipalign'), '-c', '-P', '16', '4', str(apk))
    debug_text = debug_graph.read_text()
    if independently_attested_release:
        verify_google_debug_dependencies(debug_text)
    else:
        require(release_graph is not None, 'Release graph required without independent attestation')
        verify_google_dependency_isolation(debug_text, release_graph.read_text())
    return {'sourceHead': expected_head, 'sourceTree': expected_tree, 'lockSha256': expected_lock,
            'apkSha256': hashlib.sha256(apk.read_bytes()).hexdigest(), 'apkBytes': apk.stat().st_size,
            'certificateSha1': sha1, 'certificateSha256': sha256cert, 'abis': sorted(abis),
            'dedicatedSigning': dedicated, 'physicalAcceptance': False}


def verify_google_dependency_isolation(debug_text, release_text):
    verify_google_debug_dependencies(debug_text)
    verify_dependency_graph(release_text, 'release')
    for dep in GOOGLE_DEBUG_DEPS:
        coordinate = dep.rsplit(':', 1)[0]
        require(not re.search(re.escape(coordinate) + r'(?=[:\s]|$)', release_text),
                'Release Google SDK isolation failed')


def verify_dependency_graph(text, variant):
    require(len(re.findall(r'^' + variant + r'RuntimeClasspath - .+$', text, re.M)) == 1 and
            len(re.findall(r'^BUILD SUCCESSFUL(?: in .*)?$', text, re.M)) == 1 and
            re.search(r'^\+--- project :expo(?:\s|$)', text, re.M) and
            not re.search(r'\bFAILED\b|\(n\)\s*$', text, re.M), 'dependency graph incomplete')


def verify_google_debug_dependencies(debug_text):
    verify_dependency_graph(debug_text, 'debug')
    for dep in GOOGLE_DEBUG_DEPS:
        coordinate, version = dep.rsplit(':', 1)
        rows = re.findall(r'(?<![\w.:-])' + re.escape(coordinate) +
                          r'(?=[:\s]|$)([^\r\n]*)', debug_text)
        require(rows, 'Debug Google SDK dependency missing')
        for row in rows:
            resolved = re.fullmatch(r'(?::([^\s]+))?(?: -> ([^\s]+))?(?: \((?:c|\*)\))?', row)
            require(resolved and (resolved[2] or resolved[1]) == version, 'Debug SDK resolution mismatch')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--apk', type=Path, required=True)
    parser.add_argument('--sdk', type=Path, required=True)
    parser.add_argument('--debug-graph', type=Path, required=True)
    parser.add_argument('--release-graph', type=Path)
    parser.add_argument('--independently-attested-release', action='store_true')
    parser.add_argument('--source', type=Path)
    parser.add_argument('--head', required=True)
    parser.add_argument('--tree', required=True)
    parser.add_argument('--lock', required=True)
    parser.add_argument('--dedicated', action='store_true')
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    try:
        receipt = verify(args.apk, args.sdk, args.debug_graph, args.release_graph,
                         args.source, args.head, args.tree, args.lock, args.dedicated,
                         args.independently_attested_release)
        with args.output.open('x') as stream:
            stream.write(json.dumps(receipt, sort_keys=True, indent=2) + '\n')
        print('Google development APK static verification passed.')
    except (ValueError, OSError, subprocess.CalledProcessError, subprocess.TimeoutExpired,
            struct.error, zipfile.BadZipFile, ElementTree.ParseError):
        print('Google development APK static verification failed.', file=sys.stderr)
        sys.exit(1)


if __name__ == '__main__':
    main()
