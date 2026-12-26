"""Structural contract checks for core, package, and migration skills."""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path

from .links import _headings as _link_headings
from .models import Finding
from .syntax import _iter_fences, _non_code_lines

SKILL_REL = ("skills", "golang", "SKILL.md")
GUIDE_PREFIX = ("skills", "golang", "guides")

HUB_HEADINGS = (
    "## Read this when",
    "## Hard rules",
    "## Route this topic",
    "## Related references",
    "## Sources",
)
CHECKLIST = "## Checklist"
VERIFY = "## Verify"
BAD_TO_GOOD = "## Bad to good"
COMMON_MISTAKES = "## Common mistakes"
BEFORE_AND_AFTER = "## Before and after"
RELATED = "## Related references"
SOURCES = "## Sources"

READ_THIS_WHEN = "## Read this when"
HARD_RULES = "## Hard rules"
VERSION_POLICY = "## Version policy"
PROJECT_CHECK = "## Project check"
ROUTE_TASK = "## Route the task"
WORKFLOW = "## Workflow"
RED_FLAGS = "## Red flags"
ROUTE_THIS_HOP = "## Route this hop"

PACKAGE_SKILL_PREFIX = (
    VERSION_POLICY,
    PROJECT_CHECK,
    ROUTE_TASK,
    HARD_RULES,
)
PACKAGE_SKILL_SUFFIX = (WORKFLOW, VERIFY, RED_FLAGS, SOURCES)
PACKAGE_TOP_HEADING_RE = re.compile(r"^## Top .+ mistakes to avoid$")
PACKAGE_EXAMPLE_HEADINGS = {"golang-cobra": COMMON_MISTAKES}
DEFAULT_PACKAGE_EXAMPLE = BAD_TO_GOOD

@dataclass(frozen=True)
class MigrationSkillConfig:
    name: str
    hop_regex: re.Pattern[str]
    hop_route_regex: re.Pattern[str]
    hop_template: str
    hop_kind: str
    adjacent_step: int
    required_leaves: tuple[str, ...]
    target_stack: str

    def canonical_hop(self, source: int, destination: int) -> str:
        return self.hop_template.format(source=source, destination=destination)

    def required_hop_files(self) -> tuple[str, ...]:
        return ("index.md", "coverage.md", "checklist.md", *self.required_leaves)


MIGRATION_CONFIGS: dict[str, MigrationSkillConfig] = {
    "golang-migration": MigrationSkillConfig(
        name="golang-migration",
        hop_regex=re.compile(
            r"^go-1\.(?P<source>\d+)-to-1\.(?P<destination>\d+)$"
        ),
        hop_route_regex=re.compile(
            r"^hops/(?P<hop>go-1\.(?P<source>\d+)-to-1\.(?P<destination>\d+))/index\.md$"
        ),
        hop_template="go-1.{source}-to-1.{destination}",
        hop_kind="Go minor",
        adjacent_step=1,
        required_leaves=(
            "language-and-compiler.md",
            "runtime-and-platform.md",
            "standard-library.md",
            "toolchain-and-modules.md",
            "security-and-compatibility.md",
            "deprecations-and-removals.md",
        ),
        target_stack="Go 1.27.x (hop destinations go1.26.12, go1.27.5)",
    ),
    "golang-echo-migration": MigrationSkillConfig(
        name="golang-echo-migration",
        hop_regex=re.compile(
            r"^echo-v(?P<source>\d+)-to-v(?P<destination>\d+)$"
        ),
        hop_route_regex=re.compile(
            r"^hops/(?P<hop>echo-v(?P<source>\d+)-to-v(?P<destination>\d+))/index\.md$"
        ),
        hop_template="echo-v{source}-to-v{destination}",
        hop_kind="Echo major",
        adjacent_step=1,
        required_leaves=(
            "module-routing-and-context.md",
            "requests-and-binding.md",
            "responses-errors-and-templates.md",
            "middleware-security-and-trust.md",
            "server-operations-and-testing.md",
            "deprecations-and-removals.md",
        ),
        target_stack="Go 1.27.x + Echo v5.5.0",
    ),
}
MIGRATION_SKILL_NAMES = frozenset(MIGRATION_CONFIGS)
MIGRATION_SKILL_HEADINGS = (
    VERSION_POLICY,
    PROJECT_CHECK,
    ROUTE_TASK,
    HARD_RULES,
    VERIFY,
    RED_FLAGS,
    SOURCES,
)
MIGRATION_HOP_INDEX_HEADINGS = (
    READ_THIS_WHEN,
    HARD_RULES,
    ROUTE_THIS_HOP,
    RELATED,
    SOURCES,
)

# Owners from references/skill-authoring.md. Keep this list synchronized with
# that contract; tests assert the documented required/allowed set still pass.
BAD_TO_GOOD_REQUIRED = frozenset(
    {
        "auth-and-sessions/sessions-and-csrf.md",
        "concurrency/goroutines-and-channels.md",
        "context/context.md",
        "errors/errors.md",
        "http-operations/client-and-transport.md",
        "os-and-files/file-io-and-atomicity.md",
        "safety/type-and-reflection.md",
        "security/trust-boundaries.md",
        "streaming-and-realtime/sse.md",
    }
)
BAD_TO_GOOD_ALLOWED = BAD_TO_GOOD_REQUIRED | frozenset(
    {
        "configuration/typed-config.md",
        "data-json-io/data-json-io.md",
        "http-services/requests-and-responses.md",
        "observability/logging-and-correlation.md",
        "testing/table-and-helpers.md",
    }
)

