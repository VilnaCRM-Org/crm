FROM mirror.gcr.io/library/node:24.11.0-alpine3.21@sha256:0d4cd385375043fc4612c20ede8b240b6b560dfdaef7cdaeff8e440c6a5b8499

WORKDIR /app

SHELL ["/bin/ash", "-o", "pipefail", "-c"]

RUN npm install -g @mockoon/cli@9.2.0

ARG OPENAPI_SPEC_SHA256=ff19031cc0f8c864f59c03abbb5f79e0f7bf0628af586d01504f5d1f8161fe0a

# Not ADD: it gives up at the first 5xx of GitHub, and that fails every job that starts the stack.
# The checksum below still decides what gets in.
RUN url=https://raw.githubusercontent.com/VilnaCRM-Org/user-service/v2.9.2/.github/openapi-spec/spec.yaml; \
    for pause in 2 5 10 20 0; do \
      wget -q -T 30 -O /app/data.yaml "$url" && exit 0; \
      echo "the download of the spec failed" >&2; \
      sleep "$pause"; \
    done; \
    exit 1

RUN echo "${OPENAPI_SPEC_SHA256}  /app/data.yaml" | sha256sum -c - \
    && mockoon-cli import --input /app/data.yaml --output /app/base.json

# The mock OAuth provider consent page and the avatar routes, merged at container start
# (specs/social-sign-in, PR #416 S8); the photo route serves the WebP beside them.
COPY scripts/mockoon-social-oauth.js /app/mockoon-social-oauth.js
COPY scripts/mockoon-avatar.js /app/mockoon-avatar.js
COPY docker/mockoon/avatar.webp /app/mock-avatar.webp
COPY scripts/docker/mockoon-entrypoint.sh /app/mockoon-entrypoint.sh

# The probe docker-compose.yml runs, carried by the image (issue #139).
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=3 CMD ["wget", "-q", "-O", "/dev/null", "http://localhost:8080/api/users"]

CMD ["sh", "/app/mockoon-entrypoint.sh"]
