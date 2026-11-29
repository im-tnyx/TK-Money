#!/usr/bin/env bash
# Fixture-based regression tests for check_commit_attribution.sh.
#
# Builds a disposable temporary Git repository, creates one commit per
# fixture on top of a shared base commit, and asserts the checker's exit
# fixture on top of a shared base commit and checks the expected exit code.
# Runs without network access, GitHub Actions or this repository's history.
#
# Usage: check_commit_attribution_test.sh

set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
checker="$script_dir/check_commit_attribution.sh"

if [ ! -f "$checker" ]; then
  echo "check_commit_attribution_test: error: checker script not found at ${checker}" >&2
  exit 2
fi

workdir="$(mktemp -d)"
cleanup() {
  rm -rf "$workdir"
}
trap cleanup EXIT

repo="$workdir/repo"
git init -q -b main "$repo"
(
  cd "$repo"
  git config user.name "Test Runner"
  git config user.email "test-runner@example.invalid"
  git config commit.gpgsign false
)

base_sha="$(cd "$repo" && git commit --allow-empty -q -m "chore: base commit" && git rev-parse HEAD)"

pass_count=0
fail_count=0

expected_rc_for() {
  case "$1" in
    pass) echo 0 ;;
    fail) echo 1 ;;
    error) echo 2 ;;
    *) echo "unknown expectation: $1" >&2; exit 2 ;;
  esac
}

report() {
  local expect="$1" expected_rc="$2" rc="$3" desc="$4" output="$5"
  if [ "$rc" -eq "$expected_rc" ]; then
    echo "PASS  [${expect}] ${desc}"
    pass_count=$((pass_count + 1))
  else
    echo "FAIL  [expected ${expect} -> rc=${expected_rc}, got rc=${rc}] ${desc}"
    echo "${output}" | sed 's/^/    /'
    fail_count=$((fail_count + 1))
  fi
}

# Check a single commit message.
run_case() {
  local expect="$1" desc="$2" message="$3"
  local expected_rc
  expected_rc="$(expected_rc_for "$expect")"

  (cd "$repo" && git reset -q --hard "$base_sha")
  (cd "$repo" && git commit --allow-empty -q -m "$message")
  local head_sha
  head_sha="$(cd "$repo" && git rev-parse HEAD)"

  local output rc=0
  output="$(cd "$repo" && bash "$checker" "$base_sha" "$head_sha" 2>&1)" || rc=$?

  report "$expect" "$expected_rc" "$rc" "$desc" "$output"
}

# Test Git metadata independently of the commit message. Never change the
# persistent test repository's configured human identity.
run_identity_case() {
  local expect="$1" desc="$2" message="$3"
  local author_name="$4" author_email="$5" committer_name="$6" committer_email="$7"
  local expected_rc
  expected_rc="$(expected_rc_for "$expect")"

  (cd "$repo" && git reset -q --hard "$base_sha")
  (cd "$repo" &&
    GIT_AUTHOR_NAME="$author_name" GIT_AUTHOR_EMAIL="$author_email" \
    GIT_COMMITTER_NAME="$committer_name" GIT_COMMITTER_EMAIL="$committer_email" \
    git commit --allow-empty -q -m "$message")

  local head_sha output rc=0
  head_sha="$(cd "$repo" && git rev-parse HEAD)"
  output="$(cd "$repo" && bash "$checker" "$base_sha" "$head_sha" 2>&1)" || rc=$?
  report "$expect" "$expected_rc" "$rc" "$desc" "$output"
}

# Scan all commits, not only the clean final HEAD.
run_multi_commit_case() {
  local expect="$1" desc="$2" first_message="$3" second_message="$4"
  local expected_rc
  expected_rc="$(expected_rc_for "$expect")"

  (cd "$repo" && git reset -q --hard "$base_sha")
  (cd "$repo" && git commit --allow-empty -q -m "$first_message")
  (cd "$repo" && git commit --allow-empty -q -m "$second_message")
  local head_sha output rc=0
  head_sha="$(cd "$repo" && git rev-parse HEAD)"
  output="$(cd "$repo" && bash "$checker" "$base_sha" "$head_sha" 2>&1)" || rc=$?

  report "$expect" "$expected_rc" "$rc" "$desc" "$output"
}

run_invalid_ref_case() {
  local desc="$1" base_arg="$2" head_arg="$3"
  local output rc=0
  output="$(cd "$repo" && bash "$checker" "$base_arg" "$head_arg" 2>&1)" || rc=$?
  report "error" 2 "$rc" "$desc" "$output"
}

# --- PASS: no trailer at all ---
run_case pass "no Co-Authored-By trailer" \
  "$(printf 'feat: add widget\n\nRegular commit body with no trailer at all.')"

# --- PASS: single ordinary human co-author ---
run_case pass "single human co-author" \
  "$(printf 'feat: add widget\n\nBody text.\n\nCo-Authored-By: Jane Developer <jane@example.com>')"

# --- PASS: multiple ordinary human co-authors ---
run_case pass "multiple human co-authors" \
  "$(printf 'feat: add widget\n\nBody text.\n\nCo-Authored-By: Jane Developer <jane@example.com>\nCo-Authored-By: John Smith <john@example.com>')"

# --- PASS: human whose first name happens to be "Claude" ---
run_case pass "human named Claude with a personal email" \
  "$(printf 'fix: correct off-by-one\n\nBody text.\n\nCo-Authored-By: Claude Dupont <claude.dupont@example.com>')"

# --- PASS: ordinary prose mentioning AI vendor names outside a trailer ---
run_case pass "prose mentions Claude/OpenAI outside any trailer" \
  "$(printf 'docs: mention Claude and OpenAI\n\nThis commit updates docs that mention Claude and OpenAI in prose, not as a trailer.')"

# --- FAIL: the actual PR #282 regression identity ---
run_case fail "Claude with anthropic.com email" \
  "$(printf 'feat: x\n\nBody.\n\nCo-Authored-By: Claude <noreply@anthropic.com>')"

# --- FAIL: lower-case trailer key + Claude Sonnet display name ---
run_case fail "case-variant trailer key with Claude Sonnet identity" \
  "$(printf 'feat: x\n\nBody.\n\nco-authored-by: Claude Sonnet <sonnet@anthropic.com>')"

# --- FAIL: Anthropic display name ---
run_case fail "Anthropic display identity" \
  "$(printf 'feat: x\n\nBody.\n\nCo-Authored-By: Anthropic <bot@anthropic.com>')"

# --- FAIL: Codex identity ---
run_case fail "Codex identity" \
  "$(printf 'feat: x\n\nBody.\n\nCo-Authored-By: Codex <codex@openai.com>')"

# --- FAIL: OpenAI identity ---
run_case fail "OpenAI identity" \
  "$(printf 'feat: x\n\nBody.\n\nCo-Authored-By: OpenAI <bot@openai.com>')"

# --- FAIL: OpenAI Codex identity ---
run_case fail "OpenAI Codex identity" \
  "$(printf 'feat: x\n\nBody.\n\nCo-Authored-By: OpenAI Codex <codex@openai.com>')"

# --- FAIL: AI trailer mixed among otherwise-normal human co-authors ---
run_case fail "AI trailer mixed among human co-authors" \
  "$(printf 'feat: x\n\nBody.\n\nCo-Authored-By: Jane Developer <jane@example.com>\nCo-Authored-By: Claude <noreply@anthropic.com>')"

run_invalid_ref_case "invalid base ref fails closed" "not-a-real-ref" "$base_sha"
run_invalid_ref_case "invalid head ref fails closed" "$base_sha" "0000000000000000000000000000000000dead"

# Expanded provider and equivalent self-credit regression fixtures.
run_case fail "Claude Opus version with a personal-domain email" \
  "$(printf 'feat: x\n\nCo-Authored-By: Claude Opus 5.5 <bot@example.com>')"

run_case fail "Claude model version with a supported qualifier" \
  "$(printf 'feat: x\n\nGenerated with Claude 3.7 Sonnet extended thinking')"

run_case fail "Claude Code with a numeric tool version" \
  "$(printf 'feat: x\n\nGenerated with Claude Code v2.1.0')"

run_case pass "prose about a removed Claude Code footer" \
  "$(printf 'docs: x\n\nGenerated with Claude Code is the footer we removed.')"

run_case pass "prose about a removed Cursor Agent footer" \
  "$(printf 'docs: x\n\nGenerated with Cursor Agent is the footer we removed.')"

run_case pass "prose about a removed versioned Claude footer" \
  "$(printf 'docs: x\n\nGenerated with Claude 3.7 Sonnet was an old footer.')"

run_case fail "Copilot SWE agent noreply identity" \
  "$(printf 'feat: x\n\nCo-Authored-By: copilot-swe-agent <123+copilot-swe-agent@users.noreply.github.com>')"

run_case fail "Copilot App bot alias and GitHub noreply address" \
  "$(printf 'feat: x\n\nCo-Authored-By: copilot-swe-agent[bot] <198982749+Copilot@users.noreply.github.com>')"

run_identity_case fail "Copilot App bot alias with a generic Git author email" \
  "feat: clean" "copilot-swe-agent[bot]" "contributor@example.com" "Jane Developer" "jane@example.com"

run_identity_case fail "Copilot App GitHub noreply address with a neutral Git author name" \
  "feat: clean" "Sample Contributor" "198982749+Copilot@users.noreply.github.com" "Jane Developer" "jane@example.com"

run_case pass "unrelated GitHub noreply address remains allowed" \
  "$(printf 'feat: x\n\nCo-Authored-By: Sample Contributor <123+sample-contributor@users.noreply.github.com>')"

run_case fail "Google Gemini identity" \
  "$(printf 'feat: x\n\nCo-Authored-By: Google Gemini <bot@example.com>')"

run_case fail "AI signed-off-by trailer" \
  "$(printf 'feat: x\n\nSigned-off-by: Claude Code <noreply@anthropic.com>')"

run_case fail "AI-assisted trailer" \
  "$(printf 'feat: x\n\nAI-assisted: true')"

run_case fail "Assisted-by trailer" \
  "$(printf 'feat: x\n\nAssisted-by: GPT-6')"

run_case fail "free-form generated with footer" \
  "$(printf 'feat: x\n\nGenerated with Claude Code')"

run_case pass "legitimate human signed-off-by" \
  "$(printf 'feat: x\n\nSigned-off-by: Jane Developer <jane@example.com>')"

run_case pass "non-AI generator footer" \
  "$(printf 'chore: x\n\nGenerated-with: Kotlin compiler')"

# Review regression cases: bot banners, non-trailer AI-assisted text, humans.
run_case fail "emoji and markdown-linked generated-with AI footer" \
  "$(printf 'docs: x\n\n🤖 Generated with [Claude Code](https://claude.ai/code)')"

run_case fail "free-form AI-assisted with Claude Code" \
  "$(printf 'feat: x\n\nAI-assisted with Claude Code')"

run_case pass "human Assisted-by with Claude first name" \
  "$(printf 'fix: x\n\nAssisted-by: Claude Dupont <claude.dupont@example.com>')"



# Review follow-up: exact known AI identity and human false positives.
run_case fail "Cursor co-author with known provider domain" \
  "$(printf 'feat: x\n\nCo-Authored-By: Cursor <cursoragent@cursor.com>')"

run_case fail "exact Cursor mailbox with a neutral co-author name" \
  "$(printf 'feat: x\n\nCo-Authored-By: Sample Contributor <cursoragent@cursor.com>')"

run_identity_case fail "exact Cursor mailbox is case-insensitive in Git metadata" \
  "feat: clean" "Sample Contributor" "CursorAgent@Cursor.com" "Jane Developer" "jane@example.com"

run_case pass "unrelated mailbox with the same local part" \
  "$(printf 'feat: x\n\nCo-Authored-By: Sample Contributor <cursoragent@example.com>')"

run_case pass "unrelated Cursor mailbox with a longer local part" \
  "$(printf 'feat: x\n\nCo-Authored-By: Sample Contributor <cursoragentx@cursor.com>')"

