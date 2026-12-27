#!/usr/bin/env bash
# Renders the Helm chart with each values file and checks what the API pod needs to run with a
# read-only root filesystem. Needs `helm` only: no cluster, no secrets (the --set values below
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

exit "$status"
