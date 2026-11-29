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
  "devin.ai"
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
automation_qualifier_regex='(assistant|agent|bot|model|system|tool|tooling|automation|cli)'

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
  local name_lc="$1" n identity_base
  for n in "${ai_names[@]}"; do
    if [ "$name_lc" = "$n" ]; then
      return 0
    fi
  done
  # A known AI identity with an automation role or tool qualifier is an AI
  # credit on any mail domain. Match the whole base to an alias or model.
  if [[ "$name_lc" =~ ^(.*[^[:space:]])[[:space:]]+$automation_qualifier_regex$ ]]; then
    identity_base="${BASH_REMATCH[1]}"
    if is_versioned_ai_name "$identity_base"; then
      return 0
    fi
    for n in "${ai_names[@]}"; do
      if [ "$identity_base" = "$n" ]; then
        return 0
      fi
    done
  fi
  is_versioned_ai_name "$name_lc"
}

is_versioned_ai_name() {
  local name_lc="$1" claude_version claude_qualifier openai_reasoning_model
  claude_version='v?[[:digit:]]+(\.[[:digit:]]+)*'
  claude_qualifier='(thinking|extended[[:blank:]]+thinking|preview|latest)'
  # A family can precede or follow the version. Only known suffixes are credits.
  if [[ "$name_lc" =~ ^claude[[:blank:]]+(code|opus|sonnet|haiku)[[:blank:]]+$claude_version([[:blank:]]+$claude_qualifier)?$ ]] ||
     [[ "$name_lc" =~ ^claude[[:blank:]]+$claude_version[[:blank:]]+(opus|sonnet|haiku)([[:blank:]]+$claude_qualifier)?$ ]]; then
    return 0
  fi
  # GPT-4o / GPT-5.6 / GPT-6 are model identities even when their trailer
  # emails are on generic or GitHub noreply domains. Match the WHOLE name;
  # an ordinary human called GPT Johnson is not an AI identity.
  if [[ "$name_lc" =~ ^gpt-[[:digit:]]+[[:alnum:]._-]*([[:blank:]]+(mini|nano|pro|turbo))?$ ]]; then
    return 0
  fi
  openai_reasoning_model='(o1([[:blank:]-]+(mini|preview|pro))?|o3([[:blank:]-]+(mini|pro|deep[[:blank:]-]+research))?|o4[[:blank:]-]+mini([[:blank:]-]+deep[[:blank:]-]+research)?)'
  if [[ "$name_lc" =~ ^(openai[[:blank:]]+)?$openai_reasoning_model$ ]]; then
    return 0
  fi
  # Versioned Gemini models are AI identities, unlike an ordinary human
  # whose first name happens to be Gemini. Only known model suffixes match.
  if [[ "$name_lc" =~ ^(google[[:space:]]+)?gemini[[:space:]]+[[:digit:]]+(\.[[:digit:]]+)?([[:space:]]+(pro|flash|flash-lite|ultra|nano|thinking|exp|preview)([[:space:]]+(preview|latest))?)?$ ]]; then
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

split_markdown_destination() {
  local body="$1" depth=0 index
  local -n after_destination="$2"
  local angle_destination_regex='^<([^<>\\]|\\.)*>(.*)$'

  # Only bare destinations balance parentheses within the destination.
  if [[ "$body" == '<'* ]]; then
    [[ "$body" =~ $angle_destination_regex ]] || return 1
    after_destination="${BASH_REMATCH[2]}"
  else
    for ((index = 0; index < ${#body}; index++)); do
      case "${body:index:1}" in
        '\')
          if [[ "${body:index+1:1}" == [[:punct:]] ]]; then
            index=$((index + 1))
          fi
          ;;
        '(') depth=$((depth + 1)) ;;
        ')')
          ((depth > 0)) || break
          depth=$((depth - 1))
          ;;
        [[:space:]]) break ;;
        [[:cntrl:]]) return 1 ;;
      esac
    done
    ((depth == 0)) || return 1
    after_destination="${body:index}"
  fi
}

split_markdown_link_title() {
  local title="$1" quote title_regex
  local -n after_title="$2"
  case "${title:0:1}" in
    '"'|"'")
      quote="${title:0:1}"
      title_regex="^${quote}([^${quote}\\\\]|\\\\.)*${quote}"
      ;;
    '(') title_regex='^\(([^()\\]|\\.)*\)' ;;
    *) return 1 ;;
  esac
  [[ "$title" =~ $title_regex ]] || return 1
  after_title="${title:${#BASH_REMATCH[0]}}"
}

split_inline_link_destination() {
  local body="$1" destination_tail
  local -n after_inline_destination="$2"
  body="${body#"${body%%[![:space:]]*}"}"
  split_markdown_destination "$body" destination_tail || return 1
  if [[ "$destination_tail" == [[:space:]]* ]]; then
    destination_tail="${destination_tail#"${destination_tail%%[![:space:]]*}"}"
    if [[ "$destination_tail" != ')'* ]]; then
      split_markdown_link_title "$destination_tail" destination_tail || return 1
      destination_tail="${destination_tail#"${destination_tail%%[![:space:]]*}"}"
    fi
  fi

  [[ "$destination_tail" == ')'* ]] || return 1
  after_inline_destination="${destination_tail:1}"
}