run_case fail "Cursor co-author alias on GitHub noreply" \
  "$(printf 'feat: x\n\nCo-Authored-By: Cursor <cursor-agent@users.noreply.github.com>')"

run_case fail "Cursor agent identity with personal-domain email" \
  "$(printf 'feat: x\n\nCo-Authored-By: Cursor Agent <agent@example.com>')"

run_case fail "generated with Cursor" \
  "$(printf 'feat: x\n\nGenerated with Cursor')"

run_case fail "generated by standalone AI" \
  "$(printf 'feat: x\n\nGenerated by AI')"

run_case fail "AI-assisted development footer" \
  "$(printf 'feat: x\n\nAI-assisted development')"

run_case pass "human co-author named Cursorish" \
  "$(printf 'feat: x\n\nCo-Authored-By: Cursorish Developer <human@example.com>')"

run_case pass "non-attribution prose with Cursor and AI" \
  "$(printf 'docs: explain Cursor\n\nDocument Cursor and AI architecture without attributing authorship.')"

run_case pass "generated with non-AI tool" \
  "$(printf 'feat: x\n\nGenerated with Kotlin compiler')"

# Multi-commit ranges must reject a bad first commit even if HEAD is clean.
run_multi_commit_case fail "AI trailer in earlier commit and clean final HEAD" \
  "$(printf 'feat: first\n\nCo-Authored-By: Cursor <cursoragent@cursor.com>')" \
  "$(printf 'fix: clean final commit\n\nNo attribution here.')"

run_multi_commit_case pass "human trailer in earlier commit and clean final HEAD" \
  "$(printf 'feat: first\n\nCo-Authored-By: Claude Dupont <claude.dupont@example.com>')" \
  "$(printf 'fix: clean final commit\n\nNo attribution here.')"


# New Copilot review (2026-10-22): structured GPT model identities.
run_case fail "GPT-4o co-author with a generic email domain" \
  "$(printf 'feat: x\n\nCo-Authored-By: GPT-4o <bot@example.com>')"

run_case fail "GPT-6 signed-off-by on GitHub noreply" \
  "$(printf 'feat: x\n\nSigned-off-by: GPT-6 <model@users.noreply.github.com>')"

run_case fail "GPT-5.6 decimal model name with personal-domain email" \
  "$(printf 'feat: x\n\nCo-Authored-By: GPT-5.6 <assistant@example.com>')"

run_case pass "human GPT Johnson is not a GPT model identity" \
  "$(printf 'feat: x\n\nCo-Authored-By: GPT Johnson <gpt.johnson@example.com>')"

# Preserve legitimate human attribution at an AI provider's employer domain.
run_case pass "human OpenAI employee signed-off-by" \
  "$(printf 'feat: x\n\nSigned-off-by: Jane Developer <jane@openai.com>')"

run_case pass "human OpenAI employee co-authored-by" \
  "$(printf 'feat: x\n\nCo-Authored-By: Jane Developer <jane@openai.com>')"

run_case pass "human Anthropic employee with Claude first name" \
  "$(printf 'feat: x\n\nCo-Authored-By: Claude Dupont <claude.dupont@anthropic.com>')"

run_case fail "provider-domain noreply bot remains prohibited" \
  "$(printf 'feat: x\n\nCo-Authored-By: Claude <noreply@anthropic.com>')"

run_case fail "provider-domain explicit automation mailbox remains prohibited" \
  "$(printf 'feat: x\n\nSigned-off-by: Automation <ci-bot@openai.com>')"

# Standalone footers do not need a trailing delimiter or provider name.
run_case fail "standalone AI-assisted footer" \
  "$(printf 'feat: x\n\nAI-assisted')"

run_case fail "emoji-prefixed standalone AI-assisted footer" \
  "$(printf 'feat: x\n\n🤖 AI-assisted')"



# Copilot fourth review: versioned Gemini, free-form humans, and prose safety.
run_case fail "Gemini 2.5 Pro structured AI co-author" \
  "$(printf 'feat: x\n\nCo-Authored-By: Gemini 2.5 Pro <bot@example.com>')"

run_case fail "Google Gemini 2.5 Flash structured AI co-author" \
  "$(printf 'feat: x\n\nCo-Authored-By: Google Gemini 2.5 Flash <model@users.noreply.github.com>')"

run_case pass "human Gemini Johnson is not Gemini model" \
  "$(printf 'feat: x\n\nCo-Authored-By: Gemini Johnson <human@example.com>')"

run_case pass "human Gemini Patel does not match versioned model" \
  "$(printf 'feat: x\n\nSigned-off-by: Gemini Patel <gemini.patel@example.com>')"

run_case pass "free-form human Claude first name with email" \
  "$(printf 'fix: x\n\nAssisted by: Claude Dupont <claude.dupont@example.com>')"

run_case pass "free-form human generated by on provider domain" \
  "$(printf 'docs: x\n\nGenerated by: Jane Developer <jane@openai.com>')"

run_case pass "emoji free-form human assisted by" \
  "$(printf 'fix: x\n\n🤖 Assisted by: Claude Dupont <claude.dupont@example.com>')"

run_case fail "free-form structured AI assistant identity" \
  "$(printf 'feat: x\n\nAssisted by: Claude Code <assistant@example.com>')"

run_case fail "free-form structured GPT model identity" \
  "$(printf 'feat: x\n\nGenerated by: GPT-6 <model@users.noreply.github.com>')"

run_case fail "structured AI credit ends with a period after the email" \
  "$(printf 'feat: x\n\nGenerated with GPT-5.6 <assistant@example.com>.')"
run_case fail "structured AI credit ends with sentence punctuation in the message body" \
  "$(printf 'feat: x\n\nAssisted by Cursor Agent <assistant@example.com>!\n\nMore details.')"
run_case pass "structured human credit ends with a period after the email" \
  "$(printf 'feat: x\n\nGenerated with Claude Dupont <claude.dupont@example.com>.')"
run_case pass "a sentence about an AI identity is ordinary prose" \
  "$(printf 'docs: x\n\nGenerated with Cursor Agent <assistant@example.com> is an example of a prohibited footer.')"


run_case fail "free-form known bot mailbox on provider domain" \
  "$(printf 'feat: x\n\nGenerated by: Claude <noreply@anthropic.com>')"

run_case pass "ordinary AI-assisted transaction prose" \
  "$(printf 'docs: x\n\nAI-assisted transaction import still requires explicit user confirmation.')"

run_case pass "bullet ordinary AI-assisted transaction prose" \
  "$(printf 'docs: x\n\n- AI-assisted transaction import still requires explicit user confirmation.')"

run_case pass "ordinary AI-assisted feature description" \
  "$(printf 'docs: x\n\nAI-assisted development requires consent and audit logging.')"

run_case fail "standalone AI-assisted development remains prohibited" \
  "$(printf 'feat: x\n\nAI-assisted development')"

run_case fail "markdown linked generated with Claude Code still prohibited" \
  "$(printf 'feat: x\n\n🤖 Generated with [Claude Code](https://claude.ai/code)')"



# Codex review #5911817400: version-before-family model names must be AI.
run_case fail "Claude 3.7 Sonnet co-author generic email" \
  "$(printf 'feat: x\n\nCo-Authored-By: Claude 3.7 Sonnet <assistant@example.com>')"
run_case fail "Claude 4 Opus signed-off-by generic email" \
  "$(printf 'feat: x\n\nSigned-off-by: Claude 4 Opus <assistant@example.com>')"
run_case fail "Claude 3.5 Haiku co-author plain name" \
  "$(printf 'feat: x\n\nCo-Authored-By: Claude 3.5 Haiku')"
run_case pass "human Claude 3.7 Johnson not a model family" \
  "$(printf 'feat: x\n\nCo-Authored-By: Claude 3.7 Johnson <human@example.com>')"

# Credits outside the final trailer block must be inspected too.
run_case fail "AI co-author followed by ordinary explanatory paragraph" \
  "$(printf 'feat: x\n\nCo-Authored-By: Claude Code <assistant@example.com>\n\nThis subsequent paragraph explains the change.')"
run_case fail "AI co-author followed by same-paragraph prose" \
  "$(printf 'feat: x\n\nCo-Authored-By: GPT-6 <assistant@example.com>\nThe change is reviewed.')"
run_case fail "AI signed-off-by in message middle" \
  "$(printf 'feat: x\n\nSigned-off-by: Claude 3.7 Sonnet <assistant@example.com>\n\nFurther explanation.')"
run_case fail "AI-assisted structured line in message middle" \
  "$(printf 'feat: x\n\nAI-assisted: true\n\nAdditional context.')"
run_case pass "human co-author in message middle" \
  "$(printf 'feat: x\n\nCo-Authored-By: Claude Dupont <claude.dupont@example.com>\n\nFurther explanation.')"
run_case pass "provider-employed human co-author in message middle" \
  "$(printf 'feat: x\n\nCo-Authored-By: Jane Developer <jane@openai.com>\n\nFurther explanation.')"

# Git commit author and committer must not be misrepresented as AI systems.
run_identity_case fail "AI author on ordinary human commit body" \
  "feat: clean message" "Claude Code" "assistant@example.com" "Jane Developer" "jane@example.com"
run_identity_case fail "AI committer on ordinary human commit body" \
  "feat: clean message" "Jane Developer" "jane@example.com" "Claude 3.7 Sonnet" "assistant@example.com"
run_identity_case fail "AI bot-mailbox author on provider domain" \
  "feat: clean message" "Human-Sounding Name" "assistant@anthropic.com" "Jane Developer" "jane@example.com"
run_identity_case fail "model-name author with generic mail" \
  "feat: clean message" "GPT-6" "person@example.com" "Jane Developer" "jane@example.com"
run_identity_case pass "human author employed by provider" \
  "feat: clean message" "Jane Developer" "jane@openai.com" "John Smith" "john@example.com"
run_identity_case pass "human committer with Claude first name" \
  "feat: clean message" "Jane Developer" "jane@example.com" "Claude Dupont" "claude.dupont@anthropic.com"


# Codex 5911887685: qualified AI bot identities and human-name false positives.
run_case fail "GitHub Copilot Bot generic co-author email" \
  "$(printf 'feat: x\n\nCo-Authored-By: GitHub Copilot Bot <copilot@example.com>')"
run_case fail "ChatGPT Assistant generic co-author email" \
  "$(printf 'feat: x\n\nCo-Authored-By: ChatGPT Assistant <assistant@example.com>')"
run_case fail "Codex Agent generic signed-off-by" \
  "$(printf 'feat: x\n\nSigned-off-by: Codex Agent <someone@example.com>')"
run_case fail "Google Gemini Bot generic co-author" \
  "$(printf 'feat: x\n\nCo-Authored-By: Google Gemini Bot <gemini@example.com>')"
run_case pass "email-free human Claude Dupont Assisted-by" \
  "$(printf 'feat: x\n\nAssisted-by: Claude Dupont')"
run_case pass "email-free human Gemini Patel Generated-by" \
  "$(printf 'feat: x\n\nGenerated-by: Gemini Patel')"
run_case pass "email-free human Claude Dupont freeform" \
  "$(printf 'feat: x\n\nAssisted by: Claude Dupont')"
run_case pass "email-free human Gemini Patel freeform" \
  "$(printf 'feat: x\n\nGenerated by: Gemini Patel')"
run_case pass "email-free human Claude Dupont middle credit" \
  "$(printf 'feat: x\n\nAssisted-by: Claude Dupont\n\nAdditional prose.')"
run_case fail "explicit AI without email Generated-by" \
  "$(printf 'feat: x\n\nGenerated-by: AI')"
run_case fail "Markdown linked Claude Code without email" \
  "$(printf 'feat: x\n\nGenerated-with: [Claude Code](https://claude.ai/code)')"
run_case fail "AI credit without email freeform" \
  "$(printf 'feat: x\n\nGenerated by AI')"


# Codex review #5911970399 — provider+role residuals and terminal punctuation.
run_case fail "OpenAI Assistant co-author generic email" \
  "$(printf 'feat: x\n\nCo-Authored-By: OpenAI Assistant <ai@example.test>')"

