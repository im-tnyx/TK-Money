#!/usr/bin/env python3
"""Credential-free static admission for the manual Google development APK."""
import argparse
import hashlib
import json
import re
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


def verify_manifest(document, resource_table=''):
    root = ElementTree.fromstring(document)
    application = root.find('application')
    require(root.tag == 'manifest' and application is not None, 'Android manifest structure invalid')
    android = '{http://schemas.android.com/apk/res/android}'
    require(root.get('package') == 'com.tanik', 'Android package identity mismatch')
    require(application.get(android + 'debuggable') == 'true', 'Debug manifest required')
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


def verify(apk, sdk, debug_graph, release_graph, source, expected_head, expected_tree, expected_lock, dedicated,
           independently_attested_release=False):
    require(apk.is_file() and apk.stat().st_size > 0, 'APK missing')
    require(re.fullmatch(r'[0-9a-f]{40}', expected_head) and re.fullmatch(r'[0-9a-f]{40}', expected_tree), 'exact source required')
    require(re.fullmatch(r'[0-9a-f]{64}', expected_lock), 'exact lock required')
    if source is not None:
        require(run('git', '-C', str(source), 'rev-parse', 'HEAD').strip() == expected_head, 'source HEAD mismatch')
        require(run('git', '-C', str(source), 'rev-parse', 'HEAD^{tree}').strip() == expected_tree, 'source tree mismatch')
        require(hashlib.sha256((source / 'package-lock.json').read_bytes()).hexdigest() == expected_lock, 'lock digest mismatch')
    bt = sdk / 'build-tools' / '37.0.0'
    analyzer = sdk / 'cmdline-tools' / 'latest' / 'bin' / 'apkanalyzer'
    signature = run(str(bt / 'apksigner'), 'verify', '--verbose', '--print-certs', str(apk))
    require('Verified using v2 scheme (APK Signature Scheme v2): true' in signature, 'v2 signature invalid')
    sha1, sha256cert = fingerprint(signature, 'SHA-1'), fingerprint(signature, 'SHA-256')
    if dedicated:
        require(sha1 == CERT_SHA1 and sha256cert == CERT_SHA256, 'dedicated development certificate mismatch')
        require('Verified using v1 scheme (JAR signing): false' in signature and
                'Verified using v3 scheme (APK Signature Scheme v3): false' in signature,
                'unexpected additional signing scheme')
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
        require(all(not n.startswith('/') and '..' not in Path(n).parts for n in names), 'unsafe ZIP entry')
        abis = {n.split('/')[1] for n in names if n.startswith('lib/') and n.endswith('.so')}
        require(abis == ABIS, 'four-ABI set mismatch')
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
    require('BUILD SUCCESSFUL' in release_text, 'dependency graph incomplete')
    for dep in GOOGLE_DEBUG_DEPS:
        coordinate = dep.rsplit(':', 1)[0]
        require(not re.search(re.escape(coordinate) + r'(?=[:\s]|$)', release_text),
                'Release Google SDK isolation failed')


def verify_google_debug_dependencies(debug_text):
    require('BUILD SUCCESSFUL' in debug_text and all(dep in debug_text for dep in GOOGLE_DEBUG_DEPS),
            'Debug Google SDK dependency graph incomplete')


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
        args.output.write_text(json.dumps(receipt, sort_keys=True, indent=2) + '\n')
        print('Google development APK static verification passed.')
    except (ValueError, OSError, subprocess.CalledProcessError, subprocess.TimeoutExpired,
            zipfile.BadZipFile, ElementTree.ParseError):
        print('Google development APK static verification failed.', file=sys.stderr)
        sys.exit(1)


if __name__ == '__main__':
    main()
