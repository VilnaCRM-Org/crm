# The k6 image of the smoke on a deployed site (S18.7). scripts/ci/deployed-suite.sh reads the line and
# builds nothing; it stands here so that Dependabot moves the pin. The image of `dockerfile` builds
# extensions that only sign-up needs.
FROM grafana/k6:2.4.0@sha256:d41bb79cd8de5a7ad619b53570e3712633e8bff0937010a5c6c57a4747e7a276