BACKTICK_LINK_RE = re.compile(r"`([^`\s]+\.md)(#[^`\s]+)?`")
MD_LINK_RE = re.compile(r"\]\(([^)\s]+\.md)(?:#[^)\s]+)?\)")
SKILL_ROUTE_RE = re.compile(r"`([a-z0-9-]+\.md)`")
SKIP_PREFIXES = ("http://", "https://", "mailto:", "tel:", "data:", "/")


def _relative(path: Path, root: Path) -> Path | None:
    try:
        return path.resolve().relative_to(root.resolve())
    except ValueError:
        return None


def _guide_relative(path: Path, root: Path) -> Path | None:
    rel = _relative(path, root)
    if rel is None or rel.suffix != ".md" or rel.parts[:3] != GUIDE_PREFIX:
        return None
    return rel


def _non_code(text: str) -> list[tuple[int, str]]:
    return list(_non_code_lines(text))


def _headings(lines: list[tuple[int, str]]) -> list[tuple[int, str]]:
    return [(number, line.strip()) for number, line in lines if line.startswith("## ")]


def _section(lines: list[tuple[int, str]], title: str) -> list[tuple[int, str]]:
    result: list[tuple[int, str]] = []
    inside = False
    for number, line in lines:
        if line.startswith("## "):
            if inside:
                break
            inside = line.strip() == title
            continue
        if inside:
            result.append((number, line))
    return result


def _section_start(headings: list[tuple[int, str]], title: str) -> int | None:
    for number, heading in headings:
        if heading == title:
            return number
    return None


def _target_paths(section_lines: list[tuple[int, str]]) -> list[tuple[int, str]]:
    targets: list[tuple[int, str]] = []
    seen: set[str] = set()
    for number, line in section_lines:
        for match in BACKTICK_LINK_RE.finditer(line):
            target = match.group(1) + (match.group(2) or "")
            if target not in seen:
                seen.add(target)
                targets.append((number, target))
        for match in MD_LINK_RE.finditer(line):
            target = match.group(1)
            if target.startswith(SKIP_PREFIXES) or target in seen:
                continue
            seen.add(target)
            targets.append((number, target))
    return targets


def _check_resolved_target(
    path: Path, number: int, target: str, rule: str
) -> Finding | None:
    if target.startswith(SKIP_PREFIXES) or "<" in target or ">" in target:
        return None
    file_part, _, anchor = target.partition("#")
    if not file_part or file_part.startswith("skills/"):
        return None
    destination = (path.parent / file_part).resolve()
    if not destination.exists():
        return Finding(path, number, rule, f"missing target: {target}")
    if anchor and destination.suffix == ".md":
        try:
            headings = _link_headings(destination)
        except OSError:
            return None
        if anchor not in headings:
            return Finding(path, number, rule, f"missing heading anchor: {target}")
    return None


def _check_version(
    path: Path,
    lines: list[tuple[int, str]],
    headings: list[tuple[int, str]],
    *,
    catalog: bool,
) -> list[Finding]:
    read_line = _section_start(headings, "## Read this when")
    if read_line is None:
        return []
    hard_line = _section_start(headings, "## Hard rules")
    version_lines = [
        number
        for number, line in lines
        if line.startswith("**Version:**") and number > read_line
    ]
    if catalog:
        valid = bool(version_lines)
    else:
        valid = bool(version_lines) and (
            hard_line is None or version_lines[0] < hard_line
        )
    if valid:
        return []
    return [
        Finding(
            path,
            read_line,
            "guide-version",
            "missing **Version:** line between Read this when and Hard rules",
        )
    ]


def _standard_heading_findings(
    path: Path, headings: list[tuple[int, str]]
) -> list[Finding]:
    titles = [heading for _, heading in headings]
    if len(titles) < 4:
        return [
            Finding(
                path,
                headings[0][0] if headings else 1,
                "guide-heading-order",
                "guide is missing required standard headings",
            )
        ]
    if titles[:2] != ["## Read this when", "## Hard rules"] or titles[-2:] != [
        RELATED,
        SOURCES,
    ]:
        return [
            Finding(
                path,
                headings[0][0],
                "guide-heading-order",
                "standard guide must start with Read this when/Hard rules and end with Related references/Sources",
            )
        ]
    relevant = headings[:-2]
    if not relevant or relevant[-1][1] not in (CHECKLIST, VERIFY):
        return [
            Finding(
                path,
                headings[0][0],
                "guide-heading-order",
                "standard guide must end with ## Checklist or ## Verify before Related references",
            )
        ]
    tail_length = 1
    if (
        relevant[-1][1] == VERIFY
        and len(relevant) >= 2
        and relevant[-2][1] == CHECKLIST
    ):
        tail_length = 2
    bad_to_good = [number for number, title in relevant if title == BAD_TO_GOOD]
    if len(bad_to_good) > 1:
        return [
            Finding(
                path,
                bad_to_good[1],
                "guide-heading-order",
                "multiple ## Bad to good sections are not allowed",
            )
        ]
    if bad_to_good:
        expected_line = relevant[-tail_length - 1][0] if len(relevant) > tail_length else None
        if expected_line != bad_to_good[0]:
            return [
                Finding(
                    path,
                    bad_to_good[0],
                    "guide-heading-order",
                    "## Bad to good must appear immediately before Checklist/Verify",
                )
            ]
    return []