run_case fail "email-free AI Assistant in a terminal co-author trailer" \
  "$(printf 'feat: x\n\nCo-Authored-By: AI Assistant')"

run_case fail "email-free AI Assistant in a co-author line inside the message body" \
  "$(printf 'feat: x\n\nCo-Authored-By: AI Assistant\n\nAdditional context.')"

run_case fail "email-free AI role in a folded co-author trailer" \
  "$(printf 'feat: x\n\nCo-Authored-By: Artificial\n Intelligence Assistant')"

run_case pass "email-free human name ending in Assistant in a co-author trailer" \
  "$(printf 'feat: x\n\nCo-Authored-By: Alice Assistant')"

run_case fail "AI Assistant with email in a terminal co-author trailer" \
  "$(printf 'feat: x\n\nCo-Authored-By: AI Assistant <contributor@example.com>')"

run_case fail "AI Assistant with email in a co-author line inside the message body" \
  "$(printf 'feat: x\n\nCo-Authored-By: AI Assistant <contributor@example.com>\n\nAdditional context.')"

run_case fail "explicit AI role split across a folded co-author line in the message body" \
  "$(printf 'feat: x\n\nCo-Authored-By: Artificial\n Intelligence Assistant <contributor@example.com>\n\nAdditional context.')"

run_case pass "human name split across a folded co-author line in the message body" \
  "$(printf 'feat: x\n\nCo-Authored-By: Alice\n Assistant <alice@example.com>\n\nAdditional context.')"

run_case pass "human Gemini Patel co-author on one line in the message body" \
  "$(printf 'feat: x\n\nCo-Authored-By: Gemini Patel <gemini.patel@example.com>\n\nAdditional context.')"

run_case pass "folded human Gemini Patel co-author in the message body" \
  "$(printf 'feat: x\n\nCo-Authored-By: Gemini\n Patel <gemini.patel@example.com>\n\nAdditional context.')"

run_case pass "folded human Gemini Patel co-author in the terminal trailer block" \
  "$(printf 'feat: x\n\nCo-Authored-By: Gemini\n Patel <gemini.patel@example.com>')"

run_case pass "human Gemini Patel co-author without email on one line in the message body" \
  "$(printf 'feat: x\n\nCo-Authored-By: Gemini Patel\n\nAdditional context.')"

run_case pass "folded human Gemini Patel co-author without email in the message body" \
  "$(printf 'feat: x\n\nCo-Authored-By: Gemini\n Patel\n\nAdditional context.')"

run_case pass "folded human surname with punctuation and no email in a terminal trailer" \
  "$(printf 'feat: x\n\nCo-Authored-By: Gemini\n Patel.')"

run_case pass "folded human co-author without email followed by an indented note" \
  "$(printf 'feat: x\n\nCo-Authored-By: Gemini\n Patel\n Note: review evidence is available\n\nAdditional context.')"

run_case fail "folded email-free AI role followed by an indented explanatory sentence" \
  "$(printf 'feat: x\n\nCo-Authored-By: Artificial\n Intelligence Assistant\n Details are recorded in the review.\n\nAdditional context.')"

run_case fail "folded email-free AI role followed by an indented labeled note" \
  "$(printf 'feat: x\n\nCo-Authored-By: Artificial\n Intelligence Assistant\n Note: review evidence is available\n\nAdditional context.')"

run_case fail "folded email-free AI role followed by indented additional details" \
  "$(printf 'feat: x\n\nCo-Authored-By: Artificial\n Intelligence Assistant\n Additional details about the review.\n\nFurther explanation.')"

run_case fail "folded email-free AI role followed by an ordinary indented review reference" \
  "$(printf 'feat: x\n\nCo-Authored-By: Artificial\n Intelligence Assistant\n See the review for details.\n\nAdditional context.')"

run_case fail "folded provider role followed by an indented explanation without punctuation" \
  "$(printf 'feat: x\n\nCo-Authored-By: OpenAI\n Agent\n Please refer to the review\n\nAdditional context.')"

run_case pass "human terminal co-author uses its own mailbox when the note mentions a bot mailbox" \
  "$(printf 'feat: x\n\nCo-Authored-By: Gemini Patel <gemini.patel@example.com>\n Quoted automation mailbox: <cursoragent@cursor.com>')"

run_case pass "email-free terminal human co-author does not inherit the note mailbox" \
  "$(printf 'feat: x\n\nCo-Authored-By: Gemini Patel\n Quoted automation mailbox: <cursoragent@cursor.com>')"

run_case pass "folded email-free terminal human name keeps a later note separate" \
  "$(printf 'feat: x\n\nCo-Authored-By: Gemini\n Patel\n See the review for the quoted address <cursoragent@cursor.com>.')"

run_case pass "email-free terminal human name does not inherit an unlabeled contact address" \
  "$(printf 'feat: x\n\nCo-Authored-By: Gemini Patel\n For build questions, contact <cursoragent@cursor.com>')"

run_case pass "indented contact sentence after an email-free human credit in the message body" \
  "$(printf 'feat: x\n\nCo-Authored-By: Gemini Patel\n Please contact <cursoragent@cursor.com> for build help.\n\nAdditional context.')"

run_case pass "parenthetical contact note has no mailbox to assign to an email-free human credit" \
  "$(printf 'feat: x\n\nCo-Authored-By: Gemini Patel (for build help, contact <cursoragent@cursor.com>)')"

run_case pass "parenthetical contact note preceding the actual human mailbox in a body credit" \
  "$(printf 'feat: x\n\nCo-Authored-By: Gemini Patel (for help, contact <cursoragent@cursor.com>) <gemini.patel@example.com>\n\nAdditional context.')"

run_case fail "parenthetical contact note leaves the credited automation mailbox intact" \
  "$(printf 'feat: x\n\nCo-Authored-By: Sample Contributor <cursoragent@cursor.com> (for help, contact <alice@example.com>)')"

run_case fail "email-free AI role in a free-form credit before a parenthetical contact note" \
  "$(printf 'feat: x\n\nGenerated with AI Assistant (for help, contact <alice@example.com>)')"

run_case fail "a mailbox on its own continuation remains part of the credited identity" \
  "$(printf 'feat: x\n\nCo-Authored-By: Sample Contributor\n <cursoragent@cursor.com>')"

run_case fail "bot terminal co-author retains its own mailbox when the note mentions a human mailbox" \
  "$(printf 'feat: x\n\nCo-Authored-By: Sample Contributor <cursoragent@cursor.com>\n Contact for questions: <alice@example.com>')"

run_case pass "indented explanation after the completed folded human name and mailbox" \
  "$(printf 'feat: x\n\nCo-Authored-By: Gemini\n Patel <gemini.patel@example.com>\n Details are recorded in the review.\n\nAdditional context.')"

run_case fail "folded Gemini model co-author with an email in the message body" \
  "$(printf 'feat: x\n\nCo-Authored-By: Gemini\n 2.5 Pro <contributor@example.com>\n\nAdditional context.')"

run_case fail "indented standalone credit following a human co-author line" \
  "$(printf 'feat: x\n\nCo-Authored-By: Alice <alice@example.com>\n Generated with Codex\n\nAdditional context.')"

run_case fail "free-form generated credit with an explicit AI role and email" \
  "$(printf 'feat: x\n\nGenerated with AI Assistant <contributor@example.com>')"

run_case fail "free-form AI identity remains prohibited before a parenthetical note" \
  "$(printf 'feat: x\n\nGenerated with AI Assistant <assistant@example.invalid> (reviewed)')"

run_case fail "free-form automation mailbox remains prohibited before parenthetical notes" \
  "$(printf 'feat: x\n\nAssisted by Sample Contributor <cursoragent@cursor.com> (reviewed) (verified).')"

run_case fail "folded free-form credit retains a mailbox followed by a parenthetical note" \
  "$(printf 'feat: x\n\nGenerated with Sample Contributor\n <cursoragent@cursor.com> (reviewed)')"

run_case pass "free-form human credit allows a trailing parenthetical note" \
  "$(printf 'feat: x\n\nGenerated with Claude Dupont <claude.dupont@example.invalid> (reviewed)')"

run_case pass "free-form human credit does not inherit a bot mailbox from a note" \
  "$(printf 'feat: x\n\nGenerated with Claude Dupont <claude.dupont@example.invalid> (reviewed with <cursoragent@cursor.com>)')"

run_case pass "free-form prose can describe a removed credit with a parenthetical note" \
  "$(printf 'docs: x\n\nGenerated with AI Assistant <assistant@example.invalid> (reviewed) was the footer we removed.')"

run_case fail "free-form assisted credit with an explicit AI role and email" \
  "$(printf 'feat: x\n\nAssisted by LLM Tool <contributor@example.com>.')"

run_case fail "wrapped Generated with model credit" \
  "$(printf 'feat: x\n\nGenerated with Claude\n Code')"

run_case fail "Generated by prefix on its own line before a wrapped model credit" \
  "$(printf 'feat: x\n\nGenerated by\n Claude\n Code')"

run_case fail "wrapped Assisted by model credit with an email" \
  "$(printf 'feat: x\n\nAssisted by Claude\n Code <contributor@example.com>')"

run_case pass "wrapped free-form human name without email" \
  "$(printf 'feat: x\n\nGenerated with Gemini\n Patel')"

run_case pass "wrapped free-form human name with email" \
  "$(printf 'feat: x\n\nAssisted by Claude\n Dupont <claude.dupont@example.com>')"

run_case fail "wrapped free-form model credit stops at the next Markdown item" \
  "$(printf 'feat: x\n\n  - Generated with Claude\n    Code\n  - Record the verification output\n\nAdditional context.')"

run_case pass "wrapped prose about a removed free-form model footer" \
  "$(printf 'docs: x\n\nGenerated with Claude\n Code is the footer we removed.')"

run_case fail "free-form credit retains a folded automation mailbox" \
  "$(printf 'feat: x\n\nGenerated with Sample Contributor\n <cursoragent@cursor.com>')"

run_case fail "complete body credit followed by an indented explanation" \
  "$(printf 'feat: x\n\nCo-Authored-By: GPT-5.6\n Details are recorded in the review.\n\nAdditional context.')"

run_case fail "complete versioned model followed by different indented prose" \
  "$(printf 'feat: x\n\nCo-Authored-By: GPT-5.6\n Source material for the release\n\nAdditional context.')"

run_case fail "folded versioned Gemini model followed by an indented remark" \
  "$(printf 'feat: x\n\nCo-Authored-By: Gemini\n 2.5 Pro\n Additional review record below\n\nAdditional context.')"

run_case fail "explicit AI role with email in an authorship trailer" \
  "$(printf 'feat: x\n\nAuthored-by: AI Assistant <contributor@example.com>')"

run_case fail "explicit AI role in an authorship line inside the message body" \
  "$(printf 'feat: x\n\nAuthored-by: AI Assistant\n\nAdditional context.')"

run_case fail "explicit AI role in a contribution trailer" \
  "$(printf 'feat: x\n\nContributed-by: Artificial Intelligence Assistant')"

run_case fail "explicit AI role with email in a contribution line inside the message body" \
  "$(printf 'feat: x\n\nContributed-by: AI Assistant <contributor@example.com>\n\nAdditional context.')"

run_case fail "explicit AI role with email in a sign-off trailer" \
  "$(printf 'feat: x\n\nSigned-off-by: AI Assistant <contributor@example.com>')"

run_case fail "structured AI credit in a Markdown hyphen list" \
  "$(printf 'feat: x\n\n- Co-Authored-By: Claude Code <contributor@example.com>\n\nAdditional context.')"

run_case fail "structured AI credit in a Markdown plus list" \
  "$(printf 'feat: x\n\n+ Assisted-by: AI Assistant <contributor@example.com>')"

run_case fail "structured AI credit in a Markdown asterisk list" \
  "$(printf 'feat: x\n\n* Generated-by: GPT-6 <contributor@example.com>')"

run_case fail "structured AI credit in a Markdown numbered list" \
  "$(printf 'feat: x\n\n12. Authored-by: Gemini 2.5 Pro\n\nAdditional context.')"

