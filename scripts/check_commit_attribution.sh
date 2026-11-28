#!/usr/bin/env bash
# Check Git author and committer metadata and explicit AI credits in every
# commit in base..head. Exit 0 when clean, 1 for a detected violation and
# 2 for an invalid invocation or Git inspection failure.

set -euo pipefail

if [ "$#" -ne 2 ]; then
  echo "Usage: $0 <base-ref> <head-ref>" >&2
  exit 2
fi

if ! base_sha="$(git rev-parse --verify --end-of-options "$1^{commit}" 2>/dev/null)" ||
   ! head_sha="$(git rev-parse --verify --end-of-options "$2^{commit}" 2>/dev/null)"; then
  echo "check_commit_attribution: base and head must resolve to commits." >&2
  exit 2
fi

# Known AI provider email domains (checked as an exact domain or subdomain match).
ai_domains=(
  "anthropic.com"
  "openai.com"
  "x.ai"
  "deepseek.com"
  "cursor.com"
)

# Known AI display identities (checked as an exact, case-insensitive match on
# the name field). A bare Claude can be a human first name.
ai_names=(
  "anthropic"
  "codex"
  "openai"
  "openai codex"
  "claude code"
  "claude sonnet"
  "claude opus"
  "claude haiku"
  "chatgpt"
  "copilot"
  "github copilot"
  "copilot-swe-agent"
  "copilot-swe-agent[bot]"
  "gemini"
  "google gemini"
  "grok"
  "deepseek"
  "cursor"
  "cursor agent"
  "devin ai"
  "ai agent"
)

to_lower() {
  printf '%s' "$1" | tr '[:upper:]' '[:lower:]'
}

is_ai_domain() {
  local domain_lc="$1" d
  for d in "${ai_domains[@]}"; do
    if [ "$domain_lc" = "$d" ] || [[ "$domain_lc" == *".$d" ]]; then
      return 0
    fi
  done
  return 1
}

is_ai_name() {
  local name_lc="$1" n role_base
  for n in "${ai_names[@]}"; do
    if [ "$name_lc" = "$n" ]; then
      return 0
    fi
  done
  # Any exact known AI model/provider display identity with an explicit
  # automation role is a bot credit even on a generic mail domain. Match the
  # WHOLE base against the curated list, not broad vendor-name substrings:
  # Anthropic Bot / OpenAI Assistant fail; Claude Dupont still passes.
  if [[ "$name_lc" =~ ^(.+)[[:space:]]+(bot|assistant|agent|model|automation)$ ]]; then
    role_base="${BASH_REMATCH[1]}"
    for n in "${ai_names[@]}"; do
      if [ "$role_base" = "$n" ]; then
        return 0
      fi
    done
  fi
  # Detect versioned model names without blocking humans named Claude Dupont.
  if [[ "$name_lc" =~ ^claude[[:space:]]+(code|opus|sonnet|haiku)([[:space:]].*)?$ ]] ||
     [[ "$name_lc" =~ ^claude[[:space:]]+[[:digit:]]+(\.[[:digit:]]+)?[[:space:]]+(opus|sonnet|haiku)([[:space:]].*)?$ ]]; then
    return 0
  fi
  # GPT-4o / GPT-5.6 / GPT-6 are model identities even when their trailer
  # emails are on generic or GitHub noreply domains. Match the WHOLE name;
  # an ordinary human called GPT Johnson is not an AI identity.
  if [[ "$name_lc" =~ ^gpt-[[:digit:]]+[[:alnum:]._-]*$ ]]; then
    return 0
  fi
  # Versioned Gemini models are AI identities, unlike an ordinary human
  # whose first name happens to be Gemini. Only known model suffixes match.
  if [[ "$name_lc" =~ ^(google[[:space:]]+)?gemini[[:space:]]+[[:digit:]]+(\.[[:digit:]]+)?([[:space:]]+(pro|flash|flash-lite|ultra|nano|thinking|exp|preview))?$ ]]; then
    return 0
  fi
  return 1
}

