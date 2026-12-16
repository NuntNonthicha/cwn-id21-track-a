#!/usr/bin/env sh
# M3 · validation → results/train/val_predictions.jsonl (implementation: ai/train/train.py eval-val)
exec python3 "$(dirname "$0")/../train/train.py" eval-val "$@"