def _hub_route_findings(
    path: Path,
    lines: list[tuple[int, str]],
    headings: list[tuple[int, str]],
    siblings: list[Path],
) -> list[Finding]:
    if _section_start(headings, "## Route this topic") is None:
        return [
            Finding(
                path,
                headings[0][0] if headings else 1,
                "guide-heading-order",
                "hub is missing ## Route this topic",
            )
        ]
    findings: list[Finding] = []
    section = _section(lines, "## Route this topic")
    rows: list[tuple[int, str]] = []
    for number, line in section:
        if not line.lstrip().startswith("|"):
            continue
        cells = [cell.strip() for cell in line.strip().strip("|").split("|")]
        if not cells or all(
            re.fullmatch(r":?-{3,}:?", cell) for cell in cells if cell
        ):
            continue
        rows.append((number, line))
    targets: list[tuple[int, str]] = []
    for number, line in rows:
        row_targets: set[str] = set()
        for match in MD_LINK_RE.finditer(line):
            target = match.group(1)
            if not target.startswith(SKIP_PREFIXES):
                row_targets.add(target)
        for match in BACKTICK_LINK_RE.finditer(line):
            target = match.group(1)
            if not target.startswith(SKIP_PREFIXES):
                row_targets.add(target)
        for target in sorted(row_targets):
            targets.append((number, target))
    sibling_names = {sibling.name for sibling in siblings}
    by_name: dict[str, list[int]] = {}
    for number, target in targets:
        name = Path(target.split("#", 1)[0]).name
        by_name.setdefault(name, []).append(number)
    for sibling in sorted(siblings, key=lambda item: item.name):
        occurrences = by_name.get(sibling.name, [])
        if not occurrences:
            findings.append(
                Finding(
                    path,
                    _section_start(headings, "## Route this topic") or 1,
                    "hub-route",
                    f"missing route for sibling: {sibling.name}",
                )
            )
        elif len(occurrences) > 1:
            findings.append(
                Finding(
                    path,
                    occurrences[1],
                    "hub-route",
                    f"duplicate route for sibling: {sibling.name}",
                )
            )
    for name, occurrences in sorted(by_name.items()):
        if name not in sibling_names:
            findings.append(
                Finding(
                    path,
                    occurrences[0],
                    "hub-route",
                    f"route target is not a sibling guide: {name}",
                )
            )
    return findings


def _related_reference_findings(
    path: Path, lines: list[tuple[int, str]], headings: list[tuple[int, str]]
) -> list[Finding]:
    start = _section_start(headings, RELATED)
    if start is None:
        return []
    section = _section(lines, RELATED)
    targets = _target_paths(section)
    if not 1 <= len(targets) <= 2:
        return [
            Finding(
                path,
                start,
                "related-references",
                f"expected 1-2 relative references, found {len(targets)}",
            )
        ]
    return []


def _backtick_link_findings(
    path: Path, lines: list[tuple[int, str]]
) -> list[Finding]:
    findings: list[Finding] = []
    for number, line in lines:
        for match in BACKTICK_LINK_RE.finditer(line):
            target = match.group(1) + (match.group(2) or "")
            finding = _check_resolved_target(path, number, target, "backtick-link")
            if finding is not None:
                findings.append(finding)
    return findings


def check_guide_file(path: Path, text: str, root: Path) -> list[Finding]:
    """Check one guide's heading, routing, reference, and example contract."""
    rel = _guide_relative(path, root)
    if rel is None or len(rel.parts) != 5:
        return []
    lines = _non_code(text)
    headings = _headings(lines)
    titles = [heading for _, heading in headings]
    topic = rel.parts[3]
    is_entry = path.name == f"{topic}.md"
    siblings = sorted(
        (item for item in path.parent.glob("*.md") if item.name != path.name),
        key=lambda item: item.name,
    )
    is_hub = is_entry and bool(siblings)
    is_catalog = topic == "popular-libraries" and not is_entry

    findings: list[Finding] = []
    findings.extend(_check_version(path, lines, headings, catalog=is_catalog))

    if is_hub:
        if tuple(titles) != HUB_HEADINGS:
            findings.append(
                Finding(
                    path,
                    headings[0][0] if headings else 1,
                    "guide-heading-order",
                    "hub headings must be: " + ", ".join(HUB_HEADINGS),
                )
            )
        findings.extend(_hub_route_findings(path, lines, headings, siblings))
    elif is_catalog:
        if (
            not titles
            or titles[0] != "## Read this when"
            or titles[-2:] != [RELATED, SOURCES]
            or BAD_TO_GOOD in titles
        ):
            findings.append(
                Finding(
                    path,
                    headings[0][0] if headings else 1,
                    "guide-heading-order",
                    "catalog guide must start with Read this when and end with Related references/Sources",
                )
            )
    else:
        findings.extend(_standard_heading_findings(path, headings))

    findings.extend(_related_reference_findings(path, lines, headings))
    findings.extend(_backtick_link_findings(path, lines))

    guide_rel = "/".join(rel.parts[3:])
    has_bad_to_good = BAD_TO_GOOD in titles
    bad_to_good_line = _section_start(headings, BAD_TO_GOOD) or 1
    if is_hub or is_catalog:
        if has_bad_to_good:
            findings.append(
                Finding(
                    path,
                    bad_to_good_line,
                    "bad-to-good",
                    f"## Bad to good is not allowed in hubs or catalogs: {guide_rel}",
                )
            )
    elif guide_rel in BAD_TO_GOOD_REQUIRED and not has_bad_to_good:
        findings.append(
            Finding(
                path,
                1,
                "bad-to-good",
                f"missing required ## Bad to good: {guide_rel}",
            )
        )
    elif has_bad_to_good and guide_rel not in BAD_TO_GOOD_ALLOWED:
        findings.append(
            Finding(
                path,
                bad_to_good_line,
                "bad-to-good",
                f"## Bad to good is not allowed here: {guide_rel}",
            )
        )
    return findings


