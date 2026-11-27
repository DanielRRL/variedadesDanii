#!/bin/bash
set -e

echo "=== Variedades Danni — Deploy a Railway ==="

echo ""
echo "→ Verificando Railway CLI..."
railway version

echo ""
echo "→ Verificando plan de infraestructura..."
railway config plan --detailed-exit-code || {
  echo "El plan de IaC tiene cambios pendientes. Revisa railway config plan antes de desplegar."
  exit 1
}

echo ""
echo "→ Desplegando backend..."
railway redeploy --from-source --service variedadesDaniiBackendVD --yes

echo ""
echo "→ Desplegando frontend..."
railway redeploy --from-source --service variedadesDaniiFrontendVD --yes

echo ""
echo "→ Estado de deployments:"
railway deployment list --service variedadesDaniiBackendVD --limit 1
railway deployment list --service variedadesDaniiFrontendVD --limit 1

echo ""
echo "✓ Deploy solicitado"
