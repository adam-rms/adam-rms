{{- define "adamrms.fullname" -}}
{{- if contains "adamrms" .Release.Name -}}
{{- .Release.Name | trunc 50 | trimSuffix "-" -}}
{{- else -}}
{{- printf "%s-adamrms" .Release.Name | trunc 50 | trimSuffix "-" -}}
{{- end -}}
{{- end -}}

{{- define "adamrms.labels" -}}
app.kubernetes.io/name: adamrms
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/version: {{ .Values.image.tag | default .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
helm.sh/chart: {{ printf "%s-%s" .Chart.Name .Chart.Version }}
{{- end -}}

{{- define "adamrms.selectorLabels" -}}
app.kubernetes.io/name: adamrms
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end -}}

{{/* The address AdamRMS is told it is served at, or empty */}}
{{- define "adamrms.rootUrl" -}}
{{- if .Values.rootUrl -}}
{{- .Values.rootUrl | trimSuffix "/" -}}
{{- else if and .Values.ingress.enabled .Values.ingress.host -}}
{{- printf "%s://%s" (ternary "https" "http" .Values.ingress.tls.enabled) .Values.ingress.host -}}
{{- end -}}
{{- end -}}

{{/* Name and key of the Secret that holds the database password AdamRMS connects with */}}
{{- define "adamrms.databaseSecretName" -}}
{{- if and (not .Values.mysql.enabled) .Values.externalDatabase.existingSecret -}}
{{- .Values.externalDatabase.existingSecret -}}
{{- else -}}
{{- include "adamrms.fullname" . -}}
{{- end -}}
{{- end -}}

{{- define "adamrms.databaseSecretKey" -}}
{{- if and (not .Values.mysql.enabled) .Values.externalDatabase.existingSecret -}}
{{- .Values.externalDatabase.existingSecretPasswordKey -}}
{{- else -}}
database-password
{{- end -}}
{{- end -}}

{{/* A password from values, else the one already in the cluster, else a new random one */}}
{{- define "adamrms.password" -}}
{{- $existing := lookup "v1" "Secret" .root.Release.Namespace (include "adamrms.fullname" .root) -}}
{{- if .value -}}
{{- .value | b64enc -}}
{{- else if and $existing $existing.data (index $existing.data .key) -}}
{{- index $existing.data .key -}}
{{- else -}}
{{- randAlphaNum 40 | b64enc -}}
{{- end -}}
{{- end -}}