is_complete_reference_destination() {
  local target="$1" remainder
  target="${target#"${target%%[![:space:]]*}"}"
  [[ -n "$target" ]] && split_markdown_destination "$target" remainder &&
    [[ "$remainder" != "$target" ]] || return 1
  [[ -z "$remainder" ]] && return 0
  [[ "$remainder" == [[:space:]]* ]] || return 1
  remainder="${remainder#"${remainder%%[![:space:]]*}"}"
  [[ -z "$remainder" ]] ||
    { split_markdown_link_title "$remainder" remainder && [[ "$remainder" != *[![:space:]]* ]]; }
}

normalize_reference_label() {
  to_lower "$1" | sed -E 's/^[[:space:]]+//; s/[[:space:]]+$//; s/[[:space:]]+/ /g'
}

# Read one linked name and return the text after its closing delimiters.
split_markdown_link() {
  local text="$1" tail opening_emphasis closing_emphasis="" label reference index
  local -n label_out="$2" remainder_out="$3"
  local link_start_regex='^[[:space:]]*([*_]*)\[([^][]+)\]\('
  local reference_link_regex='^[[:space:]]*([*_]*)\[([^][]+)\](\[([^][]*)\])?'

  if [[ "$text" =~ $link_start_regex ]]; then
    opening_emphasis="${BASH_REMATCH[1]}"
    label="${BASH_REMATCH[2]}"
    split_inline_link_destination "${text:${#BASH_REMATCH[0]}}" tail || return 1
  elif [[ "$text" =~ $reference_link_regex ]]; then
    opening_emphasis="${BASH_REMATCH[1]}"
    label="${BASH_REMATCH[2]}"
    tail="${text:${#BASH_REMATCH[0]}}"
    reference="$(normalize_reference_label "${BASH_REMATCH[4]:-$label}")"
    [[ -n "$reference" && "${markdown_reference_ids[$reference]:-}" == 1 ]] || return 1
  else
    return 1
  fi

  for ((index = ${#opening_emphasis} - 1; index >= 0; index--)); do
    closing_emphasis+="${opening_emphasis:index:1}"
  done
  [[ "$tail" == "$closing_emphasis"* ]] || return 1
  label_out="$label"
  remainder_out="${tail#"$closing_emphasis"}"
}

# Ignore harmless edge punctuation and Markdown emphasis, code spans, and
# links that wrap the entire identity. Peel these
# wrappers iteratively so **[Claude Code](url)** and [**Claude Code**](url)
# resolve to the same precise identity; never infer AI identity from the URL.
# Preserve human names such as [Claude Dupont](url) and internal underscores.
normalize_credit_name() {
  local name="$1" inner link_remainder
  local code_span_regex='^(`+)([^`]+)(`+)$'
  local double_quoted_name_regex='^"(.+)"$'
  local single_quoted_name_regex="^'(.+)'\$"
  name="$(printf '%s' "$name" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:].!?;,]*$//')"
  while :; do
    if [[ "$name" =~ ^\*\*(.+)\*\*$ ]] ||
       [[ "$name" =~ ^__(.+)__$ ]] ||
       [[ "$name" =~ ^\*(.+)\*$ ]] ||
       [[ "$name" =~ ^_(.+)_$ ]] ||
       [[ "$name" =~ $double_quoted_name_regex || "$name" =~ $single_quoted_name_regex ]]; then
      inner="${BASH_REMATCH[1]}"
    elif [[ "$name" =~ $code_span_regex && "${BASH_REMATCH[1]}" == "${BASH_REMATCH[3]}" ]]; then
      inner="${BASH_REMATCH[2]}"
    elif ! split_markdown_link "$name" inner link_remainder || [[ -n "$link_remainder" ]]; then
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
  local email_lc domain name_context="${3:-}"
  if [[ -n "$2" ]]; then name_context=addressed; fi
  if is_explicit_ai_name "$1" "$name_context"; then
    return 0
  fi

  email_lc="$(to_lower "$2")"
  # GitHub noreply addresses include human accounts. Match the exact bot address.
  case "$email_lc" in
    codex@openai.com|cursoragent@cursor.com|198982749+copilot@users.noreply.github.com) return 0 ;;
  esac
  if [[ "$email_lc" == *"@"* ]]; then
    domain="${email_lc##*@}"
    is_ai_domain "$domain" && is_known_ai_bot_mailbox "$email_lc" && return 0
  fi
  return 1
}

# Match exact AI identities and role labels in a display name.
is_explicit_ai_name() {
  local value_lc
  value_lc="$(to_lower "$(normalize_credit_name "$1")")"
  # A human can have this mononym. The caller still checks its mailbox.
  if [[ "$value_lc" == gemini && ( "${2:-}" == metadata || "${2:-}" == addressed ) ]]; then return 1; fi
  if [[ "${2:-}" == generation && "$value_lc" == claude ]]; then return 0; fi

  # An unambiguous alias, version, or role ends a folded credit. Bare
  # provider names can also be the first part of a wrapped human name.
  if [[ "${2:-}" == complete ]]; then
    case "$value_lc" in
      "claude code"|codex|"openai codex"|chatgpt|"github copilot") return 0 ;;
    esac
    if is_versioned_ai_name "$value_lc"; then
      return 0
    fi
    if [[ ! "$value_lc" =~ [[:blank:]]+$automation_qualifier_regex$ ]]; then
      return 1
    fi
  fi
  if is_ai_name "$value_lc"; then return 0; fi
  if [[ "$value_lc" =~ ^(ai|llm|artificial[[:space:]]+intelligence)([[:space:]]+$automation_qualifier_regex)?$ ]]; then return 0; fi
  return 1
}

without_parenthetical_mailbox_notes() {
  local value="$1"
  # Keep a parenthesized bare address eligible. A parenthetical with prose
  # and a mailbox is a note, and a credited address can follow that note.
  while [[ "$value" =~ $parenthetical_mailbox_note_regex ]]; do
    value="${BASH_REMATCH[1]}${BASH_REMATCH[2]}"
  done
  printf '%s' "$value"
}

split_credit_notes() {
  local suffix="$1" depth=0 index
  local -n after_notes="$2"
  for ((index = 0; index < ${#suffix}; index++)); do
    case "${suffix:index:1}" in
      '(') depth=$((depth + 1)) ;;
      ')')
        ((depth > 0)) || return 1
        depth=$((depth - 1))
        ;;
      '\')
        ((depth > 0)) || break
        if [[ "${suffix:index+1:1}" == [[:punct:]] ]]; then
          index=$((index + 1))
        fi
        ;;
      [[:space:].!?\;,]) ;;
      *) ((depth > 0)) || break ;;
    esac
  done
  ((depth == 0)) || return 1
  after_notes="${suffix:index}"
}