# An AI-vendor employer domain alone does not prove a human co-author is a
# bot. Use explicit AI display identities or a known automation mailbox on a
# provider domain; preserve Jane Developer <jane@openai.com>, for example.
is_known_ai_bot_mailbox() {
  local address_lc="$1" mailbox
  mailbox="${address_lc%@*}"
  [[ "$mailbox" =~ (^|[.+_-])(noreply|no-reply|bot|automation|automated|assistant|agent|model)([.+_-]|$) ]]
}

# Ignore harmless edge punctuation, balanced whole-identity Markdown
# emphasis, and Markdown links whose label is the entire identity. Peel these
# wrappers iteratively so **[Claude Code](url)** and [**Claude Code**](url)
# resolve to the same precise identity; never infer AI identity from the URL.
# Preserve human names such as [Claude Dupont](url) and internal underscores.
normalize_credit_name() {
  local name="$1" inner markdown_regex
  markdown_regex='^\[([^][]+)\]\(.+\)$'
  name="$(printf '%s' "$name" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:].!?;,]*$//')"
  while :; do
    if [[ "$name" =~ ^\*\*(.+)\*\*$ ]] ||
       [[ "$name" =~ ^__(.+)__$ ]] ||
       [[ "$name" =~ ^\*(.+)\*$ ]] ||
       [[ "$name" =~ ^_(.+)_$ ]]; then
      inner="${BASH_REMATCH[1]}"
    elif [[ "$name" =~ $markdown_regex ]]; then
      inner="${BASH_REMATCH[1]}"
    else
      break
    fi
    name="$(printf '%s' "$inner" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:].!?;,]*$//')"
  done
  printf '%s' "$name"
}
# Identical, precise attribution classification for human-readable credits
# and actual Git author/committer metadata. A vendor employment domain alone
# is not an AI identity; a known bot mailbox at that domain is.
is_prohibited_identity() {
  local person_name="$1" email_lc domain
  person_name="$(normalize_credit_name "$person_name")"
  if [ -n "$person_name" ] && is_ai_name "$(to_lower "$person_name")"; then
    return 0
  fi

  email_lc="$(to_lower "$2")"
  # GitHub noreply addresses include human accounts. Match the exact bot address.
  case "$email_lc" in
    cursoragent@cursor.com|198982749+copilot@users.noreply.github.com) return 0 ;;
  esac
  if [[ "$email_lc" == *"@"* ]]; then
    domain="${email_lc##*@}"
    is_ai_domain "$domain" && is_known_ai_bot_mailbox "$email_lc" && return 0
  fi
  return 1
}

# Match exact AI identities and role labels in a credit name.
is_explicit_ai_credit_value() {
  local value_lc markdown_regex
  value_lc="$(to_lower "$(normalize_credit_name "$1")")"
  if is_ai_name "$value_lc"; then return 0; fi
  if [[ "$value_lc" =~ ^(ai|llm|artificial[[:space:]]+intelligence)([[:space:]]+(assistant|agent|bot|model|system|tool|tooling))?$ ]]; then return 0; fi
  markdown_regex='^\[([^][]+)\]\([^)]+\)$'
  if [[ "$value_lc" =~ $markdown_regex ]]; then
    local model_name="${BASH_REMATCH[1]}"
    if is_ai_name "$(normalize_credit_name "$model_name")"; then return 0; fi
  fi
  return 1
}

is_explicit_ai_trailer_name() {
  local key="$1" name="$2"
  case "$key" in
    co-authored-by|assisted-by|generated-by|generated-with) is_explicit_ai_credit_value "$name" ;;
    *) return 1 ;;
  esac
}

if ! commit_list="$(git rev-list --reverse "${base_sha}..${head_sha}")"; then
  echo "check_commit_attribution: cannot enumerate commits in the requested range." >&2
  exit 2
fi

found_violation=0
credit_field_regex='^[[:space:]]*(co-authored-by|signed-off-by|authored-by|contributed-by|assisted-by|generated-by|generated-with|ai-assisted|ai-generated|ai-co-authored-by|ai-contributed-by|model-assisted)[[:space:]]*:[[:space:]]*(.*)$'
bare_ai_credit_regex='^[^[:alnum:]]*ai[[:space:]-]*assisted[[:space:]:-]*$'
ai_development_credit_regex='^[^[:alnum:]]*ai[[:space:]-]*assisted[[:space:]:-]+development[[:space:].!]*$'
free_form_credit_regex='^[^[:alnum:]]*(generated[[:space:]]+(with|by)|assisted[[:space:]]+by|ai[[:space:]-]*assisted([[:space:]]+with)?)[[:space:]:-]+'

