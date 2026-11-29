#!/usr/bin/env bash
# Local, disposable fixtures for trusted guard source-integrity enforcement.
set -euo pipefail
script_dir="$(cd "$(dirname "$0")" && pwd)"
checker="$script_dir/check_guard_integrity.sh"
[ -f "$checker" ] || { echo "integrity checker not found" >&2; exit 2; }
workdir="$(mktemp -d)"
trap 'rm -rf "$workdir"' EXIT
repo="$workdir/repo"
git init -q -b main "$repo"
git -C "$repo" config user.name "Test Runner"
git -C "$repo" config user.email "runner@example.invalid"
git -C "$repo" config commit.gpgsign false
mkdir -p "$repo/scripts/attribution-guard" "$repo/.github/workflows"
printf 'base\n' > "$repo/README.md"
printf 'base\n' > "$repo/AGENTS.md"
printf 'base\n' > "$repo/scripts/attribution-guard/check_commit_attribution.sh"
printf 'base\n' > "$repo/.github/workflows/commit-attribution-guard.yml"
git -C "$repo" add .
git -C "$repo" commit -q -m "chore: base fixture"
base_sha="$(git -C "$repo" rev-parse HEAD)"
passed=0
failed=0

check_case() {
  local expected_rc="$1" label="$2" head_sha="$3" rc=0 output
  output="$(cd "$repo" && bash "$checker" "$base_sha" "$head_sha" 2>&1)" || rc=$?
  if [ "$rc" -eq "$expected_rc" ]; then
    echo "PASS  $label"
    passed=$((passed+1))
  else
    echo "FAIL  $label (expected $expected_rc got $rc): $output"
    failed=$((failed+1))
  fi
}

run_case() {
  local expected_rc="$1" label="$2" path="$3" content="${4:-changed}" head_sha
  git -C "$repo" reset -q --hard "$base_sha"
  git -C "$repo" clean -q -fd
  mkdir -p "$repo/$(dirname "$path")"
  printf '%s\n' "$content" >> "$repo/$path"
  git -C "$repo" add -- "$path"
  git -C "$repo" commit -q -m 'test: edit'
  head_sha="$(git -C "$repo" rev-parse HEAD)"
  check_case "$expected_rc" "$label" "$head_sha"
}

run_case 0 "normal application code" "src/workout.ts"
run_case 0 "normal product docs" "docs/PRODUCT.md"
run_case 0 "unrelated script" "scripts/other.sh"
run_case 0 "unrelated script in a sibling directory" "scripts/maintenance/check.sh"
run_case 1 "modified scanner" "scripts/attribution-guard/check_commit_attribution.sh"
run_case 1 "root attributes affecting guard checkout" ".gitattributes" "scripts/attribution-guard/*.sh text eol=crlf"
run_case 1 "script attributes affecting guard checkout" "scripts/.gitattributes" "*.sh text eol=crlf"
run_case 1 "guard directory checkout attributes" "scripts/attribution-guard/.gitattributes" "*.sh text eol=crlf"
run_case 1 "new file in the attribution guard directory" "scripts/attribution-guard/helpers/check.sh"
run_case 1 "modified trusted workflow" ".github/workflows/commit-attribution-guard.yml"
run_case 1 "new workflow" ".github/workflows/untrusted.yml"
run_case 1 "policy modification" "AGENTS.md"
run_case 1 "activation guide modification" "docs/commit-attribution-guard.md"
run_case 1 "scanner test weakening" "scripts/attribution-guard/check_commit_attribution_test.sh"
run_case 1 "integrity checker weakening" "scripts/attribution-guard/check_guard_integrity.sh"

# A rename still changes a protected path.
git -C "$repo" reset -q --hard "$base_sha"
git -C "$repo" clean -q -fd
git -C "$repo" mv scripts/attribution-guard/check_commit_attribution.sh scripts/old_checker.sh
git -C "$repo" commit -q -m 'test: rename checker'
head_sha="$(git -C "$repo" rev-parse HEAD)"
check_case 1 "rename protected checker" "$head_sha"
ATTRIBUTION_GUARD_CHANGE_APPROVED_PR_HEAD="42:$head_sha" \
  check_case 1 "the legacy approval cannot turn a guarded SHA green" "$head_sha"
check_case 2 "invalid SHA fails closed" not-a-sha

echo
echo "check_guard_integrity_test: $passed passed, $failed failed"
[ "$failed" -eq 0 ]