def check_skill_routes(path: Path, text: str, root: Path) -> list[Finding]:
    """Check the golang SKILL route table and guide directory layout."""
    guides = root / "skills" / "golang" / "guides"
    if not guides.is_dir():
        return []
    findings: list[Finding] = []
    entry_names: set[str] = set()
    for child in sorted(guides.iterdir()):
        if child.is_dir():
            entry = child / f"{child.name}.md"
            if entry.is_file():
                entry_names.add(entry.name)
            else:
                findings.append(
                    Finding(
                        path,
                        1,
                        "skill-route",
                        f"missing entry file for guide topic: {child.name}.md",
                    )
                )
        elif child.suffix == ".md":
            findings.append(
                Finding(
                    path,
                    1,
                    "guide-layout",
                    f"guide file must live under a topic directory: {child.name}",
                )
            )
    lines = _non_code(text)
    headings = _headings(lines)
    start = _section_start(headings, "## Route the task")
    if start is None:
        findings.append(
            Finding(path, 1, "skill-route", "missing ## Route the task section")
        )
        return findings
    routes: dict[str, list[int]] = {}
    for number, line in _section(lines, "## Route the task"):
        if not line.lstrip().startswith("|"):
            continue
        for target in SKILL_ROUTE_RE.findall(line):
            routes.setdefault(target, []).append(number)
    for entry in sorted(entry_names):
        occurrences = routes.get(entry, [])
        if not occurrences:
            findings.append(
                Finding(path, start, "skill-route", f"missing route for {entry}")
            )
        elif len(occurrences) > 1:
            findings.append(
                Finding(
                    path,
                    occurrences[1],
                    "skill-route",
                    f"duplicate route for {entry}",
                )
            )
    for target, occurrences in sorted(routes.items()):
        if target not in entry_names:
            findings.append(
                Finding(
                    path,
                    occurrences[0],
                    "skill-route",
                    f"stale route for {target}",
                )
            )
    return findings


def check_golang_structure(path: Path, text: str, root: Path) -> list[Finding]:
    """Dispatch structural checks for the golang SKILL and its guides."""
    rel = _relative(path, root)
    if rel is None:
        return []
    if rel.parts == SKILL_REL:
        return check_skill_routes(path, text, root)
    if rel.parts[:3] == GUIDE_PREFIX:
        if len(rel.parts) != 5 or rel.suffix != ".md":
            return [
                Finding(
                    path,
                    1,
                    "guide-layout",
                    "guide files must live at guides/<topic>/<file>.md",
                )
            ]
        return check_guide_file(path, text, root)
    return []


def _table_route_targets(
    section_lines: list[tuple[int, str]],
) -> list[tuple[int, str]]:
    targets: list[tuple[int, str]] = []
    for number, line in section_lines:
        if not line.lstrip().startswith("|"):
            continue
        cells = [cell.strip() for cell in line.strip().strip("|").split("|")]
        if cells and all(
            re.fullmatch(r":?-{3,}:?", cell) for cell in cells if cell
        ):
            continue
        row_targets: set[str] = set()
        for match in MD_LINK_RE.finditer(line):
            target = match.group(1)
            if not target.startswith(SKIP_PREFIXES):
                row_targets.add(target)
        for match in BACKTICK_LINK_RE.finditer(line):
            target = match.group(1)
            if not target.startswith(SKIP_PREFIXES):
                row_targets.add(target)
        for target in sorted(row_targets):
            targets.append((number, target))
    return targets


def _clean_route_target(target: str) -> str:
    value = target.split("#", 1)[0]
    while value.startswith("./"):
        value = value[2:]
    return value


def _package_route_target(target: str) -> str:
    value = _clean_route_target(target)
    if value.startswith("references/"):
        value = value[len("references/") :]
    return value


def _section_go_fence_count(
    text: str, heading_line: int, next_heading_line: int | None
) -> int:
    count = 0
    for start_line, language, _body, _previous in _iter_fences(text):
        if start_line <= heading_line:
            continue
        if next_heading_line is not None and start_line >= next_heading_line:
            break
        if language == "go":
            count += 1
    return count


def _related_reference_resolution_findings(
    path: Path, lines: list[tuple[int, str]], headings: list[tuple[int, str]]
) -> list[Finding]:
    if _section_start(headings, RELATED) is None:
        return []
    findings: list[Finding] = []
    for number, target in _target_paths(_section(lines, RELATED)):
        finding = _check_resolved_target(path, number, target, "related-references")
        if finding is not None:
            findings.append(finding)
    return findings


def _package_example_heading(skill_name: str) -> str:
    return PACKAGE_EXAMPLE_HEADINGS.get(skill_name, DEFAULT_PACKAGE_EXAMPLE)


def _package_skill_heading_findings(
    path: Path, headings: list[tuple[int, str]]
) -> list[Finding]:
    titles = [heading for _, heading in headings]
    expected = [
        *PACKAGE_SKILL_PREFIX,
        "## Top <package> mistakes to avoid",
        *PACKAGE_SKILL_SUFFIX,
    ]
    valid = (
        len(titles) == len(expected)
        and list(titles[: len(PACKAGE_SKILL_PREFIX)]) == list(PACKAGE_SKILL_PREFIX)
        and PACKAGE_TOP_HEADING_RE.match(titles[len(PACKAGE_SKILL_PREFIX)])
        is not None
        and list(titles[len(PACKAGE_SKILL_PREFIX) + 1 :])
        == list(PACKAGE_SKILL_SUFFIX)
    )
    if valid:
        return []
    message = "package SKILL.md headings must be: " + ", ".join(expected)
    if RELATED in titles:
        message += " (no ## Related references)"
    return [
        Finding(path, headings[0][0] if headings else 1, "package-heading-order", message)
    ]


