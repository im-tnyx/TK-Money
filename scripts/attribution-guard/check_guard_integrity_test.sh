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
mkdir -p "$repo/scripts/attribution-guard" "$repo/.github/workflows" "$repo/src/features"
printf 'base\n' > "$repo/README.md"
printf 'base\n' > "$repo/AGENTS.md"
printf 'base\n' > "$repo/src/features/AGENTS.md"
printf 'base\n' > "$repo/.github/REVIEW_GUIDE.md"
printf 'base\n' > "$repo/scripts/attribution-guard/check_commit_attribution.sh"
printf 'base\n' > "$repo/.github/workflows/commit-attribution-guard.yml"
git -C "$repo" add .
git -C "$repo" commit -q -m "chore: base fixture"
base_sha="$(git -C "$repo" rev-parse HEAD)"
passed=0
failed=0

check_case() {
  local expected_rc="$1" label="$2" head_sha="$3" expected_count="${4:-}" rc=0 output count
  output="$(cd "$repo" && bash "$checker" "$base_sha" "$head_sha" 2>&1)" || rc=$?
  count="$(grep -c '^PROTECTED GUARD CHANGE:' <<< "$output" || true)"
  if [ "$rc" -eq "$expected_rc" ] &&
     { [ -z "$expected_count" ] || [ "$count" -eq "$expected_count" ]; }; then
    echo "PASS  $label"
    passed=$((passed+1))
  else
    echo "FAIL  $label (expected rc=$expected_rc count=${expected_count:-any}, got rc=$rc count=$count): $output"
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
  check_case "$expected_rc" "$label" "$head_sha" "$expected_rc"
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

# Keep the new protection deliberately narrow: canonical instructions and stable
# contracts are protected; operational handoffs and historical receipts are not.
check_case 0 "identical base and head" "$base_sha" 0
run_case 1 "PR template modification" ".github/PULL_REQUEST_TEMPLATE.md"
run_case 1 "existing scoped agent policy" "src/features/AGENTS.md"
run_case 1 "new scoped data policy" "src/data/AGENTS.md"
run_case 1 "new scoped shared policy" "src/shared/AGENTS.md"
run_case 1 "deeply nested agent policy" "src/features/accounts/detail/AGENTS.md"
run_case 1 "agent policy in directory with spaces" "docs/agent context/AGENTS.md"
run_case 1 "agent policy in directory with newline" $'docs/agent\ncontext/AGENTS.md'
run_case 1 "canonical workflow contract" ".ai/core/workflow.md"
run_case 1 "task template contract" ".ai/tasks/TEMPLATE.md"
run_case 1 "review policy contract" ".github/REVIEW_GUIDE.md"
run_case 1 "post-merge sync contract" ".github/POST-MERGE-SYNC.md"
run_case 0 "mutable current router" ".ai/current.md"
run_case 0 "active task handoff" ".ai/tasks/active/example.md"
run_case 0 "ordinary task brief" ".ai/tasks/example.md"
run_case 0 "historical evidence" ".ai/evidence/2026/receipt.md"
run_case 0 "archived receipt" ".ai/archive/2026/receipt.md"
run_case 0 "agent policy backup lookalike" "docs/AGENTS.md.bak"
run_case 0 "agent policy prefix lookalike" "docs/OTHER_AGENTS.md"
run_case 0 "workflow lookalike" ".ai/core/workflow-example.md"
run_case 0 "task template backup" ".ai/tasks/TEMPLATE.md.bak"
run_case 0 "review guide backup" ".github/REVIEW_GUIDE.md.example"

# A rename still changes a protected path.
git -C "$repo" reset -q --hard "$base_sha"
git -C "$repo" clean -q -fd
git -C "$repo" mv scripts/attribution-guard/check_commit_attribution.sh scripts/old_checker.sh
git -C "$repo" commit -q -m 'test: rename checker'
head_sha="$(git -C "$repo" rev-parse HEAD)"
check_case 1 "rename protected checker" "$head_sha"
ATTRIBUTION_GUARD_CHANGE_APPROVED_PR_HEAD="42:$head_sha" \
  check_case 1 "the legacy approval cannot turn a guarded SHA green" "$head_sha"

# Check deletions, both sides of renames, and mode changes. Fixtures reset only
# the disposable repository created above, never the caller's worktree.
git -C "$repo" reset -q --hard "$base_sha"
git -C "$repo" clean -q -fd
git -C "$repo" rm -q -- src/features/AGENTS.md
git -C "$repo" commit -q -m 'test: delete scoped policy'
check_case 1 "delete scoped agent policy" "$(git -C "$repo" rev-parse HEAD)" 1

git -C "$repo" reset -q --hard "$base_sha"
git -C "$repo" clean -q -fd
git -C "$repo" rm -q -- .github/REVIEW_GUIDE.md
git -C "$repo" commit -q -m 'test: delete review guide'
check_case 1 "delete canonical review policy" "$(git -C "$repo" rev-parse HEAD)" 1

git -C "$repo" reset -q --hard "$base_sha"
git -C "$repo" clean -q -fd
git -C "$repo" mv src/features/AGENTS.md src/features/old-policy.md
git -C "$repo" commit -q -m 'test: move scoped policy away'
check_case 1 "rename scoped policy out of protection" "$(git -C "$repo" rev-parse HEAD)" 1

git -C "$repo" reset -q --hard "$base_sha"
git -C "$repo" clean -q -fd
mkdir -p "$repo/src/features/new"
git -C "$repo" mv README.md src/features/new/AGENTS.md
git -C "$repo" commit -q -m 'test: move ordinary file into scoped policy'
check_case 1 "rename ordinary file into protected policy" "$(git -C "$repo" rev-parse HEAD)" 1

git -C "$repo" reset -q --hard "$base_sha"
git -C "$repo" clean -q -fd
mkdir -p "$repo/src/features/deep"
git -C "$repo" mv src/features/AGENTS.md src/features/deep/AGENTS.md
git -C "$repo" commit -q -m 'test: relocate scoped policy'
check_case 1 "rename between two protected paths" "$(git -C "$repo" rev-parse HEAD)" 2

git -C "$repo" reset -q --hard "$base_sha"
git -C "$repo" clean -q -fd
git -C "$repo" update-index --chmod=+x src/features/AGENTS.md
git -C "$repo" commit -q -m 'test: scoped policy mode change'
check_case 1 "mode-only scoped policy change" "$(git -C "$repo" rev-parse HEAD)" 1

git -C "$repo" reset -q --hard "$base_sha"
git -C "$repo" clean -q -fd
printf 'changed\n' >> "$repo/src/features/AGENTS.md"
printf 'changed\n' >> "$repo/.github/REVIEW_GUIDE.md"
printf 'changed\n' >> "$repo/README.md"
git -C "$repo" add -- src/features/AGENTS.md .github/REVIEW_GUIDE.md README.md
git -C "$repo" commit -q -m 'test: mixed protected and ordinary edits'
head_sha="$(git -C "$repo" rev-parse HEAD)"
check_case 1 "mixed protected and ordinary changes" "$head_sha" 2
ATTRIBUTION_GUARD_CHANGE_APPROVED_PR_HEAD="42:$head_sha" \
  check_case 1 "legacy approval cannot clear new governance paths" "$head_sha" 2
check_case 2 "invalid SHA fails closed" not-a-sha

echo
echo "check_guard_integrity_test: $passed passed, $failed failed"
[ "$failed" -eq 0 ]