if [ -n "$commit_list" ]; then
  while IFS= read -r sha; do
    [ -z "$sha" ] && continue

    if ! message="$(git show -s --format=%B "$sha")"; then
      echo "check_commit_attribution: cannot read message for ${sha}." >&2
      exit 2
    fi

    # Inspect the actual author AND committer. GitHub preserves identities
    # separately from commit bodies; message-only scanning is bypassable.
    # A final marker preserves an empty committer email through command substitution.
    if ! identity_lines="$(git show -s --format='%an%n%ae%n%cn%n%ce%nEND' "$sha")"; then
      echo "check_commit_attribution: error: cannot inspect commit identities for ${sha}." >&2
      exit 2
    fi
    mapfile -t identity_parts <<<"$identity_lines"
    if [[ "${#identity_parts[@]}" -ne 5 || "${identity_parts[4]}" != END ]]; then
      echo "check_commit_attribution: error: unexpected commit identity format for ${sha}." >&2
      exit 2
    fi
    if is_prohibited_identity "${identity_parts[0]}" "${identity_parts[1]}"; then
      found_violation=1
      echo "PROHIBITED AI AUTHOR: commit ${sha}"
    fi
    if is_prohibited_identity "${identity_parts[2]}" "${identity_parts[3]}"; then
      found_violation=1
      echo "PROHIBITED AI COMMITTER: commit ${sha}"
    fi

    # Trailer parsing must fail CLOSED: a genuine `git interpret-trailers`
    # failure is a technical error (exit 2), never silently treated as "no
    # trailers found". An empty (but successful) parse is the normal case
    # for a commit with no trailers at all and is not an error.
    set +e
    trailers="$(printf '%s\n' "$message" | git interpret-trailers --parse)"
    trailer_rc=$?
    set -e

    if [ "$trailer_rc" -ne 0 ]; then
      echo "check_commit_attribution: error: git interpret-trailers failed for commit ${sha} (exit ${trailer_rc})." >&2
      exit 2
    fi

    # Parsed co-author/signature identities are checked precisely. Free-form
    # self-credit footers are checked separately below.

    while IFS= read -r trailer_line; do
      [ -z "$trailer_line" ] && continue

      key="${trailer_line%%:*}"
      value="${trailer_line#*:}"
      value="$(printf '%s' "$value" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')"
      key_lc="$(to_lower "$key")"

      case "$key_lc" in
        ai-assisted|ai-generated|ai-co-authored-by|ai-contributed-by|model-assisted)
          found_violation=1
          echo "PROHIBITED AI ATTRIBUTION: commit ${sha} (${key_lc} trailer)"
          continue
          ;;
        co-authored-by|signed-off-by|authored-by|contributed-by|assisted-by|generated-by|generated-with)
          ;;
        *) continue ;;
      esac

      name="$value"
      email=""
      if [[ "$value" == *"<"*">"* ]]; then
        email="${value##*<}"
        email="${email%%>*}"
        name="${value%%<*}"
        name="$(printf '%s' "$name" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')"
      fi

      violation=0
      reason=""
      if is_prohibited_identity "$name" "$email"; then
        violation=1
        reason="prohibited AI identity or known AI automation mailbox"
      fi

      if [ "$violation" -eq 0 ] && is_explicit_ai_trailer_name "$key_lc" "$name"; then
        violation=1
        reason="AI self-credit trailer"
      fi

      if [ "$violation" -eq 1 ]; then
        found_violation=1
        echo "PROHIBITED AI ATTRIBUTION: commit ${sha} (${key_lc}: ${reason})"
      fi
    done <<<"$trailers"

    # Git interpret-trailers only parses a terminal trailer block. Check
    # credit fields and free-form credits throughout the message as well.
    mapfile -t message_lines <<<"$message"
    for ((line_index = 0; line_index < ${#message_lines[@]}; line_index++)); do
      lc_line="$(to_lower "${message_lines[line_index]}")"
      if [[ "$lc_line" =~ $credit_field_regex ]]; then
        full_key="${BASH_REMATCH[1]}"
        full_value="${BASH_REMATCH[2]}"
        case "$full_key" in
          ai-assisted|ai-generated|ai-co-authored-by|ai-contributed-by|model-assisted)
            found_violation=1
            echo "PROHIBITED AI ATTRIBUTION: commit ${sha} (credit in commit message)"
            continue ;;
        esac

        # A continuation is indented, nonblank, and part of this field.
        while ((line_index + 1 < ${#message_lines[@]})); do
          next_line="${message_lines[line_index + 1]}"
          if [[ ! "$next_line" =~ ^[[:blank:]]+([^[:space:]].*)$ ]]; then
            break
          fi
          continuation="$(to_lower "${BASH_REMATCH[1]}")"
          if [[ "$continuation" =~ $credit_field_regex ||
                "$continuation" =~ $bare_ai_credit_regex ||
                "$continuation" =~ $ai_development_credit_regex ||
                "$continuation" =~ $free_form_credit_regex ]]; then
            break
          fi
          full_value+=" $continuation"
          line_index=$((line_index + 1))
        done

        full_name="$full_value"
        full_email=""
        if [[ "$full_value" == *"<"*">"* ]]; then
          full_email="${full_value##*<}"
          full_email="${full_email%%>*}"
          full_name="${full_value%%<*}"
          full_name="$(printf '%s' "$full_name" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')"
        fi

        if is_prohibited_identity "$full_name" "$full_email" ||
           is_explicit_ai_trailer_name "$full_key" "$full_name"; then
          found_violation=1
          echo "PROHIBITED AI ATTRIBUTION: commit ${sha} (credit in commit message)"
        fi
        continue
      fi

      # A bare AI-assisted credit is explicit even without a delimiter.
      # Also retain the short, previously rejected "AI-assisted development"
      # footer, but do not reject feature descriptions that continue as prose.
      if [[ "$lc_line" =~ $bare_ai_credit_regex || "$lc_line" =~ $ai_development_credit_regex ]]; then
        found_violation=1
        echo "PROHIBITED AI ATTRIBUTION: commit ${sha} (credit in commit message)"
        continue
      fi

      # The textual credit prefix alone is not enough: the remainder must
      # identify an AI agent/model or known bot mailbox. "AI-assisted
      # transaction import still requires ..." is normal feature prose.
      if [[ ! "$lc_line" =~ $free_form_credit_regex ]]; then
        continue
      fi
      credit_text="${lc_line:${#BASH_REMATCH[0]}}"
      credit_is_ai=0

      # Credits containing a structured person <email> must follow the same
      # precise classification as Git trailers. A first name "Claude" or
      # employer domain "@openai.com" by itself must not reject a human.
      human_credit_regex='^[[:space:]]*([^<>]+)[[:space:]]*<([^<>[:space:]]+@[^<>[:space:]]+)>[[:space:].!?;,]*$'
      if [[ "$credit_text" =~ $human_credit_regex ]]; then
        credit_name="$(printf '%s' "${BASH_REMATCH[1]}" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')"
        credit_email="${BASH_REMATCH[2]}"
        if is_prohibited_identity "$credit_name" "$credit_email"; then
          credit_is_ai=1
        fi
      elif is_explicit_ai_credit_value "$credit_text"; then
        # Plain provider/model credits or Markdown-linked bot banners.
        credit_is_ai=1
      fi

      if [ "$credit_is_ai" -eq 1 ]; then
        found_violation=1
        echo "PROHIBITED AI ATTRIBUTION: commit ${sha} (credit in commit message)"
      fi
    done
  done <<<"$commit_list"
fi

if [ "$found_violation" -eq 0 ]; then
  echo "check_commit_attribution: no prohibited AI attribution found in ${base_sha}..${head_sha}."
  exit 0
fi

echo "check_commit_attribution: prohibited AI attribution detected in ${base_sha}..${head_sha}."
exit 1