run_case fail "structured AI credit in an indented Markdown parenthesized-number list" \
  "$(printf 'feat: x\n\n  2) Signed-off-by: AI Assistant <contributor@example.com>\n\nAdditional context.')"

run_case pass "a human structured credit in a Markdown list remains allowed" \
  "$(printf 'feat: x\n\n- Co-Authored-By: Claude Dupont <claude.dupont@example.com>')"

run_case fail "equal-indent unordered list item does not obscure a preceding AI credit" \
  "$(printf 'feat: x\n\n  - Co-Authored-By: Cursor\n  - Record the verification output\n\nAdditional context.')"

run_case fail "equal-indent ordered list item does not obscure a preceding AI credit" \
  "$(printf 'feat: x\n\n  1) Authored-by: Grok\n  2) Record the verification output\n\nAdditional context.')"

run_case pass "wrapped human name within a list item remains one credit before a sibling item" \
  "$(printf 'feat: x\n\n  - Co-Authored-By: Gemini\n    Patel\n  - Record the verification output\n\nAdditional context.')"

run_identity_case pass "human commit with an empty committer email" \
  "feat: clean" "Jane Developer" "jane@example.com" "Alice Maintainer" ""

run_identity_case fail "explicit AI role in Git author metadata with an ordinary email" \
  "feat: clean" "AI Assistant" "contributor@example.com" "Alice Maintainer" "alice@example.com"

run_identity_case fail "explicit AI role in Git committer metadata with an ordinary email" \
  "feat: clean" "Jane Developer" "jane@example.com" "AI Assistant" "contributor@example.com"

run_identity_case fail "versioned GPT model with an assistant role in Git author metadata" \
  "feat: clean" "GPT-6 Assistant" "contributor@example.com" "Alice Maintainer" "alice@example.com"

run_identity_case fail "versioned GPT model with extra spaces before its assistant role" \
  "feat: clean" "GPT-6   Assistant" "contributor@example.com" "Alice Maintainer" "alice@example.com"

run_identity_case fail "versioned GPT model with mixed whitespace before its committer role" \
  "feat: clean" "Jane Developer" "jane@example.com" $'GPT-6\t \tAssistant' "contributor@example.com"

run_case fail "literal provider alias with extra spaces before its agent role" \
  "$(printf 'feat: x\n\nAuthored-by: OpenAI   Agent <contributor@example.com>')"

run_case fail "versioned Claude model with an agent role in a credit trailer" \
  "$(printf 'feat: x\n\nAuthored-by: Claude Opus 4.5 Agent <contributor@example.com>')"

run_identity_case pass "human name with a GPT-like first name and an assistant role" \
  "feat: clean" "GPT Johnson Assistant" "contributor@example.com" "Alice Maintainer" "alice@example.com"

run_identity_case fail "known provider with a system role in author metadata" \
  "feat: clean" "OpenAI System" "contributor@example.com" "Alice Maintainer" "alice@example.com"

run_identity_case fail "versioned model with a tool role in committer metadata" \
  "feat: clean" "Jane Developer" "jane@example.com" "GPT-6 Tool" "contributor@example.com"

run_case fail "known provider with a tooling role in a message credit" \
  "$(printf 'feat: x\n\nAssisted-by: Claude Code Tooling <contributor@example.com>\n\nAdditional context.')"

run_case fail "generic AI label with an automation role in a message credit" \
  "$(printf 'feat: x\n\nCo-Authored-By: AI Automation')"

run_case pass "explicit negative AI-assisted terminal declaration" \
  "$(printf 'feat: x\n\nAI-assisted: false')"

run_case pass "explicit negative AI-generated declaration in the message body" \
  "$(printf 'feat: x\n\nAI-generated: NO\n\nAdditional context.')"

run_case pass "explicit negative model-assisted declaration" \
  "$(printf 'feat: x\n\nModel-assisted: 0')"

run_case pass "explicit negative declaration on a folded line" \
  "$(printf 'feat: x\n\nAI-assisted:\n false')"

run_case pass "completed negative declaration followed by an unlabeled indented note" \
  "$(printf 'feat: x\n\nAI-assisted: false\n Review notes follow\n\nAdditional context.')"

run_case pass "folded negative declaration followed by a terminal note" \
  "$(printf 'feat: x\n\nAI-generated:\n no\n Evidence in the audit log')"

run_case fail "indented prohibited credit after a completed negative declaration remains independent" \
  "$(printf 'feat: x\n\nModel-assisted: 0\n Co-Authored-By: AI Assistant')"

run_case fail "positive AI-generated declaration still fails" \
  "$(printf 'feat: x\n\nAI-generated: true')"

run_case fail "AI-generated declaration with an unknown value still fails" \
  "$(printf 'feat: x\n\nAI-generated: maybe')"

run_case fail "negative AI-assisted declaration cannot exempt a separate positive credit" \
  "$(printf 'feat: x\n\nAI-assisted: false\nCo-Authored-By: AI Assistant')"

run_identity_case pass "Git metadata permits human names resembling model names and roles" \
  "feat: clean" "Gemini Patel" "gemini.patel@example.com" "Alice Assistant" "alice@example.com"
run_case fail "Anthropic Bot co-author generic email" \
  "$(printf 'feat: x\n\nCo-Authored-By: Anthropic Bot <bot@example.test>')"
run_case fail "OpenAI Agent signed-off-by generic email" \
  "$(printf 'feat: x\n\nSigned-off-by: OpenAI Agent <test@example.com>')"
run_case fail "Anthropic Assistant middle-message credit" \
  "$(printf 'feat: x\n\nCo-Authored-By: Anthropic Assistant <assistant@example.com>\n\nFurther explanation.')"
run_case fail "provider plus role with punctuation in co-author name" \
  "$(printf 'feat: x\n\nCo-Authored-By: OpenAI Assistant. <assistant@example.com>')"
run_case fail "Generated with Claude Code full stop" \
  "$(printf 'feat: x\n\nGenerated with Claude Code.')"
run_case fail "Generated by GPT-6 exclamation" \
  "$(printf 'feat: x\n\nGenerated by GPT-6!')"
run_case fail "email-free Assisted-by Claude Code period" \
  "$(printf 'feat: x\n\nAssisted-by: Claude Code.')"
run_case fail "generated-with markdown link with terminal period" \
  "$(printf 'feat: x\n\nGenerated-with: [Claude Code](https://claude.ai/code).')"
run_case fail "AI model co-author trailing full stop before email" \
  "$(printf 'feat: x\n\nCo-Authored-By: Claude Code. <assistant@example.com>')"
run_case pass "human Claude Dupont period in email-free trailer" \
  "$(printf 'feat: x\n\nAssisted-by: Claude Dupont.')"
run_case pass "human Gemini Patel period in email-free freeform" \
  "$(printf 'feat: x\n\nGenerated by Gemini Patel.')"
run_case pass "human OpenAI Johnson is not an AI role" \
  "$(printf 'feat: x\n\nCo-Authored-By: OpenAI Johnson <human@example.com>')"
run_case pass "human Anthropic Lee is not an AI bot role" \
  "$(printf 'feat: x\n\nSigned-off-by: Anthropic Lee <human@example.com>')"
run_identity_case fail "Git author Anthropic Bot generic email" \
  "feat: clean message" "Anthropic Bot" "bot@example.test" "Jane Developer" "jane@example.com"
run_identity_case pass "Git author Claude Dupont punctuation human" \
  "feat: clean message" "Claude Dupont." "human@example.test" "Jane Developer" "jane@example.com"

# P2 review on HEAD 5f3671b: Markdown emphasis around exact AI identities
# must not bypass full-message or trailer scanning. Keep human-name precision.
run_case fail "Generated with bold Claude Code" \
  "$(printf 'feat: x\n\nGenerated with **Claude Code**')"
run_case fail "Co-Authored-By bold Claude Code generic email" \
  "$(printf 'feat: x\n\nCo-Authored-By: **Claude Code** <assistant@example.com>')"
run_case fail "Co-Authored-By bold Claude Code mid-message" \
  "$(printf 'feat: x\n\nCo-Authored-By: **Claude Code** <assistant@example.com>\n\nFurther explanation.')"
run_case fail "Generated-with underscore bold model and punctuation" \
  "$(printf 'feat: x\n\nGenerated-with: __Claude Code__.')"
run_case fail "Assisted-by italic GPT-6" \
  "$(printf 'feat: x\n\nAssisted-by: *GPT-6*')"
run_case fail "Co-author underscored Claude model with generic email" \
  "$(printf 'feat: x\n\nCo-Authored-By: __Claude 3.7 Sonnet__ <assistant@example.com>')"
run_case fail "Generated with markdown link with bold label" \
  "$(printf 'feat: x\n\nGenerated with [**Claude Code**](https://claude.ai/code)')"
run_case fail "Generated with bold markdown link" \
  "$(printf 'feat: x\n\nGenerated with **[Claude Code](https://claude.ai/code)**')"
run_case fail "Generated with nested bold italic model" \
  "$(printf 'feat: x\n\nGenerated with ***Claude Code***')"
run_case fail "Assisted by emphasized model with generic email" \
  "$(printf 'feat: x\n\nAssisted by **Claude Code** <assistant@example.com>')"
run_identity_case fail "Git author bold AI identity generic email" \
  "feat: clean" "**Claude Code**" "assistant@example.com" "Jane Developer" "jane@example.com"
run_case pass "Human Claude Dupont bold co-author" \
  "$(printf 'feat: x\n\nCo-Authored-By: **Claude Dupont** <claude.dupont@example.com>')"
run_case pass "Human Gemini Patel italic email-free credit" \
  "$(printf 'feat: x\n\nAssisted-by: *Gemini Patel*')"
run_case pass "Human Claude Dupont bold freeform credit" \
  "$(printf 'feat: x\n\nGenerated with **Claude Dupont**')"
run_case pass "Human with underscore inside name is not normalized away" \
  "$(printf 'feat: x\n\nCo-Authored-By: Claude_Dupont <human@example.com>')"

# Linked AI identities in structured credits
# must be classified by their visible label, not their URL or generic email.
run_case fail "terminal linked AI co-author with generic email" \
  "$(printf 'feat: x\n\nCo-Authored-By: [Claude Code](https://claude.ai/code) <assistant@example.com>')"
run_case fail "nonterminal linked AI co-author with generic email" \
  "$(printf 'feat: x\n\nCo-Authored-By: [Claude Code](https://claude.ai/code) <assistant@example.com>\n\nMore prose.')"
run_case fail "linked AI signed-off-by with generic email" \
  "$(printf 'feat: x\n\nSigned-off-by: [GPT-6](https://example.com/model) <signer@example.com>')"
run_case fail "linked AI co-author with bold label and generic email" \
  "$(printf 'feat: x\n\nCo-Authored-By: [**Claude Code**](https://claude.ai/code) <assistant@example.com>')"
run_case fail "bold linked AI co-author with generic email" \
  "$(printf 'feat: x\n\nCo-Authored-By: **[Claude Code](https://claude.ai/code)** <assistant@example.com>')"
run_case fail "nested link emphasis in middle structured credit" \
  "$(printf 'feat: x\n\nCo-Authored-By: **[__Claude Code__](https://claude.ai/code)** <assistant@example.com>\n\nMore prose.')"
run_case fail "linked AI co-author with URL parentheses" \
  "$(printf 'feat: x\n\nCo-Authored-By: [Claude Code](https://example.com/model(v2)) <assistant@example.com>')"
run_case pass "free-form prose after an AI link can end with a parenthetical" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code](https://example.com) is the footer we removed (see docs).')"
run_case pass "free-form prose can refer to multiple Markdown links" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code](https://example.com) is described in [the guide](https://example.com/guide).')"
run_case pass "free-form AI link with an unclosed nested parenthesis is not a complete identity" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code](https://example.com/model(v2)')"
run_case fail "free-form AI link accepts nested and sibling URL parentheses" \
  "$(printf 'feat: x\n\nGenerated with [Claude Code](https://example.com/model(v2(beta))(linux)).')"
run_case fail "free-form AI link accepts an escaped URL parenthesis" \
  "$(printf 'feat: x\n\nGenerated with %s' '[Claude Code](https://example.com/model\(v2)')"
run_case pass "free-form human link accepts a balanced URL without classifying its path" \
  "$(printf 'feat: x\n\nGenerated with [Claude Dupont](https://example.com/Claude-Code(v2)).')"
run_case fail "linked AI identity with a closing parenthesis in a double-quoted title" \
  "$(printf 'feat: x\n\nGenerated with [Claude Code](https://example.com/model(v2) "See section 2)").')"
