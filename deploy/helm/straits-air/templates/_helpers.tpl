{{- define "straits-air.commonLabels" -}}
app.kubernetes.io/part-of: straits-air
{{- end -}}

{{- define "straits-air.image" -}}
{{- $registry := .registry -}}
{{- $name := .name -}}
{{- $tag := .tag -}}
{{ printf "%s/%s:%s" $registry $name $tag }}
{{- end -}}

{{- define "straits-air.podLabels" -}}
app.kubernetes.io/name: {{ .name }}
app.kubernetes.io/part-of: straits-air
app.kubernetes.io/component: {{ .component }}
app.kubernetes.io/version: {{ .version | quote }}
{{- end -}}
