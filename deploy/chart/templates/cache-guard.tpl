{{- /*
Keeps prod off until a 404 under /static/ can no longer be cached. A server that sends it with the
one-year header of the path would let Cloudflare and browsers keep a missing script during a
rollout. docs/runbooks/k8s-release-and-rollback.md holds the Cloudflare rule that must exist first.
*/ -}}
{{- $hosts := (index .Values "vilna-service").httpRoute.hostnames -}}
{{- if and (has "app.vilnacrm.com" $hosts) (not .Values.missingChunksNotCached) -}}
{{- fail "crm: a missing file under /static/ may still be cached for a year, so prod stays off; add and check the Cloudflare rule in docs/runbooks/k8s-release-and-rollback.md, then set missingChunksNotCached in values-prod.yaml" -}}
{{- end -}}