split_credit_mailbox() {
  local value="$1" mode="$2" address remainder
  local -n mailbox_out="$3"
  if [[ "$value" =~ ^$credit_mailbox_regex(.*)$ ]]; then
    address="${BASH_REMATCH[1]}"
    remainder="${BASH_REMATCH[2]}"
  elif [[ "$mode" != complete && "$value" =~ ^$bare_credit_address_regex(.*)$ ]]; then
    address="${BASH_REMATCH[1]}"
    remainder="${BASH_REMATCH[3]}"
  else
    return 1
  fi

  # Bare mailboxes and complete identities permit only notes after the address.
  if [[ -n "$mode" || "$value" != '<'* ]]; then
    split_credit_notes "$remainder" remainder || return 1
    [[ -z "$remainder" ]] || return 1
  fi
  mailbox_out="$address"
}

split_credit_identity() {
  local value remainder name_before_notes notes
  local -n credit_name="$3" credit_email="$4"
  credit_email=""
  if split_markdown_link "$1" credit_name remainder; then
    # Notes may appear before the credited mailbox and may contain addresses.
    split_credit_notes "$remainder" remainder || return 1
    [[ -z "$remainder" ]] || split_credit_mailbox "$remainder" "$2" credit_email || return 1
    return 0
  fi

  value="$(without_parenthetical_mailbox_notes "$1")"
  if [[ "$value" =~ $plain_name_with_notes_regex ]]; then
    name_before_notes="${BASH_REMATCH[1]}"
    notes="${BASH_REMATCH[2]}"
    if split_credit_notes "$notes" remainder; then
      if split_credit_mailbox "$remainder" "$2" credit_email; then
        credit_name="$name_before_notes"
        return 0
      fi
      if [[ -z "$remainder" && ! "$notes" =~ $parenthesized_credit_mailbox_regex ]]; then
        value="$name_before_notes"
      fi
    fi
  fi

  if [[ "$value" =~ $unlinked_credit_mailbox_regex ]]; then
    credit_name="${BASH_REMATCH[1]}"
    split_credit_mailbox "${BASH_REMATCH[2]}" "$2" credit_email
    return
  fi

  credit_name="$value"
  if [[ "$2" != complete && "$value" =~ $unlinked_bare_mailbox_regex ]]; then
    name_before_notes="${BASH_REMATCH[1]}"
    if split_credit_mailbox "${BASH_REMATCH[2]}" "$2" credit_email; then
      credit_name="$name_before_notes"
    fi
  elif [[ -z "$2" && "$value" == *"<"*">"* ]]; then
    # Preserve the first mailbox in an unlinked field with trailing text.
    credit_email="${value#*<}"
    credit_email="${credit_email%%>*}"
    credit_name="${value%%<*}"
  fi
}

is_prohibited_credit_value() {
  local name email
  split_credit_identity "$1" "${2:-}" name email || return 1
  is_prohibited_identity "$name" "$email" "${3:-}"
}

