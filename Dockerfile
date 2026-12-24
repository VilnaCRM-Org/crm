# `base` and every stage built from it run on the build machine, whatever platform the image is for:
# their output is static files, and an emulated Bun install would take many times longer.
FROM --platform=$BUILDPLATFORM mirror.gcr.io/library/node:24.11.0-alpine3.21@sha256:0d4cd385375043fc4612c20ede8b240b6b560dfdaef7cdaeff8e440c6a5b8499 AS base

ARG BUN_VERSION=1.4.4
ARG CURL_VERSION=8.14.1-r3
ARG INSTALL_CHROMIUM=false
ARG INSTALL_PLAYWRIGHT_BROWSERS=false

SHELL ["/bin/ash", "-o", "pipefail", "-c"]

# Bun is installed from a release archive whose SHA256 the script pins (issue #139), never by
# piping the upstream install script into a shell; the script is copied first so a Bun bump
# invalidates only this layer.
COPY scripts/docker/install-bun.sh /usr/local/bin/install-bun
RUN apk add --no-cache \
    bash=5.2.37-r0 \
    curl=${CURL_VERSION} \
    g++=14.2.0-r4 \
    git=2.47.3-r0 \
    jq=1.8.2-r0 \
    make=4.4.1-r2 \
    python3=3.12.16-r0 && \
    if [ "$INSTALL_CHROMIUM" = "true" ] || [ "$INSTALL_PLAYWRIGHT_BROWSERS" = "true" ]; then \
      apk add --no-cache \
        chromium=136.0.7103.113-r0 \
        font-freefont=20120503-r4 \
        freetype=2.13.3-r0 \
        harfbuzz=9.0.0-r1 \
        nss=3.109-r0; \
    fi && \
    install-bun "${BUN_VERSION}"

ENV BUN_INSTALL=/root/.bun
ENV PATH="/root/.bun/bin:$PATH"

WORKDIR /app

COPY package.json bun.lock* check-node-version.js ./
RUN bun install --frozen-lockfile


# -------- Build Stage --------
FROM base AS build

# Ensure Bun binaries are in PATH for this stage
ENV PATH="/root/.bun/bin:${PATH}"
ARG REACT_APP_RELEASE=""
ENV REACT_APP_RELEASE=${REACT_APP_RELEASE}

# The build context carries no .env (.dockerignore, issue #142): the bundle inlines the tracked
# template's REACT_APP_* values, the same ones the committed serve.json connect-src was
# generated from, so a machine-local .env can neither drift the CSP nor leak into an image.
COPY . .
COPY .env.example .env
RUN bun x rsbuild build && \
    cp -a dist dist-production && \
    find dist-production -name '*.map' -type f -delete


# -------- Test-harness Build Stage --------
# Playwright, the visual suite and Lighthouse CI seed an authenticated session against a
# production build, so this is the one build allowed to compile in the preloaded-auth seed
# (issue #158). It is a separate stage from `build` so the deployable `production` target
# cannot be handed the seam at all, by ARG or otherwise.
FROM base AS build-test-harness

ENV PATH="/root/.bun/bin:${PATH}"
ENV ENABLE_PRELOADED_AUTH_TOKEN_SEED=true
ARG REACT_APP_LHCI_PRELOADED_AUTH_TOKEN=""
ENV REACT_APP_LHCI_PRELOADED_AUTH_TOKEN=${REACT_APP_LHCI_PRELOADED_AUTH_TOKEN}

COPY . .
COPY .env.example .env
RUN bun x rsbuild build && \
    cp -a dist dist-production && \
    find dist-production -name '*.map' -type f -delete


# -------- rust-code-analysis Stage --------
FROM mirror.gcr.io/library/debian:13-slim@sha256:8aa5a7bf5a1955bddbe7d74fcdd0b91ab30e74362a8b73af672b0481b35b44a0 AS rca

ARG RCA_VERSION=0.0.25
ARG RCA_SHA256=9ec2a217b8ff191e02dab5d5f2eee6158b63fd975c532b2c5d67c2e6c7249894
ARG DEBIAN_SNAPSHOT=20260918T000000Z
ARG TARGETARCH