def _package_reference_heading_findings(
    path: Path,
    headings: list[tuple[int, str]],
    example_heading: str,
    forbidden_heading: str,
) -> list[Finding]:
    titles = [heading for _, heading in headings]
    problems: list[str] = []
    if len(titles) < 7:
        problems.append("missing required package reference headings")
    else:
        if titles[:2] != [READ_THIS_WHEN, HARD_RULES]:
            problems.append("must start with Read this when and Hard rules")
        if titles[-2:] != [RELATED, SOURCES]:
            problems.append("must end with Related references and Sources")
        if titles[-3] not in (CHECKLIST, VERIFY):
            problems.append(
                "must end with Checklist or Verify before Related references"
            )
        if titles[-4] != example_heading:
            problems.append(
                f"must place {example_heading} immediately before Checklist/Verify"
            )
        if sum(title in (CHECKLIST, VERIFY) for title in titles) != 1:
            problems.append("must have exactly one Checklist or Verify heading")
        if titles.count(example_heading) != 1:
            problems.append(f"exactly one {example_heading} heading is required")
    if forbidden_heading in titles:
        problems.append(f"{forbidden_heading} is not allowed in this package reference")
    if not problems:
        return []
    return [
        Finding(
            path,
            headings[0][0] if headings else 1,
            "package-heading-order",
            "; ".join(problems),
        )
    ]


def _package_example_findings(
    path: Path,
    text: str,
    lines: list[tuple[int, str]],
    headings: list[tuple[int, str]],
    example_heading: str,
) -> list[Finding]:
    titles = [heading for _, heading in headings]
    if example_heading not in titles:
        return [
            Finding(
                path,
                headings[0][0] if headings else 1,
                "package-example",
                f"missing {example_heading} section",
            )
        ]
    start = _section_start(headings, example_heading) or 1
    if example_heading == BAD_TO_GOOD:
        next_line = next((number for number, _ in headings if number > start), None)
        if _section_go_fence_count(text, start, next_line) < 2:
            return [
                Finding(
                    path,
                    start,
                    "package-example",
                    "## Bad to good requires paired Go examples (at least two go fences)",
                )
            ]
    elif not any(line.strip() for _, line in _section(lines, example_heading)):
        return [
            Finding(
                path,
                start,
                "package-example",
                f"{example_heading} section must not be empty",
            )
        ]
    return []


def _package_route_findings(
    path: Path,
    lines: list[tuple[int, str]],
    headings: list[tuple[int, str]],
    skill_dir: Path,
) -> list[Finding]:
    start = _section_start(headings, ROUTE_TASK)
    if start is None:
        return [Finding(path, 1, "package-route", "missing ## Route the task section")]
    ref_dir = skill_dir / "references"
    ref_names = (
        sorted(item.name for item in ref_dir.glob("*.md") if item.is_file())
        if ref_dir.is_dir()
        else []
    )
    findings: list[Finding] = []
    occurrences: dict[str, list[int]] = {}
    for number, target in _table_route_targets(_section(lines, ROUTE_TASK)):
        name = _package_route_target(target)
        if name not in ref_names:
            findings.append(
                Finding(
                    path,
                    number,
                    "package-route",
                    f"unknown route target: {target}",
                )
            )
            continue
        occurrences.setdefault(name, []).append(number)
    for name in ref_names:
        found = occurrences.get(name, [])
        if not found:
            findings.append(
                Finding(
                    path,
                    start,
                    "package-route",
                    f"missing route for reference: {name}",
                )
            )
        elif len(found) > 1:
            findings.append(
                Finding(
                    path,
                    found[1],
                    "package-route",
                    f"duplicate route for reference: {name}",
                )
            )
    return findings


def check_package_skills(
    root: Path, names: set[str] | None = None
) -> list[Finding]:
    """Check flat package skills and their references."""
    skills_dir = root / "skills"
    if not skills_dir.is_dir():
        return []
    findings: list[Finding] = []
    for skill_dir in sorted(skills_dir.iterdir(), key=lambda item: item.name):
        if not skill_dir.is_dir():
            continue
        name = skill_dir.name
        if not name.startswith("golang-") or name in MIGRATION_SKILL_NAMES:
            continue
        if names is not None and name not in names:
            continue
        skill_file = skill_dir / "SKILL.md"
        if not skill_file.is_file():
            continue
        text = skill_file.read_text(encoding="utf-8")
        lines = _non_code(text)
        headings = _headings(lines)
        findings.extend(_package_skill_heading_findings(skill_file, headings))
        findings.extend(
            _package_route_findings(skill_file, lines, headings, skill_dir)
        )
        ref_dir = skill_dir / "references"
        if not ref_dir.is_dir():
            continue
        for child in sorted(ref_dir.iterdir(), key=lambda item: item.name):
            if child.is_dir():
                findings.append(
                    Finding(
                        child,
                        1,
                        "package-layout",
                        "package references must stay flat",
                    )
                )
        example_heading = _package_example_heading(name)
        forbidden_heading = (
            COMMON_MISTAKES if example_heading == BAD_TO_GOOD else BAD_TO_GOOD
        )
        for ref in sorted(ref_dir.glob("*.md")):
            if not ref.is_file():
                continue
            ref_text = ref.read_text(encoding="utf-8")
            ref_lines = _non_code(ref_text)
            ref_headings = _headings(ref_lines)
            findings.extend(
                _check_version(ref, ref_lines, ref_headings, catalog=False)
            )
            findings.extend(
                _package_reference_heading_findings(
                    ref,
                    ref_headings,
                    example_heading,
                    forbidden_heading,
                )
            )
            findings.extend(
                _package_example_findings(
                    ref, ref_text, ref_lines, ref_headings, example_heading
                )
            )
            findings.extend(
                _related_reference_findings(ref, ref_lines, ref_headings)
            )
            findings.extend(
                _related_reference_resolution_findings(
                    ref, ref_lines, ref_headings
                )
            )
    return findings


