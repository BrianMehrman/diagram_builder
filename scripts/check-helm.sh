#!/usr/bin/env bash
# Renders the Helm chart with each values file and checks what the API pod needs to run with a
# read-only root filesystem, and that the secret scan settings reach the pod. Needs `helm` only: no cluster, no secrets (the --set values below
# are placeholders that make the production-mode checks of the chart pass).
set -euo pipefail

cd "$(dirname "$0")/.."
chart=helm/diagram-builder
status=0

for values in "" values.docker-desktop.yaml values.production.yaml; do
  label="${values:-values.yaml}"
  args=(--set api.secrets.testUserEmail=check@example.com --set api.secrets.testUserPassword=placeholder)
  [ -n "$values" ] && args+=(-f "$chart/$values")

  if ! rendered=$(helm template check "$chart" "${args[@]}" --show-only templates/api/deployment.yaml 2>&1); then
    echo "FAIL $label: helm template failed"
    echo "$rendered"
    status=1
    continue
  fi

  for needle in "mountPath: /tmp" "mountPath: /app/packages/api/logs" "sizeLimit:"; do
    if ! grep -q -- "$needle" <<<"$rendered"; then
      echo "FAIL $label: the API deployment has no '$needle'"
      status=1
    fi
  done
  [ "$status" -eq 0 ] && echo "ok   $label"
done

# expect_config LABEL LINE [helm arguments]: the API ConfigMap must contain LINE
expect_config() {
  local label="$1" line="$2" rendered
  shift 2
  rendered=$(helm template check "$chart" --set api.secrets.testUserEmail=check@example.com \
    --set api.secrets.testUserPassword=placeholder "$@" --show-only templates/api/configmap.yaml) || true
  if grep -qF -- "$line" <<<"$rendered"; then
    echo "ok   $label"
  else
    echo "FAIL $label: the API ConfigMap has no '$line'"
    status=1
  fi
}
off=api.config.enableSecretScanning
expect_config "secret scan on by default" 'ENABLE_SECRET_SCANNING: "true"'
expect_config "secret scan on when unset" 'ENABLE_SECRET_SCANNING: "true"' --set "$off=null"
expect_config "secret scan off" 'ENABLE_SECRET_SCANNING: "false"' --set "$off=false"
expect_config "secret action default" 'SECRET_ACTION: "warn"'
expect_config "secret action set" 'SECRET_ACTION: "fail"' --set api.config.secretAction=fail

exit "$status"
