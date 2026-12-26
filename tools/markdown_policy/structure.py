"""Structural contract checks for the core ``golang`` skill guides."""

from __future__ import annotations

import re
from pathlib import Path

from .links import _headings as _link_headings
from .models import Finding
from .syntax import _non_code_lines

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
RELATED = "## Related references"
SOURCES = "## Sources"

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