# A list entry is a known AI identity (0), a human identity (1), or an
# incomplete entry (2). Reuse the single-credit parser for links and
# mailboxes so punctuation inside them cannot end a list entry.
classify_credit_list_entry() {
  local name email name_lc
  local name_word="[[:alpha:]][[:alnum:]'’._-]*"
  local display_name_regex="^[[:upper:]][[:alpha:]'’.-]*([[:blank:]]+[[:upper:]][[:alpha:]'’.-]*)*\$"
  local addressed_name_regex="^${name_word}([[:blank:]]+${name_word})*\$"
  local prose_connector_regex='(^|[[:blank:]])(then|by|to|for|from|the|this|these|those)([[:blank:]]|$)'
  split_credit_identity "$1" "$2" name email || return 2
  if is_prohibited_identity "$name" "$email" "${3:-}"; then return 0; fi
  name="$(normalize_credit_name "$name")"
  if [[ -z "$email" ]]; then
    [[ "$name" =~ $display_name_regex ]] && return 1
    return 2
  fi

  # An address permits names in any case. The text before it must still
  # have the form of a name and exclude instructions or sentence fragments.
  name_lc="$(to_lower "$name")"
  [[ "$name" =~ $addressed_name_regex &&
     ! "$name_lc" =~ $mailbox_instruction_regex &&
     ! "$name_lc" =~ $credit_note_heading_regex ]] || return 2
  if [[ "$name" =~ $display_name_regex ||
        ( ! "$name_lc" =~ $prose_connector_regex &&
          ! "$name_lc." =~ $credit_note_sentence_regex ) ]]; then
    return 1
  fi
  return 2
}

# Return 0 for an AI credit, 1 for a complete human list, and 2 for prose
# or an incomplete list. Folding uses the same completeness check.
classify_credit_list() {
  local remaining="$1" mode="$2" context="${3:-}" index separator_length status
  local has_separator=0 has_ai=0
  [[ "$remaining" =~ [,\;]|[[:blank:]](${credit_list_conjunction}|\&|[+])[[:blank:]] ]] || return 2

  for ((index = 1; index < ${#remaining}; index++)); do
    [[ "${remaining:index:1}" == [[:blank:],\;] ]] || continue
    [[ "${remaining:index}" =~ $credit_list_separator_regex ]] || continue
    separator_length="${#BASH_REMATCH[0]}"

    status=0
    classify_credit_list_entry "${remaining:0:index}" "$mode" "$context" || status=$?
    case "$status" in
      0) has_ai=1 ;;
      1) ;;
      *) continue ;;
    esac
    has_separator=1
    remaining="${remaining:index+separator_length}"
    index=0
  done

  # Require a complete list. A recognized name followed by explanatory prose
  # does not turn the prose into attribution.
  ((has_separator)) || return 2
  status=0
  classify_credit_list_entry "$remaining" "$mode" "$context" || status=$?
  if ((status == 1 && has_ai)); then return 0; fi
  return "$status"
}

is_complete_credit_before_continuation() {
  local value="$1" continuation="$2" mode="$3" name email normalized_name
  if [[ ! "$continuation" =~ $credit_prose_continuation_regex ]] &&
     is_explicit_ai_name "$value" complete; then
    return 0
  fi
  if split_credit_identity "$value" "$mode" name email; then
    if [[ -n "$email" ]]; then return 0; fi
    if [[ ! "$continuation" =~ $credit_prose_continuation_regex ]]; then
      normalized_name="$(normalize_credit_name "$name")"
      if [[ "$normalized_name" != "$value" ]] && is_explicit_ai_name "$normalized_name"; then
        return 0
      fi
    fi
  fi
  classify_credit_list "$value" "$mode" "${4:-}"
}

split_blockquote_line() {
  local raw_line="$1" quote_prefix
  local -n content_out="$2" markers_out="$3"
  markers_out=""
  if [[ "$raw_line" =~ $blockquote_prefix_regex ]]; then
    quote_prefix="${BASH_REMATCH[0]}"
    markers_out="${quote_prefix//[^>]/}"
    raw_line="${raw_line:${#quote_prefix}}"
  fi
  content_out="$raw_line"
}

split_markdown_credit_line() {
  local content combined_markers nested_markers
  local -n line_out="$2" quote_out="$3"
  split_blockquote_line "$1" content combined_markers
  # Each consumed list item can introduce another level of quoting.
  while [[ "$content" =~ $task_list_prefix_regex || "$content" =~ $markdown_list_prefix_regex ]]; do
    split_blockquote_line "${content:${#BASH_REMATCH[0]}}" content nested_markers
    combined_markers+="$nested_markers"
  done
  line_out="$content"
  quote_out="$combined_markers"
}

