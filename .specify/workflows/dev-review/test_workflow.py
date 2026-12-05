"""Local Claude development workflow: validation and offline execution."""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

from specify_cli.workflows.engine import WorkflowDefinition, validate_workflow


ROOT = Path(__file__).resolve().parents[2]
PACKAGE = ROOT / "workflows/dev-review"
COLLECT = ROOT / ".specify/extensions/review-gate/scripts/bash/collect-diff.sh"


def _git(project: Path, *args: str) -> str:
    result = subprocess.run(
        ["git", *args], cwd=project, check=True, capture_output=True, text=True
    )
    return result.stdout.strip()


def _project(tmp_path: Path) -> tuple[Path, dict[str, str]]:
    project = tmp_path / "project"
    project.mkdir()
    _git(project, "init", "-q", "-b", "master")
    _git(project, "config", "user.name", "Workflow Test")
    _git(project, "config", "user.email", "workflow@example.test")
    (project / ".gitignore").write_text(".specify/\n.claude/\n.agents/\nspecs/\n.review-attempts\n", encoding="utf-8")
    _git(project, "add", ".gitignore")
    _git(project, "commit", "-qm", "base")
    _git(project, "switch", "-qc", "feat/011-progress")

    shutil.copytree(PACKAGE, project / "workflows/dev-review")
    feature = project / "specs/011-progress"
    feature.mkdir(parents=True)
    for name in ("spec.md", "plan.md"):
        (feature / name).write_text("# Feature\n", encoding="utf-8")
    (feature / "tasks.md").write_text("- [ ] T001 Build feature\n", encoding="utf-8")
    for root in (".claude/skills", ".agents/skills"):
        for skill in ("speckit-implement", "speckit-review-gate-review"):
            target = project / root / skill / "SKILL.md"
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text("---\nname: " + skill + "\n---\n", encoding="utf-8")
    collector = project / ".specify/extensions/review-gate/scripts/bash/collect-diff.sh"
    collector.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(COLLECT, collector)
    collector.chmod(0o755)

    fakebin = tmp_path / "bin"
    fakebin.mkdir()
    claude = fakebin / "claude"
    claude.write_text(
        "#!/usr/bin/env python3\n"
        "import os, pathlib, sys\n"
        "root=pathlib.Path.cwd()\n"
        "feature=pathlib.Path(os.environ['SPECIFY_FEATURE_DIRECTORY'])\n"
        "prompt=sys.argv[-1]\n"
        "if '/speckit-review-gate-review' in prompt:\n"
        "    attempts=root/'.review-attempts'\n"
        "    number=int(attempts.read_text())+1 if attempts.exists() else 1\n"
        "    attempts.write_text(str(number))\n"
        "    status='BLOCKED' if number == 1 else 'PASS'\n"
        "    (feature/'review-gate-report.md').write_text("
        "'# Review\\n\\n## Blocking findings\\n'"
        "+('src/feature.txt:1 fix issue\\n' if number == 1 else 'None\\n')"
        "+'\\nGATE: '+status+'\\n')\n"
        "else:\n"
        "    source=root/'src/feature.txt'\n"
        "    source.parent.mkdir(parents=True, exist_ok=True)\n"
        "    source.write_text((source.read_text() if source.exists() else '')+'change\\n')\n"
        "    (feature/'tasks.md').write_text('- [x] T001 Build feature\\n')\n",
        encoding="utf-8",
    )
    claude.chmod(0o755)
    codex = fakebin / "codex"
    shutil.copy2(claude, codex)
    codex.chmod(0o755)
    env = {**os.environ, "PATH": str(fakebin) + os.pathsep + os.environ["PATH"]}
    return project, env


def test_dev_review_definition_is_valid() -> None:
    definition = WorkflowDefinition.from_yaml(PACKAGE / "workflow.yml")
    assert validate_workflow(definition) == []


def test_preflight_rejects_existing_changes(tmp_path: Path) -> None:
    project, env = _project(tmp_path)
    script = project / "workflows/dev-review/scripts/run.sh"
    env.update(FEATURE="011-progress", BASE_REF="master", SPECKIT_WORKFLOW_DIR=str(script.parent.parent))
    clean = subprocess.run(["bash", str(script), "preflight"], cwd=project, env=env, capture_output=True, text=True)
    assert clean.returncode == 0, clean.stderr
    (project / "unrelated.txt").write_text("do not mix changes\n", encoding="utf-8")
    dirty = subprocess.run(["bash", str(script), "preflight"], cwd=project, env=env, capture_output=True, text=True)
    assert dirty.returncode != 0
    assert "pre-existing changes" in dirty.stderr


@pytest.mark.parametrize("agent", ["claude", "codex"])
def test_workflow_retries_blocked_review_until_pass(tmp_path: Path, agent: str) -> None:
    project, env = _project(tmp_path)
    workflow = project / "workflows/dev-review/workflow.yml"
    result = subprocess.run(
        [sys.executable, "-c", "from specify_cli import main; main()", "workflow", "run", str(workflow),
         "-i", "feature=011-progress", "-i", "base=master", "-i", f"agent={agent}", "--json"],
        cwd=project, env=env, capture_output=True, text=True, timeout=90,
    )
    assert result.returncode == 0, result.stdout + result.stderr
    outcome = json.loads(result.stdout)
    assert outcome["status"] == "completed"
    assert (project / ".review-attempts").read_text() == "2"
    report = project / "specs/011-progress/review-gate-report.md"
    assert report.read_text().strip().endswith("GATE: PASS")
    assert _git(project, "rev-list", "--count", "master..HEAD") == "2"
    commits = _git(project, "log", "-2", "--format=%B")
    name = "Claude Code" if agent == "claude" else "Codex"
    assert commits.count(f"Assisted-by: {name} (model: unknown, autonomous)") == 2
