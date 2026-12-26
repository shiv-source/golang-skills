"""Content hashing for vendored skill folders."""

from __future__ import annotations

import hashlib
from pathlib import Path

IGNORED_HASH_SEGMENTS = frozenset({".git", "__pycache__", ".pypackages__"})


def _skill_files(skill_dir: Path) -> list[tuple[str, Path]]:
    files: list[tuple[str, Path]] = []
    stack: list[tuple[Path, str]] = [(skill_dir, "")]
    while stack:
        directory, prefix = stack.pop()
        for path in directory.iterdir():
            if path.is_symlink():
                continue
            relative = f"{prefix}/{path.name}" if prefix else path.name
            if path.is_dir():
                if path.name not in IGNORED_HASH_SEGMENTS:
                    stack.append((path, relative))
            elif path.is_file():
                if relative == "metadata.json":
                    continue
                if any(part in IGNORED_HASH_SEGMENTS for part in relative.split("/")):
                    continue
                files.append((relative, path))
    files.sort(key=lambda item: item[0].encode("utf-8"))
    return files


def computed_skill_hash(skill_dir: Path) -> str:
    """Reproduce the skills CLI computedHash over a skill folder."""
    digest = hashlib.sha256()
    for relative, path in _skill_files(skill_dir):
        data = path.read_bytes()
        if b"\x00" not in data:
            data = data.replace(b"\r\n", b"\n")
        digest.update(relative.encode("utf-8"))
        digest.update(b"\x00")
        digest.update(str(len(data)).encode("ascii"))
        digest.update(b"\x00")
        digest.update(data)
    return digest.hexdigest()