SHELL ["/bin/sh", "-c"]

RUN set -eux; \
    printf 'Types: deb\nURIs: http://snapshot.debian.org/archive/%s/%s\nSuites: %s\n'\
'Components: main\nSigned-By: /usr/share/keyrings/debian-archive-keyring.pgp\n'\
'Check-Valid-Until: no\n\n' \
      debian "${DEBIAN_SNAPSHOT}" "trixie trixie-updates" \
      debian-security "${DEBIAN_SNAPSHOT}" trixie-security \
      > /etc/apt/sources.list.d/debian.sources; \
    apt-get update; \
    apt-get install -y --no-install-recommends \
      ca-certificates=20250419 \
      jq=1.7.1-6+deb13u3 \
      make=4.4.1-2 \
      tar=1.35+dfsg-3.1 \
      unzip=6.0-29+deb13u1; \
    if [ "${TARGETARCH}" = "amd64" ]; then \
      apt-get install -y --no-install-recommends curl=8.14.1-2+deb13u5; \
    else \
      apt-get install -y --no-install-recommends \
        build-essential=12.12 \
        cargo=1.85.1+dfsg1-1+deb13u1; \
    fi; \
    rm -rf /var/lib/apt/lists/*; \
    if [ "${TARGETARCH}" = "amd64" ]; then \
      rca_tarball_url="https://github.com/mozilla/rust-code-analysis/releases/download/"\
"v${RCA_VERSION}/rust-code-analysis-linux-cli-x86_64.tar.gz"; \
      curl --retry 5 --retry-delay 2 -fsSL "$rca_tarball_url" -o /tmp/rca.tar.gz; \
      printf '%s  %s\n' "${RCA_SHA256}" "/tmp/rca.tar.gz" > /tmp/rca.tar.gz.sha256; \
      sha256sum -c /tmp/rca.tar.gz.sha256; \
      tar -xz -C /usr/local/bin -f /tmp/rca.tar.gz; \
    else \
      cargo install --locked --version "${RCA_VERSION}" rust-code-analysis-cli --root /usr/local; \
    fi; \
    chmod +x /usr/local/bin/rust-code-analysis-cli; \
    /usr/local/bin/rust-code-analysis-cli --version; \
    rm -f /tmp/rca.tar.gz /tmp/rca.tar.gz.sha256

ENV RCA_BIN=/usr/local/bin/rust-code-analysis-cli

WORKDIR /app


FROM mirror.gcr.io/library/node:24.11.0-alpine3.21@sha256:0d4cd385375043fc4612c20ede8b240b6b560dfdaef7cdaeff8e440c6a5b8499 AS serve-tools

RUN npm install -g serve@14.2.8


# -------- Static Server Stage --------
FROM mirror.gcr.io/library/alpine:3.24@sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf AS serve-base

ARG CURL_VERSION=8.23.0-r0
ARG LIBSTDCPP_VERSION=15.2.0-r5
ARG OPENSSL_VERSION=3.5.10-r0
ARG BUSYBOX_VERSION=1.37.0-r35

WORKDIR /app

ENV NODE_ENV=production
ENV NO_UPDATE_CHECK=1
RUN apk add --no-cache \
    curl=${CURL_VERSION} \
    libgcc=${LIBSTDCPP_VERSION} \
    libstdc++=${LIBSTDCPP_VERSION} \
    libcrypto3=${OPENSSL_VERSION} \
    libssl3=${OPENSSL_VERSION} \
    busybox=${BUSYBOX_VERSION} \
    ssl_client=${BUSYBOX_VERSION} && \
    addgroup -g 1000 node && \
    adduser -u 1000 -G node -s /bin/sh -D node && \
    mkdir -p /app && chown -R node:node /app
COPY --from=serve-tools /usr/local/bin/node /usr/local/bin/node
COPY --from=serve-tools /usr/local/lib/node_modules/serve /usr/local/lib/node_modules/serve
RUN ln -s ../lib/node_modules/serve/build/main.js /usr/local/bin/serve
# Runtime configuration renderer (issue #145): rewrites the inline app-config block in the built
# HTML shell from APP_CONFIG_* variables at container start, so one image serves any environment.
# Copied before the bundle so a code change does not invalidate this layer, and vice versa.
COPY --chown=node:node scripts/docker-entrypoint.sh scripts/render-app-config.js scripts/render-security-headers.js scripts/security-headers.js ./scripts/
COPY --chown=node:node config/security-headers.json serve.json ./config/
ENTRYPOINT ["/app/scripts/docker-entrypoint.sh"]
COPY --chown=node:node serve.json ./serve.json

EXPOSE 3001

# The same probe docker-compose.test.yml runs, carried by the image so an orchestrator outside
# compose restarts a container whose server stopped answering (issue #139).
HEALTHCHECK --interval=10s --timeout=5s --start-period=45s --retries=3 CMD ["curl", "-fsS", "-o", "/dev/null", "http://127.0.0.1:3001/"]

CMD ["serve", "-s", "dist", "-l", "tcp://0.0.0.0:3001", "-c", "/app/serve.json", "--no-request-logging"]


# -------- Production Image --------
FROM serve-base AS production

COPY --from=build --chown=node:node /app/dist-production ./dist
USER node


# -------- Test-harness Image --------
FROM serve-base AS test-harness

# The harness bundle talks to the mocks on localhost, so this image, and only this one, starts from
# the baseline whose Content-Security-Policy allows them.
ENV SECURITY_HEADERS_PROFILE=harness
ENV SERVE_CONFIG_BASELINE=/app/config/serve.harness.json
COPY --chown=node:node config/serve.harness.json ./config/
COPY --from=build-test-harness --chown=node:node /app/dist-production ./dist
USER node


# -------- Previous Release --------
# The image of the previous release, whose hashed files stay in the next one. The publish workflow
# replaces this empty stage through a build context: `--build-context
# predecessor=docker-image://ghcr.io/vilnacrm-org/crm@sha256:<digest>`. Without one the image holds
# only its own files. Only files are read, so one platform of it is enough.
FROM --platform=$BUILDPLATFORM scratch AS predecessor


# -------- Served Root --------
# The files, the retention manifest and the server configuration of the cluster image
# (scripts/ci/serving/, docs/serving.md). Built from `build`, never from `build-test-harness`.
FROM base AS served-root

# The commit that /version.json reports: `unknown` for a bare `docker build`, else 40 hex characters.
ARG COMMIT_SHA=unknown
# ISO-8601 UTC instant of the release; the build time when empty.
ARG SOURCE_DATE=
# Digest of the predecessor image; required exactly when the predecessor stage is not empty.
ARG PREDECESSOR_DIGEST=
# `1` when the predecessor was aborted before any user reached it.
ARG PREDECESSOR_ABORTED=
# Commit that production still serves, whose files stay whatever their age; empty when unknown.
ARG SERVING_RELEASE=

COPY scripts/security-headers.js ./scripts/
COPY scripts/ci/serving/ ./scripts/ci/serving/
COPY config/security-headers.json config/serving-policy.json ./config/
COPY --from=build /app/dist-production ./dist
COPY --from=predecessor / /predecessor/
RUN node scripts/ci/serving/build-served-root.mjs


# -------- Cluster Image --------
# What the VilnaCRM clusters run, and the stage that the org workflow publishes: it builds the last
# stage of this file, so nothing may follow (tests/unit/tooling/serving-image.test.ts).
# static-web-server without a shell or a package manager, as 65532, with a read-only root: it writes
# nothing. The chart mounts /srv/crm/site/runtime-config.js, which this image does not hold.
FROM ghcr.io/static-web-server/static-web-server:2.44.4@sha256:9816c7236b4ff2b591f0866870943efd56887803bf6fd4e7d7195790933b58d9 AS serving

COPY --from=served-root /srv/crm /srv/crm
COPY --from=served-root /etc/static-web-server/static-web-server.toml /etc/static-web-server/

USER 65532:65532
EXPOSE 8080
CMD ["--config-file", "/etc/static-web-server/static-web-server.toml"]