def _hop_name_findings(
    hop_dir: Path, config: MigrationSkillConfig
) -> tuple[list[Finding], tuple[int, int] | None]:
    name = hop_dir.name
    match = config.hop_regex.match(name)
    if match is None:
        return (
            [
                Finding(
                    hop_dir,
                    1,
                    "migration-hop-name",
                    f"invalid hop directory name: {name}",
                )
            ],
            None,
        )
    source = int(match.group("source"))
    destination = int(match.group("destination"))
    canonical = config.canonical_hop(source, destination)
    findings: list[Finding] = []
    if name != canonical:
        findings.append(
            Finding(
                hop_dir,
                1,
                "migration-hop-name",
                f"non-canonical hop directory name: {name}",
            )
        )
    if destination != source + config.adjacent_step:
        findings.append(
            Finding(
                hop_dir,
                1,
                "migration-hop-name",
                f"hop must upgrade one adjacent {config.hop_kind}: {name}",
            )
        )
    return findings, (source, destination)


def _migration_reference_heading_findings(
    path: Path, headings: list[tuple[int, str]]
) -> list[Finding]:
    titles = [heading for _, heading in headings]
    problems: list[str] = []
    if len(titles) < 5:
        problems.append("missing required migration reference headings")
    else:
        if titles[:2] != [READ_THIS_WHEN, HARD_RULES]:
            problems.append("must start with Read this when and Hard rules")
        if titles[-2:] != [RELATED, SOURCES]:
            problems.append("must end with Related references and Sources")
        if titles[-3] not in (CHECKLIST, VERIFY):
            problems.append(
                "must end with Checklist or Verify before Related references"
            )
        if sum(title in (CHECKLIST, VERIFY) for title in titles) != 1:
            problems.append("must have exactly one Checklist or Verify heading")
        if titles.count(RELATED) != 1 or titles.count(SOURCES) != 1:
            problems.append(
                "must have exactly one Related references and one Sources heading"
            )
        before_positions = [
            index for index, title in enumerate(titles) if title == BEFORE_AND_AFTER
        ]
        if len(before_positions) > 1:
            problems.append("multiple Before and after headings are not allowed")
        elif before_positions and titles[-4] != BEFORE_AND_AFTER:
            problems.append(
                "Before and after must appear immediately before Checklist/Verify"
            )
    if not problems:
        return []
    return [
        Finding(
            path,
            headings[0][0] if headings else 1,
            "migration-heading-order",
            "; ".join(problems),
        )
    ]


def _migration_example_findings(
    path: Path,
    text: str,
    headings: list[tuple[int, str]],
    *,
    is_leaf: bool,
) -> list[Finding]:
    titles = [heading for _, heading in headings]
    findings: list[Finding] = []
    for forbidden in (BAD_TO_GOOD, COMMON_MISTAKES):
        if forbidden in titles:
            findings.append(
                Finding(
                    path,
                    _section_start(headings, forbidden) or 1,
                    "migration-before-and-after",
                    f"{forbidden} is not allowed in migration documents",
                )
            )
    if not is_leaf:
        if BEFORE_AND_AFTER in titles:
            findings.append(
                Finding(
                    path,
                    _section_start(headings, BEFORE_AND_AFTER) or 1,
                    "migration-before-and-after",
                    "Before and after is allowed only in hop topic leaves",
                )
            )
        return findings
    go_count = sum(1 for _, language, _, _ in _iter_fences(text) if language == "go")
    before_positions = [
        index for index, title in enumerate(titles) if title == BEFORE_AND_AFTER
    ]
    if go_count and not before_positions:
        findings.append(
            Finding(
                path,
                headings[0][0] if headings else 1,
                "migration-before-and-after",
                "Go-fenced hop leaf requires a paired Before and after section",
            )
        )
    if before_positions:
        start = _section_start(headings, BEFORE_AND_AFTER) or 1
        next_line = next((number for number, _ in headings if number > start), None)
        if _section_go_fence_count(text, start, next_line) < 2:
            findings.append(
                Finding(
                    path,
                    start,
                    "migration-before-and-after",
                    "Before and after requires paired Go examples (at least two go fences)",
                )
            )
    return findings


def _migration_skill_heading_findings(
    path: Path, headings: list[tuple[int, str]]
) -> list[Finding]:
    titles = tuple(heading for _, heading in headings)
    if titles == MIGRATION_SKILL_HEADINGS:
        return []
    message = "migration SKILL.md headings must be: " + ", ".join(
        MIGRATION_SKILL_HEADINGS
    )
    if RELATED in titles:
        message += " (no ## Related references)"
    return [
        Finding(
            path,
            headings[0][0] if headings else 1,
            "migration-heading-order",
            message,
        )
    ]