run_case fail "linked AI identity with a parenthesis in a single-quoted title" \
  "$(printf 'feat: x\n\nGenerated with %s' "[Claude Code](https://example.com 'See section (2')")"
run_case fail "linked AI identity with an escaped parenthesis in a parenthesized title" \
  "$(printf 'feat: x\n\nGenerated with %s' '[Claude Code](https://example.com (See section 2\)))')"
run_case fail "linked AI identity with an angle-delimited URL containing a closing parenthesis" \
  "$(printf 'feat: x\n\nGenerated with [Claude Code](<https://example.com/model)>).')"
run_case fail "angle-delimited linked AI identity with a title and a credited mailbox" \
  "$(printf 'feat: x\n\nCo-Authored-By: **[Claude Code](<https://example.com/model(> "See section 2)")** <assistant@example.invalid>')"
run_case fail "free-form linked AI identity with an angle-delimited URL and credited mailbox" \
  "$(printf 'feat: x\n\nGenerated with [Claude Code](<https://example.com/model)>) <assistant@example.invalid> (reviewed)')"
run_case pass "angle-delimited link destination is not a credited mailbox" \
  "$(printf 'feat: x\n\nCo-Authored-By: [Claude Dupont](<cursoragent@cursor.com> "See section 2)")')"
run_case pass "quoted title and angle-delimited destination do not consume trailing prose" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code](<https://example.com/model)> "See section 2)") is the footer we removed (see docs).')"
run_case fail "angle-delimited human link keeps its separate automation mailbox" \
  "$(printf 'feat: x\n\nAssisted by [Claude Dupont](<https://example.com/model)>) <cursoragent@cursor.com>')"
run_case pass "structured human credit uses its own mailbox before a nested note" \
  "$(printf 'feat: x\n\nCo-Authored-By: [Claude Dupont](<cursoragent@cursor.com>) <human@example.invalid> (reviewed (locally))')"
run_case fail "structured credit finds its automation mailbox before a nested note" \
  "$(printf 'feat: x\n\nSigned-off-by: **[Claude Dupont](<https://example.com/model)> "See section 2)")** <cursoragent@cursor.com> (reviewed (locally))')"
run_case pass "email-free structured human credit ignores addresses in its destination and note" \
  "$(printf 'feat: x\n\nAssisted-by: [Claude Dupont](<cursoragent@cursor.com>) (reviewed (contact <cursoragent@cursor.com>))')"
run_case fail "email-free structured model credit survives a nested note" \
  "$(printf 'feat: x\n\nGenerated-with: [Claude Code](<https://example.com/model)>) (reviewed (locally))')"
run_case pass "structured linked human credit keeps its mailbox before a separate contact note" \
  "$(printf 'feat: x\n\nCo-Authored-By: [Claude Dupont](<https://example.com/path>) <human@example.invalid> (verified (ask <cursoragent@cursor.com>))')"
run_case fail "free-form linked credit finds its automation mailbox before nested notes" \
  "$(printf 'feat: x\n\nGenerated with [Claude Dupont](<https://example.com/model)>) <cursoragent@cursor.com> (reviewed (locally)) (confirmed).')"
