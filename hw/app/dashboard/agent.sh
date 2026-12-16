#!/usr/bin/env sh
# On the rented host: JSON of nvidia-smi + train logs + eval progress for the dashboard (implementation: ai/loadgen/loadgen.py dashboard-agent)
exec python3 "$(dirname "$0")/../ai/loadgen/loadgen.py" dashboard-agent "$@"
