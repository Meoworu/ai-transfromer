#!/usr/bin/env bash
set -euo pipefail

action="${1:-}"
feature="${FEATURE:-}"
base="${BASE_REF:-origin/master}"
run_id="${RUN_ID:-}"
agent="${AGENT:-claude}"

die() { printf '%s\n' "dev-review: $*" >&2; exit 1; }

[[ "$feature" =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ ]] || die 'feature must be a directory name under specs/'
[[ "$agent" == claude || "$agent" == codex ]] || die 'agent must be claude or codex'
feature_dir="specs/$feature"
report="$feature_dir/review-gate-report.md"

run_agent() {
  local prompt="$1" log="$2"
  if [[ "$agent" == codex ]]; then
    codex exec --approve-for-me -- "$prompt" >"$log" 2>&1
  else
    claude -p --dangerously-skip-permissions -- "$prompt" >"$log" 2>&1
  fi
}

case "$action" in
  preflight)
    git rev-parse --is-inside-work-tree >/dev/null 2>&1 || die 'not a Git repository'
    [[ "$(git rev-parse --show-toplevel)" == "$PWD" ]] || die 'run from the project root'
    branch="$(git branch --show-current)"
    [[ -n "$branch" && "$branch" != main && "$branch" != master ]] || die 'switch to a feature branch first'
    git rev-parse --verify "${base}^{commit}" >/dev/null 2>&1 || die "base ref not found: $base"
    for file in spec.md plan.md tasks.md; do
      [[ -s "$feature_dir/$file" ]] || die "missing $feature_dir/$file"
    done
    if [[ "$agent" == codex ]]; then
      skill_root=.agents/skills
    else
      skill_root=.claude/skills
    fi
    [[ -f "$skill_root/speckit-implement/SKILL.md" ]] || die "$agent implement skill is not installed"
    [[ -f "$skill_root/speckit-review-gate-review/SKILL.md" ]] || die "$agent review-gate skill is not installed"
    [[ -x .specify/extensions/review-gate/scripts/bash/collect-diff.sh ]] || die 'review-gate extension is not installed'
    command -v "$agent" >/dev/null 2>&1 || die "$agent command not found"
    python3 - "$SPECKIT_WORKFLOW_DIR" <<'PY'
import os, subprocess, sys
from pathlib import Path
root = Path.cwd()
package = Path(sys.argv[1]).resolve()
status = subprocess.check_output(
    ['git', 'status', '--porcelain', '-z', '--untracked-files=all']
).split(b'\0')
dirty = []
i = 0
while i < len(status):
    entry = status[i]
    i += 1
    if not entry:
        continue
    path = entry[3:].decode('utf-8', 'replace')
    if entry[:1] in (b'R', b'C') or entry[1:2] in (b'R', b'C'):
        i += 1
    target = (root / path).resolve()
    if target != package and package not in target.parents:
        dirty.append(path)
if dirty:
    raise SystemExit('dev-review: worktree has pre-existing changes: ' + ', '.join(dirty[:8]))
PY
    printf 'Ready: %s (%s)\n' "$feature_dir" "$branch"
    ;;
  implement)
    [[ -n "$run_id" ]] || die 'missing run ID'
    state=".specify/workflows/runs/$run_id"
    mkdir -p "$state"
    export SPECIFY_FEATURE_DIRECTORY="$PWD/$feature_dir"
    if [[ -s "$state/blocked-review.md" ]]; then
      prompt="/speckit-implement 修复 ${state}/blocked-review.md 中的全部阻断项。依据 ${feature_dir}/spec.md、plan.md、tasks.md，完成验证并更新任务状态。不要提交、推送或运行可选 Review Hook；工作流会单独提交并复审。"
    else
      prompt="/speckit-implement 按 ${feature_dir}/spec.md、plan.md、tasks.md 完成这个需求。只改需求范围内的文件，完成必要验证并更新任务状态。不要提交、推送或运行可选 Review Hook；工作流会单独提交并审查。"
    fi
    printf '%s implementing %s; log: %s/implement.log\n' "$agent" "$feature" "$state"
    if ! run_agent "$prompt" "$state/implement.log"; then
      tail -n 20 "$state/implement.log" >&2 || true
      die "$agent implementation failed; see $state/implement.log"
    fi
    ;;
  commit)
    [[ -s "$feature_dir/tasks.md" ]] || die 'tasks.md is missing'
    if grep -q '^\- \[ \]' "$feature_dir/tasks.md"; then
      die "unfinished tasks remain in $feature_dir/tasks.md"
    fi
    python3 - <<'PY'
