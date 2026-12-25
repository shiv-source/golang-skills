"""Claude Code settings checks."""

from __future__ import annotations

import json
from pathlib import Path

from .models import Finding

SETTINGS_TOP_LEVEL_KEYS = frozenset({"env"})
SETTINGS_ENV = {
    "CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS": "1",
    "CLAUDE_CODE_ENABLE_TODO_TOOLS": "1",
}


def check_settings(root: Path) -> list[Finding]:
    rel = ".claude/settings.json"
    path = root / rel
    if not path.is_file():
        return [Finding(rel, "settings", "missing")]
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return [Finding(rel, "settings", f"invalid JSON: {exc}")]
    if not isinstance(data, dict):
        return [Finding(rel, "settings", "must be a JSON object")]
    findings: list[Finding] = []
    extra_top = sorted(set(data) - SETTINGS_TOP_LEVEL_KEYS)
    if extra_top:
        findings.append(
            Finding(
                rel,
                "settings",
                f"unexpected top-level keys: {', '.join(extra_top)}",
            )
        )
    env = data.get("env")
    if not isinstance(env, dict):
        findings.append(Finding(rel, "settings", "must contain an env object"))
        return findings
    extra_env = sorted(set(env) - set(SETTINGS_ENV))
    if extra_env:
        findings.append(
            Finding(rel, "settings", f"unexpected env keys: {', '.join(extra_env)}")
        )
    for key, expected in SETTINGS_ENV.items():
        if env.get(key) != expected:
            findings.append(Finding(rel, "settings", f"env.{key} must be {expected!r}"))
    return findings