def _migration_skill_route_findings(
    path: Path,
    lines: list[tuple[int, str]],
    headings: list[tuple[int, str]],
    valid_hops: set[str],
    config: MigrationSkillConfig,
) -> list[Finding]:
    start = _section_start(headings, ROUTE_TASK)
    if start is None:
        return [Finding(path, 1, "migration-route", "missing ## Route the task section")]
    expected_hop_targets = {
        f"hops/{name}/index.md": name for name in valid_hops
    }
    findings: list[Finding] = []
    occurrences: dict[str, list[int]] = {}
    for number, target in _table_route_targets(_section(lines, ROUTE_TASK)):
        cleaned = _clean_route_target(target)
        if cleaned == "workflow.md":
            occurrences.setdefault(cleaned, []).append(number)
            continue
        match = config.hop_route_regex.match(cleaned)
        if match is not None:
            name = match.group("hop")
            source = int(match.group("source"))
            destination = int(match.group("destination"))
            canonical = config.canonical_hop(source, destination)
            if name != canonical:
                findings.append(
                    Finding(
                        path,
                        number,
                        "migration-route",
                        f"non-canonical hop route: {target}",
                    )
                )
                continue
            if destination != source + config.adjacent_step:
                findings.append(
                    Finding(
                        path,
                        number,
                        "migration-route",
                        f"non-adjacent hop route: {target}",
                    )
                )
                continue
            if cleaned not in expected_hop_targets:
                findings.append(
                    Finding(
                        path,
                        number,
                        "migration-route",
                        f"unknown hop route: {target}",
                    )
                )
                continue
            occurrences.setdefault(cleaned, []).append(number)
            continue
        findings.append(
            Finding(
                path,
                number,
                "migration-route",
                f"unexpected route target: {target}",
            )
        )
    for target, found in sorted(occurrences.items()):
        if len(found) > 1:
            findings.append(
                Finding(
                    path,
                    found[1],
                    "migration-route",
                    f"duplicate route: {target}",
                )
            )
    if "workflow.md" not in occurrences:
        findings.append(
            Finding(
                path,
                start,
                "migration-route",
                "missing route for workflow.md",
            )
        )
    for target in sorted(expected_hop_targets):
        if target not in occurrences:
            findings.append(
                Finding(
                    path,
                    start,
                    "migration-route",
                    f"missing route for hop: {target}",
                )
            )
    return findings


def _migration_hop_route_findings(
    path: Path,
    lines: list[tuple[int, str]],
    headings: list[tuple[int, str]],
    hop_dir: Path,
) -> list[Finding]:
    start = _section_start(headings, ROUTE_THIS_HOP)
    if start is None:
        return [Finding(path, 1, "migration-route", "missing ## Route this hop section")]
    siblings = sorted(
        item.name
        for item in hop_dir.glob("*.md")
        if item.is_file() and item.name != path.name
    )
    findings: list[Finding] = []
    occurrences: dict[str, list[int]] = {}
    for number, target in _table_route_targets(_section(lines, ROUTE_THIS_HOP)):
        cleaned = _clean_route_target(target)
        if "/" in cleaned or "\\" in cleaned or cleaned in ("", ".", ".."):
            findings.append(
                Finding(
                    path,
                    number,
                    "migration-route",
                    f"hop route must be a hop-relative filename: {target}",
                )
            )
            continue
        if cleaned not in siblings:
            findings.append(
                Finding(
                    path,
                    number,
                    "migration-route",
                    f"unknown hop route target: {target}",
                )
            )
            continue
        occurrences.setdefault(cleaned, []).append(number)
    for name, found in sorted(occurrences.items()):
        if len(found) > 1:
            findings.append(
                Finding(
                    path,
                    found[1],
                    "migration-route",
                    f"duplicate hop route: {name}",
                )
            )
    for name in siblings:
        if name not in occurrences:
            findings.append(
                Finding(
                    path,
                    start,
                    "migration-route",
                    f"missing route for hop file: {name}",
                )
            )
    return findings


def _migration_cross_hop_findings(
    path: Path,
    text: str,
    root: Path,
    current_hop: str | None,
    config: MigrationSkillConfig,
) -> list[Finding]:
    if current_hop is None:
        return []
    hops_prefix = ("skills", config.name, "references", "hops")
    findings: list[Finding] = []
    for number, line in _non_code(text):
        targets: set[str] = set()
        for match in MD_LINK_RE.finditer(line):
            targets.add(match.group(1))
        for match in BACKTICK_LINK_RE.finditer(line):
            targets.add(match.group(1))
        for target in sorted(targets):
            if target.startswith(SKIP_PREFIXES) or "<" in target or ">" in target:
                continue
            file_part = target.split("#", 1)[0]
            if not file_part or not file_part.endswith(".md"):
                continue
            resolved = (path.parent / file_part).resolve()
            rel = _relative(resolved, root)
            if rel is None:
                continue
            parts = rel.parts
            if (
                len(parts) >= 5
                and parts[:4] == hops_prefix
                and parts[4] != current_hop
            ):
                findings.append(
                    Finding(
                        path,
                        number,
                        "migration-cross-hop",
                        f"cross-hop link: {target}",
                    )
                )
    return findings


def _check_migration_doc(
    path: Path,
    text: str,
    lines: list[tuple[int, str]],
    headings: list[tuple[int, str]],
    kind: str,
) -> list[Finding]:
    findings: list[Finding] = []
    if kind == "index":
        titles = tuple(heading for _, heading in headings)
        if titles != MIGRATION_HOP_INDEX_HEADINGS:
            findings.append(
                Finding(
                    path,
                    headings[0][0] if headings else 1,
                    "migration-heading-order",
                    "hop index headings must be: "
                    + ", ".join(MIGRATION_HOP_INDEX_HEADINGS),
                )
            )
    else:
        findings.extend(_migration_reference_heading_findings(path, headings))
    findings.extend(_check_version(path, lines, headings, catalog=False))
    findings.extend(_related_reference_findings(path, lines, headings))
    findings.extend(_related_reference_resolution_findings(path, lines, headings))
    findings.extend(
        _migration_example_findings(
            path, text, headings, is_leaf=(kind == "leaf")
        )
    )
    return findings


