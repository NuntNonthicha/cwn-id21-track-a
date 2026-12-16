#!/usr/bin/env sh
# Live Training Dashboard on the local machine: 1280x720 page + capture every 20 s + scp to the rented host (implementation: ai/loadgen/loadgen.py dashboard)
exec python3 "$(dirname "$0")/../ai/loadgen/loadgen.py" dashboard "$@"
