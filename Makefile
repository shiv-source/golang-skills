SHELL := /bin/bash
.DEFAULT_GOAL := help

.PHONY: help release release-major release-minor release-patch release-dry-run

BUMP ?=
export BUMP

##@ Help

help: ## Show this help
	@awk 'BEGIN { FS = ":.*## "; printf "\nUsage:\n  make \033[36m<target>\033[0m\n" } \
		/^##@/ { printf "\n\033[1m%s\033[0m\n", substr($$0, 5) } \
		/^[a-zA-Z0-9_-]+:.*?## / { printf "  \033[36m%-18s\033[0m %s\n", $$1, $$2 }' $(MAKEFILE_LIST)
	@printf '\nVariables:\n  \033[36m%-18s\033[0m %s\n\n' 'BUMP' 'Release component: major, minor, or patch'

##@ Release

release: ## Create and push the next release tag (BUMP=major|minor|patch)
	@case "$$BUMP" in major|minor|patch) ;; *) echo "error: BUMP is required (major|minor|patch)" >&2; exit 2 ;; esac
	@./scripts/release.sh "$$BUMP"

release-major: ## Create and push the next major release tag
	@./scripts/release.sh major

release-minor: ## Create and push the next minor release tag
	@./scripts/release.sh minor

release-patch: ## Create and push the next patch release tag
	@./scripts/release.sh patch

release-dry-run: ## Preview the next release tag without pushing (BUMP=major|minor|patch)
	@case "$$BUMP" in major|minor|patch) ;; *) echo "error: BUMP is required (major|minor|patch)" >&2; exit 2 ;; esac
	@./scripts/release.sh "$$BUMP" --dry-run