measure_reference_indent() {
  local line="$1" start_column="$2" prefix
  local -n width_out="$3" content_out="$4"
  prefix="${line%%[![:blank:]]*}"
  content_out="${line#"$prefix"}"
  width_out=0
  local index
  for ((index = 0; index < ${#prefix}; index++)); do
    if [[ "${prefix:index:1}" == $'\t' ]]; then
      width_out=$((width_out + 4 - (start_column + width_out) % 4))
    else
      width_out=$((width_out + 1))
    fi
  done
}

consume_reference_container() {
  local required="$1" indent body prefix_width
  local -n remaining="$2" column_ref="$3"
  local quote_regex='^( {0,3})>([[:blank:]]?)'

  measure_reference_indent "$remaining" "$column_ref" indent body
  if ((required > 0)); then
    # A blank line can stay in a list without the item's indentation.
    if [[ -z "$body" ]]; then
      remaining=""
      return 0
    fi
    ((indent >= required)) || return 1
    printf -v remaining '%*s%s' "$((indent - required))" '' "$body"
    column_ref=$((column_ref + required))
    return 0
  fi

  printf -v body '%*s%s' "$indent" '' "$body"
  [[ "$body" =~ $quote_regex ]] || return 1
  prefix_width=$((${#BASH_REMATCH[1]} + 1))
  column_ref=$((column_ref + prefix_width))
  remaining="${body:${#BASH_REMATCH[0]}}"
  if [[ -n "${BASH_REMATCH[2]}" ]]; then
    if [[ "${BASH_REMATCH[2]}" == $'\t' ]]; then
      # The quote marker consumes one column of the tab's padding.
      printf -v remaining '%*s%s' "$((3 - column_ref % 4))" '' "$remaining"
    fi
    column_ref=$((column_ref + 1))
  fi
}

collect_markdown_references() {
  local message="$1" index content column matched depth=0 indent body marker gap
  local fence="" markers target reference next_line next_column next_depth target_index
  local paragraph_open=0 previous_item previous_depth
  local -a reference_lines containers=()
  local definition_regex='^[ ]{0,3}\[([^][]+)\]:[[:blank:]]*(.*)$'
  local fence_regex='^[ ]{0,3}(`{3,}|~{3,})(.*)$'
  local list_item_regex="^( {0,3})$markdown_list_marker_regex([[:blank:]]+|$)"
  local block_boundary_regex='^[ ]{0,3}(#{1,6}([[:blank:]]|$)|((-[[:blank:]]*){3,}|(\*[[:blank:]]*){3,}|(_[[:blank:]]*){3,})$)'
  local setext_underline_regex='^[ ]{0,3}(-+|=+)[[:blank:]]*$'

  [[ "$message" == *']:'* ]] || return 0
  mapfile -t reference_lines <<<"$message"
  for ((index = 0; index < ${#reference_lines[@]}; index++)); do
    content="${reference_lines[index]}"
    column=0
    matched=0
    # Each list contributes its content indent. A zero entry requires one
    # blockquote marker at that point in the container path.
    while ((matched < depth)) && consume_reference_container "${containers[matched]}" content column; do
      matched=$((matched + 1))
    done
    measure_reference_indent "$content" "$column" indent body
    printf -v content '%*s%s' "$indent" '' "$body"

    if [[ -n "$fence" ]]; then
      if ((matched == depth)); then
        # Anything past the fence's own container prefixes is literal code.
        if [[ "$content" =~ $fence_regex ]]; then
          markers="${BASH_REMATCH[1]}"
          if [[ "${markers:0:1}" == "${fence:0:1}" && "${BASH_REMATCH[2]}" != *[![:blank:]]* ]] &&
             ((${#markers} >= ${#fence})); then
            fence=""
          fi
        fi
        continue
      fi
      fence=""
      paragraph_open=0
    fi

    previous_item=0
    previous_depth=$depth
    if ((matched < depth)); then
      previous_item=${containers[matched]}
      depth=$matched
    fi
    while :; do
      if consume_reference_container 0 content column; then
        containers[depth]=0
      elif [[ ! "$content" =~ $block_boundary_regex && "$content" =~ $list_item_regex ]]; then
        marker="${BASH_REMATCH[2]}"
        gap=$((${#BASH_REMATCH[1]} + ${#marker}))
        # Only an ordered list starting with 1 can interrupt a paragraph.
        if ((paragraph_open && !previous_item)) &&
           [[ "$marker" == [0-9]* && "$marker" != '1.' && "$marker" != '1)' ]]; then
          break
        fi
        measure_reference_indent "${content:gap}" "$((column + gap))" indent body
        if ((indent == 0 || indent > 4)); then
          printf -v body '%*s%s' "$((indent > 4 ? indent - 1 : 0))" '' "$body"
          indent=1
        fi
        containers[depth]=$((gap + indent))
        column=$((column + gap + indent))
        content="$body"
      else
        break
      fi
      depth=$((depth + 1))
      paragraph_open=0
      measure_reference_indent "$content" "$column" indent body
      printf -v content '%*s%s' "$indent" '' "$body"
    done

    if [[ "$content" != *[![:blank:]]* || "$content" =~ $block_boundary_regex ]] ||
       { ((paragraph_open && matched == previous_depth)) && [[ "$content" =~ $setext_underline_regex ]]; }; then
      paragraph_open=0
      continue
    fi
    if [[ "$content" =~ $fence_regex ]]; then
      markers="${BASH_REMATCH[1]}"
      if [[ "$markers" == '~'* || "${BASH_REMATCH[2]}" != *'`'* ]]; then
        fence="$markers"
        paragraph_open=0
        continue
      fi
    fi
    # A paragraph can continue without its container prefixes until a new
    # block starts. Keep that context for the next line as well.
    if ((paragraph_open && depth == matched && matched < previous_depth)); then
      depth=$previous_depth
    fi
    [[ "$content" == '    '* ]] && continue

    if ((! paragraph_open)) && [[ "$content" =~ $definition_regex ]]; then
      reference="$(normalize_reference_label "${BASH_REMATCH[1]}")"
      target="${BASH_REMATCH[2]}"
      target_index="$index"
      if [[ "$target" != *[![:blank:]]* ]] && ((index + 1 < ${#reference_lines[@]})); then
        next_line="${reference_lines[index + 1]}"
        next_column=0
        next_depth=0
        while ((next_depth < depth)) &&
              consume_reference_container "${containers[next_depth]}" next_line next_column; do
          next_depth=$((next_depth + 1))
        done
        measure_reference_indent "$next_line" "$next_column" indent body
        printf -v next_line '%*s%s' "$indent" '' "$body"
        # Ordinary text can continue a paragraph without the full container
        # prefix. A new block cannot provide the previous block's destination.
        if ! consume_reference_container 0 next_line next_column &&
           [[ ! "$next_line" =~ $block_boundary_regex && ! "$next_line" =~ $fence_regex &&
              ! "$next_line" =~ $list_item_regex ]]; then
          target="$next_line"
          target_index=$((index + 1))
        fi
      fi
      if [[ -n "$reference" ]] && is_complete_reference_destination "$target"; then
        markdown_reference_ids["$reference"]=1
        index="$target_index"
        continue
      fi
    fi
    paragraph_open=1
  done
}

normalize_wrapped_credit_field() {
  local -n field_line="$1" lower_field_line="$2"
  local key value lower_value colon
  if [[ "$lower_field_line" =~ $wrapped_credit_field_regex &&
        "${BASH_REMATCH[3]}" == "${BASH_REMATCH[6]}" ]]; then
    colon="${BASH_REMATCH[5]}${BASH_REMATCH[7]}"
    [[ "$colon" == *:* && "$colon" != *:*:* ]] || return 0
    key="${BASH_REMATCH[4]}"
    lower_value="${BASH_REMATCH[8]}"
    value="${field_line:${#lower_field_line}-${#lower_value}}"
    field_line="$key: $value"
    lower_field_line="$key: $lower_value"
  fi
}

if ! commit_list="$(git rev-list --reverse "${base_sha}..${head_sha}")"; then
  echo "check_commit_attribution: cannot enumerate commits in the requested range." >&2
  exit 2
fi

found_violation=0
blockquote_prefix_regex='^([[:blank:]]*>[[:blank:]]?)+'
markdown_list_marker_regex='([-+*]|[[:digit:]]{1,9}[.)])'
markdown_list_prefix_regex="^[[:blank:]]*$markdown_list_marker_regex[[:blank:]]+"
task_list_prefix_regex="${markdown_list_prefix_regex}\[[ xX]\][[:blank:]]+"
credit_list_conjunction='[aA][nN][dD]'
credit_list_separator_regex="^([,;][[:blank:]]*(${credit_list_conjunction}[[:blank:]]+)?|[[:blank:]]+(${credit_list_conjunction}|&|[+])[[:blank:]]+)"
credit_list_trailing_separator_regex="([,;]|[[:blank:]](${credit_list_conjunction}|&|[+]))[[:blank:]]*\$"
credit_key_regex='(co-authored-by|signed-off-by|authored-by|contributed-by|assisted-by|generated-by|generated-with|generated-using|co-developed-by|reviewed-by|acked-by|tested-by|reported-by|suggested-by|helped-by|mentored-by|ai-assisted|ai-generated|ai-co-authored-by|ai-contributed-by|model-assisted)'
markdown_key_wrapper_regex='(\*\*|__|\*|_|`+)'
credit_field_regex="^[[:space:]]*(${markdown_list_marker_regex}[[:blank:]]+)?${credit_key_regex}[[:space:]]*:[[:space:]]*(.*)$"
wrapped_credit_field_regex="^[[:space:]]*(${markdown_list_marker_regex}[[:blank:]]+)?${markdown_key_wrapper_regex}${credit_key_regex}([[:blank:]]*:?[[:blank:]]*)${markdown_key_wrapper_regex}([[:blank:]]*:?[[:blank:]]*)(.*)$"
credit_mailbox_regex='<([^<>[:space:]]+@[^<>[:space:]]+)>'
bare_credit_address_regex='([[:alnum:]._%+-]+@[[:alnum:]]([[:alnum:].-]*[[:alnum:]])?)'
unlinked_credit_mailbox_regex="^([^<>]+)(${credit_mailbox_regex}.*)\$"
unlinked_bare_mailbox_regex="^([^<>]*[^<>[:space:]])[[:blank:]]+(${bare_credit_address_regex}.*)\$"
parenthesized_credit_mailbox_regex="^\([[:blank:]]*${credit_mailbox_regex}[[:blank:]]*\)"
plain_name_with_notes_regex='^([^()<>]+)[[:blank:]]+(\(.*)$'
parenthetical_mailbox_note_regex='^(.*[^[:space:]]|)[[:blank:]]+\([^()<>]*[[:alpha:]][^()<>]*<[^<>[:space:]]+@[^<>[:space:]]+>[^()]*\)(.*)$'
mailbox_instruction_regex='(^|[[:blank:][:punct:]])(contact|email|e-mail|message|ask|reach[[:blank:]]+out[[:blank:]]+to|write[[:blank:]]+to)[[:blank:]]+'
declaration_key_regex='^(ai-assisted|ai-generated|model-assisted)$'
negative_declaration_regex='^[[:space:]]*(false|no|0)[[:space:].!?;,]*$'
credit_note_heading_regex='^([[:alpha:]][[:alpha:][:blank:]_-]*:|(additional|further|more)[[:blank:]]+(note|notes|details|context|explanation)([[:blank:][:punct:]]|$)|(see|please[[:blank:]]+(see|refer))[[:blank:]]+)'
credit_sentence_verb_regex='(is|are|was|were|has|have|had|will|would|can|could|should|must|did|does)'
credit_note_sentence_regex="[[:blank:]]+${credit_sentence_verb_regex}[[:blank:]]+.+[.!?][[:blank:]]*\$"
credit_prose_continuation_regex="^${credit_sentence_verb_regex}[[:blank:]]+"
ambiguous_short_model_regex='^[[:blank:]]*[oO][13][[:blank:]]*$'
bare_ai_credit_regex='^[^[:alnum:]]*ai[[:space:]-]*assisted[[:space:]:-]*$'
ai_development_credit_regex='^[^[:alnum:]]*ai[[:space:]-]*assisted[[:space:]:-]+development[[:space:].!]*$'
free_form_credit_regex='^[^[:alnum:]]*(generated[[:space:]]+(with|by|using)|assisted[[:space:]]+by|ai[[:space:]-]*assisted([[:space:]]+(with|by|using))?|ai[[:space:]-]*generated[[:space:]]+(with|by|using)|model[[:space:]-]*assisted[[:space:]]+by)([[:space:]:-]+|$)'
generation_credit_prefix_regex='^(generated[[:blank:]]|ai[[:blank:]-]*(assisted|generated)([[:blank:]]|$)|model[[:blank:]-]*assisted[[:blank:]])'
generation_credit_field_regex='^generated-(by|with|using)$'
claude_family_continuation_regex='^(code|sonnet|opus|haiku)[[:blank:]]'
declare -A markdown_reference_ids=()

if [ -n "$commit_list" ]; then
  while IFS= read -r sha; do
    [ -z "$sha" ] && continue

    if ! message="$(git show -s --format=%B "$sha")"; then
      echo "check_commit_attribution: cannot read message for ${sha}." >&2
      exit 2
    fi
    markdown_reference_ids=()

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
    if is_prohibited_identity "${identity_parts[0]}" "${identity_parts[1]}" metadata; then
      found_violation=1
      echo "PROHIBITED AI AUTHOR: commit ${sha}"
    fi
    if is_prohibited_identity "${identity_parts[2]}" "${identity_parts[3]}" metadata; then
      found_violation=1
      echo "PROHIBITED AI COMMITTER: commit ${sha}"
    fi

    # Preserve terminal trailer line breaks before applying the same note
    # boundaries used for credit lines elsewhere in the message.
    if ! trailers="$(printf '%s\n' "$message" | git interpret-trailers --only-trailers --only-input)"; then
      echo "check_commit_attribution: error: git interpret-trailers failed for commit ${sha}." >&2
      exit 2
    fi

    collect_markdown_references "$message"

    # Check the raw message as well as Git's normalized trailer fields.
    mapfile -t message_lines <<<"$message"$'\n\n'"$trailers"
    for ((line_index = 0; line_index < ${#message_lines[@]}; line_index++)); do
      split_markdown_credit_line "${message_lines[line_index]}" line quote_markers
      lc_line="$(to_lower "$line")"
      normalize_wrapped_credit_field line lc_line
      full_key=""
      credit_context=""
      if [[ "$lc_line" =~ $credit_field_regex ]]; then
        full_key="${BASH_REMATCH[3]}"
        full_value="${line:${#lc_line}-${#BASH_REMATCH[4]}}"
      elif [[ "$lc_line" =~ $bare_ai_credit_regex || "$lc_line" =~ $ai_development_credit_regex ]]; then
        found_violation=1
        echo "PROHIBITED AI ATTRIBUTION: commit ${sha} (credit in commit message)"
        continue
      elif [[ "$lc_line" =~ $free_form_credit_regex ]]; then
        full_value="${line:${#BASH_REMATCH[0]}}"
        if [[ "${BASH_REMATCH[1]}" =~ $generation_credit_prefix_regex ]]; then credit_context=generation; fi
      else
        continue
      fi
      credit_mode=complete
      if [[ -n "$full_key" ]]; then credit_mode=structured_complete; fi
      if [[ "$full_key" =~ $generation_credit_field_regex ]]; then credit_context=generation; fi

      # A completed negative declaration has no continuation value.
      while [[ ! "$full_key" =~ $declaration_key_regex || ! "${full_value,,}" =~ $negative_declaration_regex ]] &&
            ((line_index + 1 < ${#message_lines[@]})); do
        split_blockquote_line "${message_lines[line_index + 1]}" next_line next_quote_markers
        [[ "$quote_markers" == "$next_quote_markers" ]] || break
        if [[ ! "$next_line" =~ ^[[:blank:]]+([^[:space:]].*)$ ]]; then
          break
        fi
        continuation_text="${BASH_REMATCH[1]}"
        continuation="$(to_lower "$continuation_text")"
        normalize_wrapped_credit_field continuation_text continuation
        if [[ "$continuation" =~ ^$markdown_list_marker_regex([[:blank:]]|$) ||
              "$continuation" =~ $credit_field_regex ||
              "$continuation" =~ $bare_ai_credit_regex ||
              "$continuation" =~ $ai_development_credit_regex ||
              "$continuation" =~ $free_form_credit_regex ||
              "$continuation" =~ $credit_note_heading_regex ]]; then
          break
        fi
        # A sentence may start by completing a wrapped Claude model name.
        if [[ "$continuation_text" =~ $credit_note_sentence_regex ]] &&
           [[ "$credit_context" != generation || "${full_value,,}" != claude ||
              ! "$continuation" =~ $claude_family_continuation_regex ]]; then
          break
        fi
        continuation_has_mailbox=0
        if [[ "$continuation" == *"<"*">"* ]]; then
          continuation_mailbox_prefix="${continuation%%<*}"
          continuation_has_mailbox=1
        elif [[ "$credit_mode" == structured_complete && "$continuation" =~ $bare_credit_address_regex ]]; then
          continuation_mailbox_prefix="${continuation%%"${BASH_REMATCH[1]}"*}"
          continuation_has_mailbox=1
        fi
        if ((continuation_has_mailbox)) && [[ "$continuation_mailbox_prefix" =~ $mailbox_instruction_regex ]]; then
          break
        fi
        list_status=2
        if [[ "$full_value" =~ $credit_list_trailing_separator_regex ||
              "$continuation_text" =~ $credit_list_separator_regex ||
              " $continuation_text" =~ $credit_list_separator_regex ]]; then
          candidate_credit_list="$full_value $continuation_text"
          if [[ "$candidate_credit_list" =~ $credit_list_trailing_separator_regex ]]; then
            # Validate the completed entries while preserving the next separator.
            candidate_credit_list="${candidate_credit_list:0:${#candidate_credit_list}-${#BASH_REMATCH[0]}}"
          fi
          list_status=0
          classify_credit_list "$candidate_credit_list" "$credit_mode" "$credit_context" || list_status=$?
        fi
        if ((list_status == 2)) &&
           is_complete_credit_before_continuation "$full_value" "$continuation" "$credit_mode" "$credit_context"; then
          # Short o-series names can also begin a folded human name. Give a
          # plausible continuation with a human mailbox a chance to complete it.
          if ((! continuation_has_mailbox)) || [[ ! "$full_value" =~ $ambiguous_short_model_regex ]]; then
            break
          fi
          folded_status=0
          classify_credit_list_entry "$full_value $continuation_text" "$credit_mode" "$credit_context" || folded_status=$?
          ((folded_status == 1)) || break
        fi
        # A continuation with a mailbox must complete a name/address pair.
        # Contact instructions belong to the note, even when the address is last.
        if ((list_status == 2 && continuation_has_mailbox)); then
          if ! split_credit_identity "$full_value $continuation_text" "$credit_mode" continued_name continued_email ||
             [[ -z "$continued_email" ]]; then
            break
          fi
        fi
        full_value+=" $continuation_text"
        line_index=$((line_index + 1))
      done

      if [[ "$full_key" =~ $declaration_key_regex && "${full_value,,}" =~ $negative_declaration_regex ]]; then
        continue
      fi
      case "$full_key" in
        ai-assisted|ai-generated|ai-co-authored-by|ai-contributed-by|model-assisted)
          ;;
        "")
          # Require complete identities for free-form credits.
          # Prose such as "Generated with Claude Code is the removed footer" stays valid.
          is_prohibited_credit_value "$full_value" complete "$credit_context" ||
            classify_credit_list "$full_value" "$credit_mode" "$credit_context" || continue
          ;;
        *)
          is_prohibited_credit_value "$full_value" "" "$credit_context" ||
            classify_credit_list "$full_value" "$credit_mode" "$credit_context" || continue
          ;;
      esac
      found_violation=1
      echo "PROHIBITED AI ATTRIBUTION: commit ${sha} (credit in commit message)"
    done
  done <<<"$commit_list"
fi

if [ "$found_violation" -eq 0 ]; then
  echo "check_commit_attribution: no prohibited AI attribution found in ${base_sha}..${head_sha}."
  exit 0
fi

echo "check_commit_attribution: prohibited AI attribution detected in ${base_sha}..${head_sha}."
exit 1