run_case pass "free-form prose between parentheticals stays separate from a linked identity" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code](<https://example.com/model)>) (reviewed) was the footer we removed (see docs).')"
run_case fail "structured linked credit retains its mailbox after a parenthetical contact note" \
  "$(printf 'feat: x\n\nCo-Authored-By: [Claude Dupont](<https://example.com/path>) (for help, contact <human@example.invalid>) <cursoragent@cursor.com> (reviewed (locally))')"
run_case fail "structured linked credit finds its automation mailbox after an ordinary note" \
  "$(printf 'feat: x\n\nCo-Authored-By: [Claude Dupont](https://example.com/path) (reviewed) <cursoragent@cursor.com>')"
run_case fail "free-form linked credit finds its automation mailbox after an ordinary note" \
  "$(printf 'feat: x\n\nGenerated with [Claude Dupont](https://example.com/path) (reviewed) <cursoragent@cursor.com>')"
run_case pass "structured linked human credit keeps its human mailbox after an ordinary note" \
  "$(printf 'feat: x\n\nCo-Authored-By: [Claude Dupont](<cursoragent@cursor.com>) (reviewed) <human@example.invalid>')"
run_case fail "structured linked credit finds its automation mailbox after nested notes" \
  "$(printf 'feat: x\n\nSigned-off-by: [Claude Dupont](<https://example.com/path>) (reviewed (locally)) (confirmed) <cursoragent@cursor.com>')"
run_case pass "free-form linked human credit ignores an address inside a nested note" \
  "$(printf 'feat: x\n\nGenerated with [Claude Dupont](<https://example.com/path>) (reviewed (copy <cursoragent@cursor.com>)) <human@example.invalid>')"
run_case pass "free-form linked prose cannot assign an address after a non-note phrase" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code](https://example.com/path) (reviewed) was removed by <cursoragent@cursor.com> (see docs).')"
run_case fail "free-form credit recognizes two AI identities joined by and" \
  "$(printf 'feat: x\n\nGenerated with Claude Code and Codex')"
run_case fail "free-form credit recognizes comma-separated model names with an Oxford comma" \
  "$(printf 'feat: x\n\nAssisted by claude code, gpt-6, and codex.')"
run_case fail "wrapped credit keeps the model list together" \
  "$(printf 'feat: x\n\nGenerated with Claude Code\n and Codex')"
run_case fail "structured generated credit recognizes multiple model names" \
  "$(printf 'feat: x\n\nGenerated-with: Claude Code & Codex')"
run_case fail "mixed human and model names retain the model credit" \
  "$(printf 'feat: x\n\nGenerated with Jane Developer and Codex')"
run_case fail "free-form list accepts a lowercase human name with a mailbox" \
  "$(printf 'feat: x\n\nGenerated with jane developer <jane@example.invalid> and Codex')"
run_case fail "structured list accepts a lowercase human name with a mailbox" \
  "$(printf 'feat: x\n\nGenerated-with: Codex and jane developer <jane@example.invalid>')"
run_case fail "explicit conjunction continues a folded list after a complete human mailbox" \
  "$(printf 'feat: x\n\nGenerated with Jane Developer <jane@example.invalid>\n and Codex')"
run_case fail "folded list can continue beyond a second human mailbox" \
  "$(printf 'feat: x\n\nGenerated-with: Jane Developer <jane@example.invalid>\n and sam developer <sam@example.invalid>\n and Codex')"
run_case fail "a complete folded AI credit list survives a separate indented note" \
  "$(printf 'feat: x\n\nGenerated with Jane Developer <jane@example.invalid>\n and Codex\n Additional verification details')"
run_case pass "human credits with lowercase names and folded mailboxes remain allowed" \
  "$(printf 'feat: x\n\nGenerated with Jane Developer <jane@example.invalid>\n and sam developer <sam@example.invalid>')"
run_case fail "prose beginning with a conjunction does not obscure a complete credited AI mailbox" \
  "$(printf 'feat: x\n\nGenerated with Sample Contributor <cursoragent@cursor.com>\n and this additional text was recorded for the reviewer.')"
run_case pass "indented review notes remain separate from a completed human identity" \
  "$(printf 'feat: x\n\nGenerated with Jane Developer <jane@example.invalid>\n Contact Codex for examples.')"
run_case fail "unlinked email-free AI credit survives a trailing parenthetical" \
  "$(printf 'feat: x\n\nGenerated with Claude Code (Anthropic)')"
run_case fail "structured email-free AI credit survives multiple balanced notes" \
  "$(printf 'feat: x\n\nGenerated-with: Claude Code (reviewed (locally)) (confirmed).')"
run_case fail "completed free-form note credit survives an indented verification line" \
  "$(printf 'feat: x\n\nGenerated with Claude Code (Anthropic)\n Verified locally')"
run_case fail "completed structured note credit survives an indented verification line" \
  "$(printf 'feat: x\n\nGenerated-with: Claude Code (reviewed (locally))\n Verified locally')"
run_case pass "unlinked prose after a note stays separate from an AI identity" \
  "$(printf 'docs: x\n\nGenerated with Claude Code (Anthropic) is the footer we removed (see docs).')"
run_case pass "unlinked human credit with a parenthetical remains allowed" \
  "$(printf 'feat: x\n\nGenerated with Claude Dupont (reviewed (locally)).')"
run_case fail "free-form credit recognizes a tool-qualified Codex CLI identity" \
  "$(printf 'feat: x\n\nGenerated with Codex CLI')"
run_case fail "structured credit recognizes a tool-qualified Codex CLI identity" \
  "$(printf 'feat: x\n\nCo-Authored-By: Codex CLI <bot@example.invalid>')"
run_case pass "tool qualifier does not turn a longer human name into a model identity" \
  "$(printf 'feat: x\n\nGenerated with Codex Dupont CLI')"
run_case fail "comma after a human mailbox continues a folded free-form list" \
  "$(printf 'feat: x\n\nGenerated with Jane Developer <jane@example.invalid>,\n Codex')"
run_case fail "comma-separated structured list can span more than two lines" \
  "$(printf 'feat: x\n\nGenerated-with: jane developer <jane@example.invalid>,\n sam developer <sam@example.invalid>,\n Codex')"
run_case fail "repeated trailing conjunctions can join a folded credit list" \
  "$(printf 'feat: x\n\nGenerated with Jane Developer <jane@example.invalid> and\n Sam Developer <sam@example.invalid> and\n Codex')"
run_case fail "explicit folded list keeps a completed versioned entry separate" \
  "$(printf 'feat: x\n\nGenerated with GPT-6,\n Codex')"
run_case pass "a Markdown sibling stays separate after a comma" \
  "$(printf 'feat: x\n\n  - Generated with Jane Developer <jane@example.invalid>,\n  - Codex migration details')"
run_case pass "comma followed by an indented contact instruction is not a credit list" \
  "$(printf 'feat: x\n\nGenerated with Jane Developer <jane@example.invalid>,\n Contact Codex for review details <reviewer@example.invalid>')"
run_case pass "an addressed sentence after AI labels remains explanatory prose" \
  "$(printf 'docs: x\n\nGenerated with Claude Code and Codex were the old footer labels; contact Jane Developer <jane@example.invalid>.')"
run_case pass "addressed wording with a sentence verb remains explanatory prose" \
  "$(printf 'docs: x\n\nGenerated with Claude Code and Codex are documented by Jane Developer <jane@example.invalid>.')"
run_case pass "a contact instruction with an ordinary mailbox is not a credited identity" \
  "$(printf 'docs: x\n\nGenerated with Claude Code and Codex, then ask Jane Developer <jane@example.invalid>.')"
run_case pass "capitalized contact instruction stays separate from credited names" \
  "$(printf 'docs: x\n\nGenerated with Claude Code and Codex; Contact Jane Developer <jane@example.invalid>.')"
run_case fail "generated using recognizes a direct AI credit" \
  "$(printf 'feat: x\n\nGenerated using Claude Code')"
run_case fail "generated using works as a structured credit field" \
  "$(printf 'feat: x\n\nGenerated-Using: Claude Code')"
run_case pass "generated using prose can describe ordinary tools" \
  "$(printf 'docs: x\n\nGenerated using the example build script.')"
run_case fail "free-form credit unwraps a whole inline code identity" \
  "$(printf 'feat: x\n\nGenerated with %s' '`Claude Code`')"
run_case fail "structured credit unwraps a double-backtick identity" \
  "$(printf 'feat: x\n\nCo-Authored-By: %s' '`` Claude Code `` <bot@example.invalid>')"
run_case pass "prose about an inline code identity remains allowed" \
  "$(printf 'docs: x\n\nGenerated with %s' '`Claude Code` is the label we removed.')"
run_case pass "mismatched inline code delimiters do not turn text into a credited identity" \
  "$(printf 'docs: x\n\nGenerated with %s' '`Claude Code``')"
run_case fail "checked task-list item contains a structured AI credit" \
  "$(printf 'feat: x\n\n- [x] Co-Authored-By: Claude Code <bot@example.invalid>')"
run_case fail "unchecked task-list item contains a free-form AI credit" \
  "$(printf 'feat: x\n\n  - [ ] Generated with Claude Code')"
run_case fail "numbered task-list item contains an uppercase checked AI credit" \
  "$(printf 'feat: x\n\n1. [X] Generated using Claude Code')"
run_case pass "task-list siblings remain distinct from a human credit" \
  "$(printf 'feat: x\n\n  - [x] Co-Authored-By: Claude Dupont <human@example.invalid>\n  - [ ] Document the Codex setting')"
run_case fail "completed linked AI credit survives an indented verification line" \
  "$(printf 'feat: x\n\nGenerated with [Claude Code](https://example.com/path)\n Verified locally')"
run_case fail "completed structured linked AI credit with a note survives indented details" \
  "$(printf 'feat: x\n\nGenerated-with: [Claude Code](<https://example.com/path)>) (reviewed (locally))\n Verified locally')"
run_case pass "a sentence continuing after a link remains explanatory prose" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code](https://example.com/path)\n is the label we removed (see docs).')"
run_case fail "unlinked model with a mailbox survives nested notes" \
  "$(printf 'feat: x\n\nGenerated with Claude Code <assistant@example.invalid> (reviewed (locally))')"
run_case fail "unlinked automation mailbox survives nested notes" \
  "$(printf 'feat: x\n\nGenerated with Sample Contributor <cursoragent@cursor.com> (reviewed (locally))')"
run_case fail "unlinked folded mailbox with nested notes is attached to its credit" \
  "$(printf 'feat: x\n\nGenerated with Sample Contributor\n <cursoragent@cursor.com> (reviewed (locally))')"
run_case pass "unlinked human mailbox keeps nested note addresses separate" \
  "$(printf 'feat: x\n\nGenerated with Claude Dupont <human@example.invalid> (reviewed (notes mention <cursoragent@cursor.com>))')"
run_case fail "a credit list can end in a human mailbox with a nested note" \
  "$(printf 'feat: x\n\nGenerated with Codex and jane developer <human@example.invalid> (reviewed (locally))')"
run_case pass "nested notes followed by prose cannot make an unlinked free-form credit" \
  "$(printf 'docs: x\n\nGenerated with Claude Code <assistant@example.invalid> (reviewed (locally)) is the label we removed.')"
run_case fail "structured AI credit inside a Markdown blockquote" \
  "$(printf 'feat: x\n\n> Co-Authored-By: Claude Code <bot@example.invalid>')"
run_case fail "structured AI credit inside a nested quoted task item" \
  "$(printf 'feat: x\n\n> > - [X] Co-Authored-By: Claude Code <bot@example.invalid>')"
run_case fail "quoted structured AI credit can fold within the same quote depth" \
  "$(printf 'feat: x\n\n> Co-Authored-By: Claude\n>   Code <bot@example.invalid>')"
run_case pass "human credit and surrounding quoted prose remain allowed" \
  "$(printf 'docs: x\n\n> Co-Authored-By: Claude Dupont <human@example.invalid>\n> For context, the documentation refers to Codex.')"
run_case pass "a nested quote cannot supply a continuation for a human credit" \
  "$(printf 'docs: x\n\n> Generated with GitHub\n>>   Copilot')"
run_case fail "free-form credit recognizes the GPT-4.1 Mini model" \
  "$(printf 'feat: x\n\nGenerated with GPT-4.1 Mini')"
run_case fail "structured credit recognizes a spaced GPT Nano model qualifier" \
  "$(printf 'feat: x\n\nAssisted-by: gPt-4.1 NANO <assistant@example.invalid>')"
run_case pass "a GPT qualifier must end the credited model name" \
  "$(printf 'feat: x\n\nGenerated with GPT-4.1 Mini Reporter')"
run_case pass "a period after false keeps an AI declaration negative" \
  "$(printf 'feat: x\n\nAI-assisted: false.')"
run_case pass "punctuated uppercase NO and quoted 0 declarations are allowed" \
  "$(printf 'feat: x\n\nAI-generated: NO!\n> Model-assisted: 0.')"
run_case fail "a punctuated negative declaration cannot hide an independent positive declaration" \
  "$(printf 'feat: x\n\nAI-assisted: false.\n AI-generated: true')"
run_case fail "punctuation does not exempt a positive declaration" \
  "$(printf 'feat: x\n\nAI-assisted: true.')"
run_case fail "structured AI credit recognizes an unbracketed mailbox" \
  "$(printf 'feat: x\n\nCo-Authored-By: Codex bot@example.invalid')"
run_case fail "structured bare automation mailbox is checked independently of the name" \
  "$(printf 'feat: x\n\nSigned-off-by: Sample Contributor cursoragent@cursor.com.')"
run_case fail "structured linked credit can contain a bare mailbox" \
  "$(printf 'feat: x\n\nGenerated-with: [Codex](https://example.com/path) bot@example.invalid')"
run_case fail "completed structured bare-mailbox credit survives an indented note" \
  "$(printf 'feat: x\n\nCo-Authored-By: Codex bot@example.invalid\n Verified locally')"
run_case fail "balanced notes after a structured bare mailbox preserve the credited identity" \
  "$(printf 'feat: x\n\nCo-Authored-By: Codex bot@example.invalid (reviewed (locally))')"
run_case fail "structured credit list accepts a bare mailbox on the model identity" \
  "$(printf 'feat: x\n\nGenerated-with: Jane Developer <human@example.invalid> and Codex bot@example.invalid')"
run_case fail "structured credit list accepts a bare mailbox on the human identity" \
  "$(printf 'feat: x\n\nGenerated-with: jane developer human@example.invalid and Codex')"
run_case pass "structured human credit may use a bare mailbox" \
  "$(printf 'feat: x\n\nCo-Authored-By: Claude Dupont human@example.invalid')"
run_case pass "a bare contact mailbox in free-form explanatory prose remains allowed" \
  "$(printf 'docs: x\n\nGenerated with Codex is the old label, maintained by reviewer@example.invalid.')"
run_case fail "linked model with a bare mailbox survives a balanced note" \
  "$(printf 'feat: x\n\nCo-Authored-By: [Codex](https://example.com) bot@example.invalid (reviewed)')"
run_case fail "automation mailbox on a linked name survives nested notes" \
  "$(printf 'feat: x\n\nSigned-off-by: [Sample Contributor](https://example.com) cursoragent@cursor.com (reviewed (locally))')"
run_case pass "linked human bare mailbox ignores addresses in trailing nested notes" \
  "$(printf 'feat: x\n\nSigned-off-by: [Claude Dupont](https://example.com) human@example.invalid (reviewed (copy cursoragent@cursor.com))')"
run_case fail "structured list can end in a linked human bare mailbox with a note" \
  "$(printf 'feat: x\n\nGenerated-with: Codex and [jane developer](https://example.com) human@example.invalid (reviewed (locally))')"
run_case fail "unlinked model name can have a note before its bracketed mailbox" \
  "$(printf 'feat: x\n\nGenerated with Codex (reviewed) <bot@example.invalid>')"
run_case fail "unlinked model name can have a nested note before its bare mailbox" \
  "$(printf 'feat: x\n\nCo-Authored-By: Codex (reviewed (locally)) bot@example.invalid')"
run_case pass "unlinked human credit ignores a contact address inside a leading note" \
  "$(printf 'feat: x\n\nCo-Authored-By: Claude Dupont (contact <cursoragent@cursor.com>) human@example.invalid')"
run_case pass "unlinked human credit ignores nested bracketed contacts before the credited mailbox" \
  "$(printf 'feat: x\n\nGenerated with Claude Dupont (reviewed (see <cursoragent@cursor.com>)) <human@example.invalid>')"
run_case fail "complete code-span model survives a free-form indented note" \
  "$(printf 'feat: x\n\nGenerated with %s\n Verified locally' '`Claude Code`')"
run_case fail "complete code-span model survives a structured indented note" \
  "$(printf 'feat: x\n\nGenerated-with: %s\n Verified locally' '`Claude Code`')"
run_case fail "complete emphasized model survives an indented note" \
  "$(printf 'feat: x\n\nGenerated with **Claude Code**\n Verified locally')"
run_case pass "a sentence continuing after an emphasized model stays documentation" \
  "$(printf 'docs: x\n\nGenerated with **Claude Code**\n is the label we removed (see docs).')"
run_case pass "an indented bare automation contact address is separate from a human co-author" \
  "$(printf 'feat: x\n\nCo-Authored-By: Jane Developer\n Contact cursoragent@cursor.com')"
run_case pass "indented human co-author bare mailbox is retained" \
  "$(printf 'feat: x\n\nCo-Authored-By: Jane Developer\n human@example.invalid')"
run_case fail "indented automation bare mailbox is retained" \
  "$(printf 'feat: x\n\nCo-Authored-By: Sample Contributor\n cursoragent@cursor.com')"
run_case fail "double-quoted structured AI display name is recognized" \
  "$(printf 'feat: x\n\nCo-Authored-By: "Claude Code" <bot@example.invalid>')"
run_case fail "whole quoted free-form model name is recognized" \
  "$(printf 'feat: x\n\nGenerated with "Claude Code"')"
run_case pass "quotes within a human display name remain part of the name" \
  "$(printf 'feat: x\n\nCo-Authored-By: Jane "Claude Code" Developer <human@example.invalid>')"
run_case pass "quoted model followed by a sentence stays documentation" \
  "$(printf 'docs: x\n\nGenerated with "Claude Code"\n is the footer we removed.')"
run_case fail "complete Claude Code alias survives unrelated indented details" \
  "$(printf 'feat: x\n\nGenerated with Claude Code\n Verified locally')"
run_case fail "complete Codex alias survives unrelated indented details" \
  "$(printf 'feat: x\n\nGenerated-with: Codex\n Verified locally')"
run_case pass "human name can still wrap across two lines" \
  "$(printf 'feat: x\n\nGenerated with Gemini\n Patel')"
run_case fail "emphasized structured field with its colon inside the emphasis is recognized" \
  "$(printf 'feat: x\n\n**Co-Authored-By:** Claude Code <bot@example.invalid>')"
run_case fail "emphasized structured field in a Markdown list can place its colon outside the emphasis" \
  "$(printf 'feat: x\n\n- __Co-Authored-By__: Claude Code <bot@example.invalid>')"
run_case pass "emphasized structured human credit remains allowed" \
  "$(printf 'feat: x\n\n- **Co-Authored-By:** Claude Dupont <human@example.invalid>')"
run_case pass "mismatched field emphasis does not turn documentation into a structured credit" \
  "$(printf 'docs: x\n\n**Co-Authored-By:_ Claude Code <bot@example.invalid>')"
run_case fail "AI-assisted by recognizes a model credit" \
  "$(printf 'feat: x\n\nAI-assisted by Claude Code')"
run_case fail "AI assisted by recognizes an exact Codex credit" \
  "$(printf 'feat: x\n\nAI assisted by Codex')"
run_case pass "AI-assisted by prose can describe a removed footer" \
  "$(printf 'docs: x\n\nAI-assisted by Claude Code is the footer we removed.')"
run_identity_case pass "human Git author and committer may use the Gemini mononym" \
  "feat: clean" "Gemini" "human@example.invalid" "Gemini" "another@example.invalid"
run_identity_case fail "Gemini with a known automation mailbox is still prohibited in Git metadata" \
  "feat: clean" "Gemini" "cursoragent@cursor.com" "Jane Developer" "human@example.invalid"
run_case fail "explicit Gemini model credit in a message remains prohibited" \
  "$(printf 'feat: x\n\nGenerated with Gemini')"
run_case fail "structured credit in a blockquote inside a Markdown list" \
  "$(printf 'feat: x\n\n- > Co-Authored-By: Claude Code <bot@example.invalid>')"
run_case fail "structured credit in a blockquote inside a checked task item" \
  "$(printf 'feat: x\n\n- [X] > **Co-Authored-By:** Claude Code <bot@example.invalid>')"
run_case fail "credit under alternating list, quote and task prefixes" \
  "$(printf 'feat: x\n\n2. > - [ ] > Generated with Claude Code')"
run_case fail "nested quote credit can fold an identity within the same quote depth" \
  "$(printf 'feat: x\n\n- > Co-Authored-By: Claude\n  >   Code <bot@example.invalid>')"
run_case pass "nested Markdown preserves a human credit and a separate explanatory item" \
  "$(printf 'docs: x\n\n- [x] > Co-Authored-By: Claude Dupont <human@example.invalid>\n- > Generated with Claude Code is the footer we removed.')"
run_case pass "a different nested quote depth cannot complete an attribution" \
  "$(printf 'docs: x\n\n- > Generated with GitHub\n  >>   Copilot')"
run_case fail "direct credit recognizes the o3 reasoning model" \
  "$(printf 'feat: x\n\nGenerated with o3')"
run_case fail "direct credit recognizes the o4-mini reasoning model" \
  "$(printf 'feat: x\n\nGenerated with o4-mini')"
run_case fail "structured credit recognizes the OpenAI prefix on an o-series model" \
  "$(printf 'feat: x\n\nCo-Authored-By: OpenAI o3 <bot@example.invalid>')"
run_case fail "direct credit accepts spacing in an established o-series model name" \
  "$(printf 'feat: x\n\nGenerated with OpenAI O1 Preview')"
run_case pass "an o-series model token in a human display name remains allowed" \
  "$(printf 'feat: x\n\nCo-Authored-By: O3 Patel <human@example.invalid>')"
run_case pass "o-series human co-author remains allowed when the name and mailbox fold" \
  "$(printf 'feat: x\n\nCo-Authored-By: O3\n Patel <human@example.invalid>')"
run_case pass "folded free-form human credit can start with a short o-series token" \
  "$(printf 'feat: x\n\nGenerated with O3\n Patel <human@example.invalid>')"
run_case pass "folded human name can end in a structured bare mailbox" \
  "$(printf 'feat: x\n\nCo-Authored-By: o1\n patel human@example.invalid')"
run_case fail "standalone o-series credit survives an independent indented detail" \
  "$(printf 'feat: x\n\nGenerated with o3\n Verified locally')"
run_case fail "an indented contact instruction does not become a short model name continuation" \
  "$(printf 'feat: x\n\nCo-Authored-By: O3\n Contact Patel <human@example.invalid>')"
run_case fail "folded o-series fragment with an automation mailbox remains prohibited" \
  "$(printf 'feat: x\n\nCo-Authored-By: O3\n Patel <cursoragent@cursor.com>')"
run_case pass "prose about an o-series label is not treated as a model identity" \
  "$(printf 'docs: x\n\nGenerated with OpenAI o3 is the label we removed.')"
run_case fail "Co-developed-by trailer recognizes the explicit model identity" \
  "$(printf 'feat: x\n\nCo-developed-by: Claude Code <bot@example.invalid>')"
run_case fail "Reviewed-by trailer recognizes the exact Codex identity" \
  "$(printf 'feat: x\n\nReviewed-by: Codex <bot@example.invalid>')"
run_case fail "Tested-by trailer recognizes a known model without a mailbox" \
  "$(printf 'feat: x\n\nTested-by: GPT-4.1 Mini')"
run_case pass "review and testing trailers recognize human display names" \
  "$(printf 'feat: x\n\nReviewed-by: Claude Dupont <human@example.invalid>\nTested-by: Jane Developer <other@example.invalid>')"
run_case pass "ordinary Reviewed-by documentation remains permitted" \
  "$(printf 'docs: x\n\nThe Reviewed-by field in the example mentions Codex.')"
run_case fail "AI-generated by credits recognize Codex" \
  "$(printf 'feat: x\n\nAI-generated by Codex')"
run_case fail "AI generated by credits recognize Claude Code" \
  "$(printf 'feat: x\n\nAI generated by Claude Code')"
run_case pass "AI-generated by prose can describe a footer" \
  "$(printf 'docs: x\n\nAI-generated by Claude Code is the footer we removed.')"
run_identity_case fail "neutral Git author with the exact Codex mailbox is prohibited" \
  "feat: x" "Build Helper" "codex@openai.com" "Jane Developer" "human@example.invalid"
run_case fail "neutral structured credit with the exact Codex mailbox is prohibited" \
  "$(printf 'feat: x\n\nReviewed-by: Build Helper <CODEX@OPENAI.COM>')"
run_case pass "an unrelated mailbox on the same domain remains allowed" \
  "$(printf 'feat: x\n\nReviewed-by: Jane Developer <jane@openai.com>')"
run_case pass "human Gemini can appear in an addressed co-author credit" \
  "$(printf 'feat: x\n\nCo-Authored-By: Gemini <gemini@example.invalid>')"
run_case pass "human Gemini can appear in an addressed review credit" \
  "$(printf 'feat: x\n\nReviewed-by: Gemini gemini@example.invalid')"
run_case fail "addressed Gemini with a known automation mailbox is prohibited" \
  "$(printf 'feat: x\n\nCo-Authored-By: Gemini <codex@openai.com>')"
run_case fail "bare Claude in an explicit generation credit is prohibited" \
  "$(printf 'feat: x\n\nGenerated with Claude')"
run_case fail "bare Claude in an explicit AI-assisted-by credit is prohibited" \
  "$(printf 'feat: x\n\nAI-assisted by Claude')"
run_case fail "unaddressed Claude in a generated credit list is prohibited" \
  "$(printf 'feat: x\n\nGenerated with claude and Jane Developer <human@example.invalid>')"
run_case pass "a human Claude can be credited with a personal mailbox" \
  "$(printf 'feat: x\n\nCo-Authored-By: Claude <human@example.invalid>')"
run_case pass "a wrapped human name beginning with Claude is preserved" \
  "$(printf 'feat: x\n\nGenerated with Claude\n Dupont <human@example.invalid>')"
run_case fail "code-formatted co-author key with an internal colon is recognized" \
  "$(printf 'feat: x\n\n%s' '`Co-Authored-By:` Claude Code <bot@example.invalid>')"
run_case fail "code-formatted list review key with an external colon is recognized" \
  "$(printf 'feat: x\n\n%s' '- ``Reviewed-by``: Codex <bot@example.invalid>')"
run_case pass "human credit and a balanced code-formatted key are permitted" \
  "$(printf 'feat: x\n\n%s' '`Reviewed-by:` Jane Developer <human@example.invalid>')"
run_case fail "resolved reference link identifies the structured model credit" \
  "$(printf 'feat: x\n\nCo-Authored-By: [Claude Code][model] <bot@example.invalid>\n\n[model]: https://example.com/model')"
run_case fail "resolved collapsed reference identifies a free-form model credit" \
  "$(printf 'feat: x\n\nGenerated with [Codex][]\n\n[CODEX]: https://example.com/model')"
run_case fail "resolved shortcut reference identifies a free-form model credit" \
  "$(printf 'feat: x\n\nGenerated with [Claude Code]\n\n[Claude Code]: https://example.com/model')"
run_case fail "reference keys normalize spaces and preserve whole-link emphasis" \
  "$(printf 'feat: x\n\nGenerated with **[Claude Code][Model   Notes]**\n\n[model notes]: <https://example.com/model> "Review"')"
run_case fail "structured reference link preserves the actual automation mailbox and nested notes" \
  "$(printf 'feat: x\n\nReviewed-by: [Sample Contributor][human] cursoragent@cursor.com (reviewed (locally))\n\n[human]: https://example.com/about')"
run_case pass "reference destination never determines whether a human label is an AI identity" \
  "$(printf 'feat: x\n\nCo-Authored-By: [Claude Dupont][model] <human@example.invalid>\n\n[model]: https://example.com/claude-code')"
run_case pass "a resolved reference in explanatory prose remains allowed" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model] is the footer we removed.\n\n[model]: https://example.com/model')"
run_case pass "an undefined reference is not a complete model link" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][undefined]')"
run_multi_commit_case pass "reference definitions are local to the commit message" \
  "$(printf 'docs: x\n\n[model]: https://example.com/model')" \
  "$(printf 'docs: y\n\nGenerated with [Claude Code][model]')"
