"""Content hashing for vendored skill folders."""

from __future__ import annotations

import hashlib
from pathlib import Path


def computed_skill_hash(skill_dir: Path) -> str:
    """Reproduce the skills CLI computedHash over a skill folder."""
    files: list[tuple[str, Path]] = []
    for path in skill_dir.rglob("*"):
        if not path.is_file():
            continue
        relative = path.relative_to(skill_dir).as_posix()
        if relative == "metadata.json":
            continue
        if any(
            part in {".git", "__pycache__", ".pypackages__"}
            for part in relative.split("/")
        ):
            continue
        files.append((relative, path))
    files.sort(key=lambda item: item[0].encode("utf-8"))
    digest = hashlib.sha256()
    for relative, path in files:
        data = path.read_bytes()
        if b"\x00" not in data:
            data = data.replace(b"\r\n", b"\n")
        digest.update(relative.encode("utf-8"))
        digest.update(b"\x00")
        digest.update(str(len(data)).encode("ascii"))
        digest.update(b"\x00")
        digest.update(data)
    return digest.hexdigest()