def _check_migration_skill_config(
    root: Path, config: MigrationSkillConfig
) -> list[Finding]:
    """Check one configured versioned migration workflow skill."""
    base = root / "skills" / config.name
    if not base.is_dir():
        return []
    findings: list[Finding] = []
    refs_dir = base / "references"
    workflow = refs_dir / "workflow.md"
    hops_dir = refs_dir / "hops"
    if not refs_dir.is_dir():
        findings.append(
            Finding(refs_dir, 1, "migration-artifact", "missing references directory")
        )
    if not workflow.is_file():
        findings.append(
            Finding(
                workflow,
                1,
                "migration-artifact",
                "missing references/workflow.md",
            )
        )
    hop_dirs: list[Path] = []
    if not hops_dir.is_dir():
        findings.append(
            Finding(
                hops_dir,
                1,
                "migration-artifact",
                "missing references/hops directory",
            )
        )
    else:
        for child in sorted(hops_dir.iterdir(), key=lambda item: item.name):
            if not child.is_dir():
                findings.append(
                    Finding(
                        child,
                        1,
                        "migration-artifact",
                        "unexpected file under references/hops",
                    )
                )
                continue
            hop_dirs.append(child)
    seen_pairs: dict[tuple[int, int], str] = {}
    valid_hops: set[str] = set()
    for hop_dir in hop_dirs:
        name_findings, pair = _hop_name_findings(hop_dir, config)
        findings.extend(name_findings)
        if pair is not None:
            if pair in seen_pairs:
                findings.append(
                    Finding(
                        hop_dir,
                        1,
                        "migration-hop-duplicate",
                        f"duplicate hop pair: {hop_dir.name}",
                    )
                )
            else:
                seen_pairs[pair] = hop_dir.name
        if not name_findings:
            valid_hops.add(hop_dir.name)
        for required in config.required_hop_files():
            required_path = hop_dir / required
            if not required_path.is_file():
                findings.append(
                    Finding(
                        required_path,
                        1,
                        "migration-artifact",
                        f"missing required hop artifact: {required}",
                    )
                )
        for child in sorted(hop_dir.iterdir(), key=lambda item: item.name):
            if child.is_dir():
                findings.append(
                    Finding(
                        child,
                        1,
                        "migration-artifact",
                        "hop leaves must stay flat",
                    )
                )
        index_path = hop_dir / "index.md"
        if index_path.is_file():
            index_text = index_path.read_text(encoding="utf-8")
            index_lines = _non_code(index_text)
            index_headings = _headings(index_lines)
            findings.extend(
                _check_migration_doc(
                    index_path,
                    index_text,
                    index_lines,
                    index_headings,
                    "index",
                )
            )
            findings.extend(
                _migration_hop_route_findings(
                    index_path, index_lines, index_headings, hop_dir
                )
            )
            findings.extend(
                _migration_cross_hop_findings(
                    index_path, index_text, root, hop_dir.name, config
                )
            )
        for doc in sorted(hop_dir.glob("*.md"), key=lambda item: item.name):
            if doc.name == "index.md":
                continue
            kind = "support" if doc.name in ("coverage.md", "checklist.md") else "leaf"
            doc_text = doc.read_text(encoding="utf-8")
            doc_lines = _non_code(doc_text)
            doc_headings = _headings(doc_lines)
            findings.extend(
                _check_migration_doc(
                    doc, doc_text, doc_lines, doc_headings, kind
                )
            )
            findings.extend(
                _migration_cross_hop_findings(
                    doc, doc_text, root, hop_dir.name, config
                )
            )
    skill_file = base / "SKILL.md"
    if not skill_file.is_file():
        findings.append(
            Finding(skill_file, 1, "migration-artifact", "missing SKILL.md")
        )
    else:
        skill_text = skill_file.read_text(encoding="utf-8")
        skill_lines = _non_code(skill_text)
        skill_headings = _headings(skill_lines)
        findings.extend(
            _migration_skill_heading_findings(skill_file, skill_headings)
        )
        findings.extend(
            _migration_skill_route_findings(
                skill_file, skill_lines, skill_headings, valid_hops, config
            )
        )
        findings.extend(
            _migration_example_findings(
                skill_file, skill_text, skill_headings, is_leaf=False
            )
        )
    if workflow.is_file():
        workflow_text = workflow.read_text(encoding="utf-8")
        workflow_lines = _non_code(workflow_text)
        workflow_headings = _headings(workflow_lines)
        findings.extend(
            _check_migration_doc(
                workflow,
                workflow_text,
                workflow_lines,
                workflow_headings,
                "support",
            )
        )
    return findings


def check_migration_skills(
    root: Path, names: set[str] | None = None
) -> list[Finding]:
    """Check configured versioned migration skills that exist under root."""
    findings: list[Finding] = []
    for name in sorted(MIGRATION_CONFIGS):
        if names is not None and name not in names:
            continue
        findings.extend(
            _check_migration_skill_config(root, MIGRATION_CONFIGS[name])
        )
    return findings


def check_migration_skill(root: Path) -> list[Finding]:
    """Backward-compatible check for all configured migration skills."""
    return check_migration_skills(root)