run_case pass "a reference definition requires a destination" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\n[model]:')"
run_case fail "reference destination can start on the line after the definition label" \
  "$(printf 'feat: x\n\nGenerated with [Claude Code][model]\n\n[model]:\n  <https://example.com/model> "Review title"')"
run_case fail "reference destination can continue inside the same quote" \
  "$(printf 'feat: x\n\nGenerated with [Claude Code][model]\n\n> [model]:\n>   https://example.com/model(v2)')"
run_case fail "valid definitions after a fenced example can resolve a credit" \
  "$(printf 'feat: x\n\nGenerated with [Claude Code][model]\n\n%s\n[example]: https://example.com/example\n%s\n[model]: https://example.com/model' '```' '```')"
run_case pass "reference-shaped lines inside backtick fences do not resolve" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\n%s\n[model]: https://example.com/model\n%s' '```markdown' '```')"
run_case pass "a list marker inside a root fence cannot close the fence" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\n%s\n%s\n[model]: https://example.com/model\n%s' '~~~' '- ~~~' '~~~')"
run_case pass "reference-shaped lines inside a quoted tilde fence do not resolve" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\n> ~~~markdown\n> [model]: https://example.com/model\n> ~~~')"
run_case pass "indented code does not define a reference" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\n    [model]: https://example.com/model')"
run_case pass "unquoted trailing prose invalidates a reference definition" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\n[model]: https://example.com/model unquoted explanation')"
run_case pass "a stray closing parenthesis after the title invalidates the definition" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\n[model]: <https://example.com/model> "Review")')"
run_case pass "unquoted prose invalidates a continued reference destination" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\n[model]:\n  <https://example.com/model> unquoted explanation')"
run_case pass "a reference definition cannot interrupt a paragraph" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n[model]: https://example.com/model')"
run_case fail "reference in an ordered list continuation resolves a structured credit" \
  "$(printf 'feat: x\n\nReviewed-by: [Claude Code][model]\n\n12. Model notes\n\n    [model]: https://example.com/model')"
run_case fail "a quoted definition at the start of a list item still resolves" \
  "$(printf 'feat: x\n\nGenerated with [Claude Code][model]\n\n- > [model]: https://example.com/model')"
run_case fail "a reference destination can continue in a quote inside a list item" \
  "$(printf 'feat: x\n\nGenerated with [Claude Code][model]\n\n- > [model]:\n  > https://example.invalid/model')"
run_case fail "an ordinary destination can be a lazy continuation of a quoted list reference" \
  "$(printf 'feat: x\n\nGenerated with [Claude Code][model]\n\n- > [model]:\n  https://example.invalid/model')"
run_case pass "a new nested quote cannot provide the preceding reference's destination" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\n- > [model]:\n  > >https://example.invalid/model')"
run_case pass "a new fence cannot provide the preceding reference's destination" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\n- > [model]:\n  > ~~~\n  > Example\n  > ~~~')"
run_case fail "reference destination can continue inside a nested quoted list" \
  "$(printf 'feat: x\n\nGenerated with [Claude Code][model]\n\n> 12. Model notes\n>     - Reference\n>\n>       [model]:\n>         https://example.com/model')"
run_case fail "a tab can indent a reference inside an ordered list" \
  "$(printf 'feat: x\n\nGenerated with [Claude Code][model]\n\n12. Model notes\n\n\t[model]: https://example.com/model')"
