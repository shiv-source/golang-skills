"""Run vendored-skill refresh finalization with ``python -m tools.refresh_skills``."""

from __future__ import annotations

import sys

from .cli import main

if __name__ == "__main__":
    sys.exit(main())
