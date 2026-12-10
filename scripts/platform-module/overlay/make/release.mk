PLATFORM_VERSION = $(shell node -p "require('./package.json').version")
PLATFORM_TARBALL = vilnacrm-platform-module-$(PLATFORM_VERSION).tgz
PLATFORM_VERSION_BASE ?= origin/main
PLATFORM_SBOM = vilnacrm-platform-module-$(PLATFORM_VERSION).cdx.json
TRIVY_IMAGE = aquasec/trivy:0.74.0@sha256:62b1e65e8869bc4b4c6aa4fa2b21595256c7c2f6018a9d9ad61caf87187c1969

platform-package: ## Build dist with tsc, write the API reports, pack the tarball and its sha256, then check the pack
	rm -rf dist
	./node_modules/.bin/tsc -p tsconfig.build.json
	node scripts/lint-platform-api.mjs --local
	node scripts/pack-platform.mjs $(PLATFORM_TARBALL)
	sha256sum $(PLATFORM_TARBALL) > $(PLATFORM_TARBALL).sha256
	node scripts/check-packed-exports.mjs $(PLATFORM_TARBALL)

lint-platform-api: ## Fail when a code key's API differs from, or lacks, its committed api/<key>.api.md
	node scripts/lint-platform-api.mjs

check-platform-version: ## Fail when the version bump is smaller than the API, exports-key and commit changes since the base require
	sh scripts/check-platform-version.sh $(PLATFORM_VERSION_BASE)

platform-sbom: ## Write the CycloneDX SBOM of the locked dependency closure beside the tarball (Docker)
	docker run --rm -v "$(CURDIR):/repo:ro" -w /repo $(TRIVY_IMAGE) fs --scanners vuln --no-progress --format cyclonedx bun.lock > $(PLATFORM_SBOM)

.PHONY: platform-package lint-platform-api check-platform-version platform-sbom