run_case pass "code indentation is measured from the list content" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\n12. Model example\n\n        [model]: https://example.com/model')"
run_case pass "dedented text ends a list before root-level indented code" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\n12. Model example\n\nEnd of list.\n\n    [model]: https://example.com/model')"
run_case pass "a fenced example inside a list does not define a reference" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\n12. ~~~markdown\n    [model]: https://example.com/model\n    ~~~')"
run_case pass "a quote marker inside a root fence does not define a reference" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\n~~~markdown\n> [model]: https://example.com/model\n~~~')"
run_case pass "a quote marker inside a list fence does not define a reference" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\n12. ~~~markdown\n    > [model]: https://example.com/model\n    ~~~')"
run_case pass "an additional quote marker inside a quoted fence is literal" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\n> ~~~markdown\n> > [model]: https://example.invalid/model\n> ~~~')"
run_case pass "an additional quote marker inside a quoted list fence is literal" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\n- > ~~~markdown\n  > > [model]: https://example.invalid/model\n  > ~~~')"
run_case fail "leaving a quoted list fence permits a subsequent definition in the list" \
  "$(printf 'feat: x\n\nGenerated with [Claude Code][model]\n\n- > ~~~markdown\n  > Example\n\n  [model]: https://example.invalid/model')"
run_case fail "a root reference after a list fence can resolve a credit" \
  "$(printf 'feat: x\n\nGenerated with [Claude Code][model]\n\n12. ~~~markdown\n    Example\n\n[model]: https://example.com/model')"
run_case pass "a definition cannot interrupt a list item's paragraph" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\n12. Model notes\n    [model]: https://example.com/model')"
run_case pass "a lazy continuation in a quoted list paragraph cannot define a reference" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\n- > Documentation example\n  [model]: https://example.invalid/model')"
run_case pass "resuming a quote after lazy text keeps the same paragraph" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\n> Documentation example\ncontinued text\n> [model]: https://example.invalid/model')"
run_case fail "a blank quote line allows a reference after lazy paragraph text" \
  "$(printf 'feat: x\n\nGenerated with [Claude Code][model]\n\n> Documentation example\ncontinued text\n>\n> [model]: https://example.invalid/model')"
run_case pass "a root thematic break cannot supply a quoted reference destination" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\n> [model]:\n---')"
run_case pass "a setext dash underline cannot supply a root reference destination" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\n[model]:\n---')"
run_case pass "an asterisk thematic break cannot supply a root reference destination" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\n[model]:\n***')"
run_case pass "an underscore thematic break cannot supply a root reference destination" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\n[model]:\n___')"
run_case pass "an ATX heading cannot supply a root reference destination" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\n[model]:\n##')"
run_case fail "a spaced thematic break permits a reference after a list paragraph" \
  "$(printf 'feat: x\n\nGenerated with [Claude Code][model]\n\n- > Documentation example\n  * * *\n  [model]: https://example.invalid/model')"
run_case fail "a non-interrupting equals sequence remains a valid reference destination" \
  "$(printf 'feat: x\n\nGenerated with [Claude Code][model]\n\n> [model]:\n===')"
run_case pass "equals without the quote prefix cannot end a lazy paragraph" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\n> Documentation example\n===\n[model]: https://example.invalid/model')"
run_case fail "a setext underline in the same quote permits a subsequent reference" \
  "$(printf 'feat: x\n\nGenerated with [Claude Code][model]\n\n> Documentation example\n> ===\n> [model]: https://example.invalid/model')"
run_case pass "an empty bullet item cannot interrupt a paragraph" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\nDocumentation example\n*\n  [model]: https://example.invalid/model')"
run_case fail "a blank line permits an empty bullet item before its reference" \
  "$(printf 'feat: x\n\nGenerated with [Claude Code][model]\n\nDocumentation example\n\n*\n  [model]: https://example.invalid/model')"
run_case pass "an empty ordered item cannot interrupt a paragraph" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\nDocumentation example\n1.\n   [model]: https://example.invalid/model')"
run_case fail "a blank line permits an empty ordered item before its reference" \
  "$(printf 'feat: x\n\nGenerated with [Claude Code][model]\n\nDocumentation example\n\n1.\n   [model]: https://example.invalid/model')"
run_case pass "a whitespace-only item cannot interrupt a quoted paragraph" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code][model]\n\n> Documentation example\n> +\t \n>   [model]: https://example.invalid/model')"
run_case fail "an empty item can start a list outside a preceding quote" \
  "$(printf 'feat: x\n\nGenerated with [Claude Code][model]\n\n> Documentation example\n*\n  [model]: https://example.invalid/model')"
run_case fail "an empty ordered item starting at two can follow a quote" \
  "$(printf 'feat: x\n\nGenerated with [Claude Code][model]\n\n> Documentation example\n2.\n   [model]: https://example.invalid/model')"
run_case fail "an empty ordered sibling can follow a list item's paragraph" \
  "$(printf 'feat: x\n\nGenerated with [Claude Code][model]\n\n1. Documentation example\n2.\n   [model]: https://example.invalid/model')"
run_case fail "a single dash can close a paragraph as a setext underline" \
  "$(printf 'feat: x\n\nGenerated with [Claude Code][model]\n\nDocumentation example\n-\n[model]: https://example.invalid/model')"
run_case fail "AI-assisted using recognizes an exact model credit" \
  "$(printf 'feat: x\n\nAI-assisted using Codex')"
run_case pass "AI-assisted using prose may describe a removed credit" \
  "$(printf 'docs: x\n\nAI-assisted using Codex is the footer we removed.')"
run_case fail "Model-assisted by recognizes an exact model credit" \
  "$(printf 'feat: x\n\nModel-assisted by Codex')"
run_case fail "Model assisted by preserves a quoted model credit" \
  "$(printf 'feat: x\n\nModel assisted by "Claude Code"')"
run_case pass "Model-assisted by prose can name a removed footer" \
  "$(printf 'docs: x\n\nModel-assisted by Codex is the footer we removed.')"
run_case pass "Model-assisted by wording does not turn a human name into a model" \
  "$(printf 'docs: x\n\nModel-assisted by Claude Dupont')"
run_identity_case fail "Git author metadata recognizes Codex CLI" \
  "feat: clean" "Codex CLI" "bot@example.invalid" "Jane Developer" "jane@example.invalid"
run_case fail "human name after a semicolon retains the preceding model credit" \
  "$(printf 'feat: x\n\nGenerated by Codex; Jane Developer')"
run_case fail "linked model list keeps conjunctions inside link destinations and titles" \
  "$(printf 'feat: x\n\nGenerated with [Claude Code](<https://example.com/one,two> "Read and review") and **[Codex](https://example.com/codex)**')"
run_case fail "list retains a credited automation mailbox after a nested note" \
  "$(printf 'feat: x\n\nAssisted by Jane Developer and [Sample Contributor](https://example.com) (reviewed (locally)) <cursoragent@cursor.com>')"
run_case pass "list of human names can resemble model aliases" \
  "$(printf 'feat: x\n\nGenerated with Claude Dupont, Gemini Patel, and Jane Developer.')"
run_case pass "prose after a conjunction of model names remains ordinary text" \
  "$(printf 'docs: x\n\nGenerated with Claude Code and Codex are the labels we removed.')"
run_case pass "prose beginning with a linked model and a comma remains ordinary text" \
  "$(printf 'docs: x\n\nGenerated with [Claude Code](https://example.com), formerly used in examples, was removed.')"
run_case pass "names inside a note do not make the linked human credit a list" \
  "$(printf 'docs: x\n\nGenerated with [Jane Developer](https://example.com) (examples mention Claude Code and Codex)')"
run_case fail "bare AI credit remains separate from an indented angle-delimited note" \
  "$(printf 'feat: x\n\nGenerated with Copilot\n <details>')"
run_case pass "linked human Claude Dupont co-author generic email" \
  "$(printf 'feat: x\n\nCo-Authored-By: [Claude Dupont](https://claude.ai/code) <claude@example.com>')"
run_case pass "linked human Gemini Patel middle credit" \
  "$(printf 'feat: x\n\nCo-Authored-By: **[Gemini Patel](https://example.com)** <gemini@example.com>\n\nMore prose.')"
run_case pass "linked Anthropic employee human signed-off-by" \
  "$(printf 'feat: x\n\nSigned-off-by: [Claude Dupont](https://example.com) <claude.dupont@anthropic.com>')"
run_identity_case fail "linked AI Git author generic email" \
  "feat: clean" "[Claude Code](https://claude.ai/code)" "assistant@example.com" "Jane Developer" "jane@example.com"

# Trusted main / PR-head freshness regression cases.
# Use a disposable bare origin: never touch any real repository or main.
freshness_checker="$script_dir/check_attribution_base_freshness.sh"
if [ ! -f "$freshness_checker" ]; then
  echo "check_commit_attribution_test: missing freshness checker" >&2
  exit 2
fi

bare_origin="$workdir/origin.git"
git init -q --bare "$bare_origin"
git -C "$repo" remote add origin "$bare_origin"
git -C "$repo" push -q origin "$base_sha:refs/heads/main"

# Start with a PR head that incorporates the current protected main.
git -C "$repo" reset -q --hard "$base_sha"
git -C "$repo" commit -q --allow-empty -m "feat: disposable PR head"
fresh_head="$(git -C "$repo" rev-parse HEAD)"

output="$(cd "$repo" && bash "$freshness_checker" "$base_sha" "$fresh_head" 2>&1)"
report "pass" 0 0 "fresh PR head contains current main" "$output"

# Advance main independently, while the PR head stays unchanged.
git -C "$repo" reset -q --hard "$base_sha"
git -C "$repo" commit -q --allow-empty -m "chore: advance trusted main"
advanced_main="$(git -C "$repo" rev-parse HEAD)"
git -C "$repo" push -q origin "$advanced_main:refs/heads/main"

rc=0
output="$(cd "$repo" && bash "$freshness_checker" "$base_sha" "$fresh_head" 2>&1)" || rc=$?
report "fail" 1 "$rc" "main advanced after previous PR check; event base must be stale" "$output"

rc=0
output="$(cd "$repo" && bash "$freshness_checker" "$advanced_main" "$fresh_head" 2>&1)" || rc=$?
report "fail" 1 "$rc" "current main is not an ancestor of outdated PR head" "$output"

# Once the feature incorporates updated main, freshness becomes valid again.
git -C "$repo" reset -q --hard "$advanced_main"
git -C "$repo" commit -q --allow-empty -m "feat: updated PR head"
updated_head="$(git -C "$repo" rev-parse HEAD)"
rc=0
output="$(cd "$repo" && bash "$freshness_checker" "$advanced_main" "$updated_head" 2>&1)" || rc=$?
report "pass" 0 "$rc" "PR updated to current main is accepted" "$output"

rc=0
output="$(cd "$repo" && bash "$freshness_checker" "$advanced_main" "not-a-commit" 2>&1)" || rc=$?
report "error" 2 "$rc" "invalid PR head fails closed even with correct base" "$output"


# Review 6101644663: explicit credit wording and provider identity.
run_case fail "AI generated using Codex credit" \
  "$(printf 'feat: x\n\nAI generated using Codex')"

run_case fail "compound Gemini Flash Preview model credit" \
  "$(printf 'feat: x\n\nGenerated with Gemini 2.5 Flash Preview')"

run_case fail "compound Gemini Pro Preview model credit" \
  "$(printf 'feat: x\n\nGenerated with Gemini 2.5 Pro Preview')"

run_case pass "Gemini model prefix in human name" \
  "$(printf 'feat: x\n\nCo-Authored-By: Gemini 2.5 Flash Preview Patel <patel@example.com>')"

run_case fail "Devin provider bot mailbox" \
  "$(printf 'feat: x\n\nCo-Authored-By: Build Helper <bot@devin.ai>')"

run_case pass "Devin provider human mailbox" \
  "$(printf 'feat: x\n\nCo-Authored-By: Build Helper <build@devin.ai>')"

echo
echo "check_commit_attribution_test: ${pass_count} passed, ${fail_count} failed"

if [ "$fail_count" -ne 0 ]; then
  exit 1
fi

exit 0