import subprocess
paths = set(subprocess.check_output(
    ['git', 'diff', '--name-only', '-z', 'HEAD']).split(b'\0'))
paths.update(subprocess.check_output(
    ['git', 'ls-files', '--others', '--exclude-standard', '-z']).split(b'\0'))
for path in sorted(paths - {b''}):
    parts = path.split(b'/')
    if any(part.startswith(b'.env') for part in parts) or (
        len(parts) >= 3 and parts[0] == b'specs' and parts[2] == b'materials'
    ) or path.startswith(b'.specify/workflows/runs/'):
        raise SystemExit('dev-review: private file requires manual handling: ' + repr(path))
PY
    git add -A
    git diff --cached --quiet && die 'Claude produced no changes to review'
    if [[ "$agent" == codex ]]; then
      trailer='Assisted-by: Codex (model: unknown, autonomous)'
    else
      trailer='Assisted-by: Claude Code (model: unknown, autonomous)'
    fi
    git commit -m "feat: implement $feature" -m "$trailer"
    ;;
  review)
    [[ -n "$run_id" ]] || die 'missing run ID'
    state=".specify/workflows/runs/$run_id"
    mkdir -p "$state"
    [[ ! -L "$report" ]] || die 'review report must not be a symlink'
    if [[ -f "$report" ]]; then
      mv "$report" "$state/review-before-$(date +%s)-$$.md"
    fi
    .specify/extensions/review-gate/scripts/bash/collect-diff.sh --json --base "$base" >"$state/review-scope.json"
    python3 - "$state/review-scope.json" <<'PY'
import json, sys
scope = json.load(open(sys.argv[1], encoding='utf-8'))
if not scope.get('changed_files'):
    raise SystemExit('dev-review: no committed changes to review')
PY
    git rev-parse HEAD >"$state/review-head"
    export SPECIFY_FEATURE_DIRECTORY="$PWD/$feature_dir"
    export REVIEW_GATE_BASE="$base"
    prompt="/speckit-review-gate-review 使用 embedded 审查，基准为 ${base}。只审查本分支相对基准的提交，不修改代码、不提交、不推送、不使用 override。报告必须写到 ${report}，末行严格为 GATE: PASS 或 GATE: BLOCKED。"
    printf '%s reviewing %s; log: %s/review.log\n' "$agent" "$feature" "$state"
    if ! run_agent "$prompt" "$state/review.log"; then
      tail -n 20 "$state/review.log" >&2 || true
      die "$agent review failed; see $state/review.log"
    fi
    ;;
  verdict)
    [[ -n "$run_id" ]] || die 'missing run ID'
    state=".specify/workflows/runs/$run_id"
    [[ -f "$report" && ! -L "$report" ]] || die "missing review report: $report"
    [[ "$(git rev-parse HEAD)" == "$(cat "$state/review-head")" ]] || die 'commit changed during review'
    git diff --quiet && git diff --cached --quiet || die 'review modified tracked files'
    python3 - "$report" "$state/blocked-review.md" <<'PY'
import json, sys
from pathlib import Path
report = Path(sys.argv[1])
content = report.read_text(encoding='utf-8').strip()
footer = content.splitlines()[-1].strip() if content else ''
if footer not in ('GATE: PASS', 'GATE: BLOCKED'):
    raise SystemExit('dev-review: report must end with GATE: PASS or GATE: BLOCKED')
status = footer.removeprefix('GATE: ')
if status == 'BLOCKED':
    Path(sys.argv[2]).write_text(content + '\n', encoding='utf-8')
print(json.dumps({'status': status, 'report': str(report)}))
PY
    ;;
  require-pass)
    [[ "${STATUS:-}" == PASS ]] || die "review still BLOCKED after 10 rounds; see $report"
    printf 'Review PASS: %s\n' "$report"
    ;;
  *) die 'usage: run.sh preflight|implement|commit|review|verdict|require-pass' ;;
esac
