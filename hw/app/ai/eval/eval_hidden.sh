#!/usr/bin/env sh
# C2 · hidden set → results/quality/{baseline_,}predictions.jsonl (implementation: ai/loadgen/loadgen.py eval)
exec python3 "$(dirname "$0")/../loadgen/loadgen.py" eval "$@"
