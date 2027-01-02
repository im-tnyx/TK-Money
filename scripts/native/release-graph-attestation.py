#!/usr/bin/env python3
"""Trusted, credential-free Release graph receipt for the protected signer."""
import argparse
import base64
import binascii
import hashlib
import json
import os
import re
from pathlib import Path

PROHIBITED = (
    'androidx.credentials:credentials',
    'androidx.credentials:credentials-play-services-auth',
    'com.google.android.libraries.identity.googleid:googleid',
    'com.google.android.gms:play-services-auth',
)
POLICY = 'trusted-main-release-v1'
REPOSITORIES = ('im-tnyx/TK-Money', 'im-tnyx/tnik')
WORKFLOW = '.github/workflows/mobile-qa-build.yml'
KEYS = {'verified', 'policy', 'repository', 'workflow', 'head', 'tree', 'lock', 'artifact',
        'orchestration', 'run', 'attempt', 'toolchain', 'context', 'graphSha256'}
HEX40 = re.compile(r'[0-9a-f]{40}\Z')
HEX64 = re.compile(r'[0-9a-f]{64}\Z')


def require(condition):
    if not condition:
        raise ValueError('Release graph attestation rejected')


def actions_repository():
    name = os.environ.get('GITHUB_REPOSITORY')
    require(name in REPOSITORIES and os.environ.get('GITHUB_REPOSITORY_ID') == '1475367706'
            and os.environ.get('GITHUB_REPOSITORY_OWNER_ID') == '271889561')
    return name


def validate_graph(graph):
    require(len(re.findall(r'(?m)^releaseRuntimeClasspath - .+$', graph)) == 1 and
            len(re.findall(r'(?m)^BUILD SUCCESSFUL(?: in .*)?$', graph)) == 1 and
            re.search(r'(?m)^\+--- project :expo(?:\s|$)', graph) and
            not re.search(r'(?m)\bFAILED\b|\(n\)\s*$', graph))
    for coordinate in PROHIBITED:
        # Matches versioned, substituted, unresolved and versionless Gradle coordinates.
        require(not re.search(r'(?<![\w.:-])' + re.escape(coordinate) + r'(?=[:\s]|$)', graph))


def receipt(graph, head, tree, lock, artifact, orchestration, run, attempt, toolchain, context):
    for value in (head, tree, orchestration):
        require(HEX40.fullmatch(value))
    require(HEX64.fullmatch(lock) and HEX64.fullmatch(artifact) and head == orchestration and
            re.fullmatch(r'[1-9][0-9]*', run) and attempt == '1')
    require(toolchain == 'node24.22.3-npm11.19.1-jdk21-android37-gradle9.4.1')
    require(context == 'google-backup-dev:android:build:main:ephemeral')
    validate_graph(graph.decode('utf-8', 'strict'))
    return dict(verified=True, policy=POLICY, repository=actions_repository(), workflow=WORKFLOW,
                head=head, tree=tree, lock=lock, artifact=artifact, orchestration=orchestration,
                run=run, attempt=attempt, toolchain=toolchain, context=context,
                graphSha256=hashlib.sha256(graph).hexdigest())


def encode(report):
    raw = json.dumps(report, sort_keys=True, separators=(',', ':')).encode()
    return base64.b64encode(raw).decode(), hashlib.sha256(raw).hexdigest()


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result)
        result[key] = value
    return result


def verify(encoded, digest, expected):
    require(HEX64.fullmatch(digest) and len(encoded) <= 5464 and re.fullmatch(r'[A-Za-z0-9+/]+={0,2}', encoded))
    raw = base64.b64decode(encoded, validate=True)
    require(hashlib.sha256(raw).hexdigest() == digest and len(raw) < 4096)
    report = json.loads(raw, object_pairs_hook=unique_object)
    require(type(report) is dict and set(report) == KEYS and report['verified'] is True)
    require(report['policy'] == POLICY and report['repository'] == actions_repository() and report['workflow'] == WORKFLOW)
    require(HEX64.fullmatch(report['graphSha256']) and HEX64.fullmatch(report['lock']) and
            HEX64.fullmatch(report['artifact']) and HEX40.fullmatch(report['head']) and
            HEX40.fullmatch(report['tree']) and re.fullmatch(r'[1-9][0-9]*', report['run']))
    for key, value in expected.items():
        require(report[key] == value)
    require(report['head'] == report['orchestration'] and report['attempt'] == '1' and
            report['toolchain'] == 'node24.22.3-npm11.19.1-jdk21-android37-gradle9.4.1' and
            report['context'] == 'google-backup-dev:android:build:main:ephemeral')
    return report


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('operation', choices=('create', 'verify'))
    parser.add_argument('--graph', type=Path)
    parser.add_argument('--encoded')
    parser.add_argument('--digest')
    parser.add_argument('--output', type=Path)
    for name in ('head', 'tree', 'lock', 'artifact', 'orchestration', 'run', 'attempt', 'toolchain', 'context'):
        parser.add_argument('--' + name, required=True)
    args = parser.parse_args()
    expected = {name: getattr(args, name) for name in
                ('head', 'tree', 'lock', 'artifact', 'orchestration', 'run', 'attempt', 'toolchain', 'context')}
    try:
        if args.operation == 'create':
            require(args.graph is not None and args.output is not None)
            report = receipt(args.graph.read_bytes(), **expected)
            encoded, digest = encode(report)
            with args.output.open('a') as stream:
                stream.write(f'verified=true\nreport={encoded}\nreport_sha256={digest}\n')
        else:
            require(args.encoded is not None and args.digest is not None)
            verify(args.encoded, args.digest, expected)
        print('Trusted Release graph attestation passed.')
    except (ValueError, OSError, UnicodeError, binascii.Error, json.JSONDecodeError, KeyError, TypeError):
        raise SystemExit('Trusted Release graph attestation rejected.') from None


if __name__ == '__main__':
    main()
