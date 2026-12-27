{{/*
The runtime config as a script. The app reads its settings from the JSON block with the id
`app-runtime-config` in the page (src/config/runtime/app-config-source.ts). The shell loads this
script after that block and before the bundle, and the script replaces the text of the block.
`toJson` runs twice: the inner result is the text of the block, the outer one makes it a single
JavaScript string. It also escapes <, >, & and the two Unicode line separators, so no value can end
the string or a script element.

Only the keys that the app reads from the block: `avatarOrigin` was never rendered into it (it only
widens the CSP img-src), so it is not here either. It is optional: user-service answers the photo
URL on the API origin, so the plan has no other origin and the value stays unset. `flagsEndpoint` is
optional too: without it the app sends no request for flags.
*/}}
{{- define "crm.runtimeConfigScript" -}}
{{- $r := .Values.runtimeConfig -}}
{{- $config := dict
  "apiBaseUrl" (required "crm: runtimeConfig.apiBaseUrl is required" $r.apiBaseUrl)
  "graphqlUrl" (required "crm: runtimeConfig.graphqlUrl is required" $r.graphqlUrl)
  "notificationEventsUrl" (required "crm: runtimeConfig.notificationEventsUrl is required" $r.notificationEventsUrl)
  "flags" (default dict $r.flags) -}}
{{- if $r.flagsEndpoint -}}
{{- $_ := set $config "flagsEndpoint" $r.flagsEndpoint -}}
{{- end -}}
document.getElementById("app-runtime-config").textContent = {{ $config | toJson | toJson }};
{{- end -}}

{{/* scheme://host[:port] of an absolute URL. */}}
{{- define "crm.origin" -}}
{{- $u := urlParse . -}}
{{- printf "%s://%s" $u.scheme $u.host -}}
{{- end -}}

{{/*
The Content-Security-Policy of this environment. The directives equal the baseline of
config/security-headers.json; `connect-src` and `img-src` gain the origins of the runtime config
and nothing else, so no localhost origin can get in (the schema allows https in the zone only).
*/}}
{{- define "crm.csp" -}}
{{- $r := .Values.runtimeConfig -}}
{{- $connect := list
  (include "crm.origin" (required "crm: runtimeConfig.apiBaseUrl is required" $r.apiBaseUrl))
  (include "crm.origin" (required "crm: runtimeConfig.graphqlUrl is required" $r.graphqlUrl))
  (include "crm.origin" (required "crm: runtimeConfig.notificationEventsUrl is required" $r.notificationEventsUrl)) -}}
{{- if $r.flagsEndpoint -}}
{{- $connect = append $connect (include "crm.origin" $r.flagsEndpoint) -}}
{{- end -}}
{{- $img := list (include "crm.origin" $r.apiBaseUrl) -}}
{{- if $r.avatarOrigin -}}
{{- $img = uniq (append $img (include "crm.origin" $r.avatarOrigin)) -}}
{{- end -}}
{{- $directives := list
  "default-src 'self'"
  "script-src 'self'"
  "style-src 'self' 'unsafe-inline'"
  (printf "img-src 'self' data: %s" (join " " $img))
  "font-src 'self'"
  (printf "connect-src 'self' %s" (join " " (uniq $connect)))
  "manifest-src 'self'"
  "frame-ancestors 'none'"
  "form-action 'self'"
  "base-uri 'self'"
  "object-src 'none'" -}}
{{- join "; " $directives -}}
{{- end -}}

{{/*
Every object of the library, with the generated script as its only `config` key and the derived
Content-Security-Policy (and noindex in test) as more headers of the single route rule. The library puts `config`
into the ConfigMap and into the checksum that restarts the pods.
*/}}
{{- define "crm.objects" -}}
{{- $v := index .Values "vilna-service" -}}
{{- $config := dict "RUNTIME_CONFIG_JS" (include "crm.runtimeConfigScript" .) -}}
{{- $_ := set $v "config" $config -}}
{{- $rule := index $v.httpRoute.rules 0 -}}
{{- $csp := dict "name" "content-security-policy" "value" (include "crm.csp" .) -}}
{{- $headers := append (default (list) $rule.responseHeaders.set) $csp -}}
{{- if .Values.noindex -}}
{{- $headers = append $headers (dict "name" "X-Robots-Tag" "value" "noindex") -}}
{{- end -}}
{{- $_ := set $rule.responseHeaders "set" $headers -}}
{{- include "vilna-service.all" . -}}
{{- end -}}
