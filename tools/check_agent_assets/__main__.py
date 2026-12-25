"""Run agent asset checks with ``python -m tools.check_agent_assets``."""

from __future__ import annotations

import sys

from .cli import main

if __name__ == "__main__":
    sys.exit(main())
