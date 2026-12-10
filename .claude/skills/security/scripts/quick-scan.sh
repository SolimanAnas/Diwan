#!/usr/bin/env bash
# Read-only first pass over a git repository. Every hit is a LEAD to verify, not a finding.
# Usage: bash quick-scan.sh [repo-dir]
# Scans tracked files only (git ls-files), so build output and node_modules are skipped.
set -u
cd "${1:-.}" || exit 1
git rev-parse --is-inside-work-tree >/dev/null 2>&1 || { echo "Not a git repository"; exit 1; }

SRC_RE='\.(ts|tsx|js|jsx|mjs|cjs|vue|svelte|html|py|rb|php|go)$'
EXCLUDE_RE='(^|/)(node_modules|vendor|dist|build|out|\.next|coverage)/|\.min\.(js|mjs)$|pnpm-lock|package-lock|yarn\.lock'

files() { git ls-files | grep -E "$SRC_RE" | grep -vE "$EXCLUDE_RE"; }
section() { printf '\n== %s\n' "$1"; }
scan() { # $1 = label, $2 = extended regex
  section "$1"
  files | tr '\n' '\0' | xargs -0 grep -nIE "$2" 2>/dev/null | grep -vE '\.(test|spec)\.' | head -40
}

scan "HTML injection sinks (trace each source)" \
  'innerHTML|outerHTML|insertAdjacentHTML|document\.write|dangerouslySetInnerHTML|v-html|\|\s*safe\b'
scan "Code / command execution" \
  '\beval\(|new Function\(|child_process|execSync\(|(^|[^.A-Za-z_])exec\(|os\.system\(|shell=True'
scan "Raw SQL (check that only constants reach these)" \
  'sql\.raw\(|unsafe\(|\.query\(`[^`]*\$\{|\.execute\(f"|execute\("[^"]*"\s*%|\+\s*"\s*(WHERE|AND|OR)\b'
scan "Redirects built from input (validate next/returnTo)" \
  'redirect\(|location\.(href|assign|replace)|router\.(push|replace)\(|[?&](next|returnTo|redirect|callbackUrl)='
scan "Executable code from CDNs (needs SRI or vendoring)" \
  '(src|href|import)[^\n]*https://(cdn\.|unpkg\.com|cdnjs\.|ajax\.googleapis|code\.jquery|esm\.sh|jspm)'
scan "Secrets-shaped strings" \
  'sk-[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{30,}|xox[bp]-[A-Za-z0-9-]+|BEGIN [A-Z ]*PRIVATE KEY|service_role|SUPABASE_SERVICE'
scan "Non-constant-time secret comparisons (check context)" \
  '(secret|token|signature|authorization)[^=\n]{0,40}(===|==|!==)'
scan "Client IP from headers (only trust platform-set headers)" \
  'x-forwarded-for|x-real-ip|cf-connecting-ip|x-vercel-forwarded-for|remote_addr'
scan "Debug / unsafe flags" \
  'debug\s*=\s*True|FLASK_DEBUG|app\.run\(.*debug|user-scalable\s*=\s*no|maximum-scale\s*=\s*1'
section "Console logging shipped to users (CLI scripts excluded)"
files | grep -vE '(^|/)scripts/' | tr '\n' '\0' | xargs -0 grep -nIE 'console\.(log|debug)\(' 2>/dev/null \
  | grep -vE '\.(test|spec)\.' | head -40

section "Workflows without a top-level permissions block"
for wf in $(git ls-files '.github/workflows/*.yml' '.github/workflows/*.yaml' 2>/dev/null); do
  grep -qE '^permissions:' "$wf" || echo "$wf"
done
section "pull_request_target usage"
git ls-files '.github/workflows/*' | xargs grep -n 'pull_request_target' 2>/dev/null

section "Tracked files that should never be committed"
git ls-files | grep -E '(^|/)\.env($|\.)|\.db$|\.sqlite3?$|\.pem$|\.key$|(^|/)instance/|\.mcp\.json$' \
  | grep -v '\.env\.example$'

section "Largest tracked files (KB)"
git ls-files -z | xargs -0 du -k 2>/dev/null | sort -rn | head -8

section "Security headers / CSP configured?"
git ls-files | grep -vE "$EXCLUDE_RE" | xargs grep -lIE 'Content-Security-Policy|X-Frame-Options|frame-ancestors' 2>/dev/null | head -10

printf '\nDone. Verify each lead before calling it a finding (see references/checklist.md).\n'
