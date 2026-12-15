PLATFORM_VERSION = $(shell node -p "require('./package.json').version")
PLATFORM_TARBALL = vilnacrm-platform-module-$(PLATFORM_VERSION).tgz
PLATFORM_VERSION_BASE ?= origin/main
PLATFORM_SBOM = vilnacrm-platform-module-$(PLATFORM_VERSION).cdx.json
PLATFORM_SHA256SUM = $$(command -v sha256sum || echo shasum -a 256)
TRIVY_IMAGE = aquasec/trivy:0.74.0@sha256:62b1e65e8869bc4b4c6aa4fa2b21595256c7c2f6018a9d9ad61caf87187c1969

platform-package: ## Build dist, check the API reports, pack the tarball and sha256, check the pack
	rm -rf dist
	./node_modules/.bin/tsc -p tsconfig.build.json
	node scripts/lint-platform-api.mjs
	sh scripts/check-shared-container.sh dist
	node scripts/pack-platform.mjs $(PLATFORM_TARBALL)
	$(PLATFORM_SHA256SUM) $(PLATFORM_TARBALL) > $(PLATFORM_TARBALL).sha256
	node scripts/check-packed-exports.mjs $(PLATFORM_TARBALL)

platform-api-reports: ## Build dist and rewrite api/<key>.api.md from the current API to review
	rm -rf dist
	./node_modules/.bin/tsc -p tsconfig.build.json
	node scripts/lint-platform-api.mjs --local

lint-platform-api: ## Fail when a code key's API differs from, or lacks, its committed api/<key>.api.md
	node scripts/lint-platform-api.mjs

check-platform-version: ## Fail when the version bump is smaller than the API, exports-key and commit changes since the base require
	sh scripts/check-platform-version.sh $(PLATFORM_VERSION_BASE)

platform-sbom: ## Write the CycloneDX SBOM of the locked dependency closure beside the tarball (Docker)
	mkdir -p "$(TRIVY_CACHE_DIR)"
	$(TRIVY_RUN) $(TRIVY_IMAGE) fs --scanners vuln --no-progress --format cyclonedx \
		bun.lock > $(PLATFORM_SBOM)

.PHONY: platform-package platform-api-reports lint-platform-api check-platform-version \
	platform-sbom
