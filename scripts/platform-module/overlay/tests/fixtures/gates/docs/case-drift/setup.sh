#!/bin/sh
set -eu
printf '\nexport const gateFixtureDrift = 1;\n' >> src/config/zod.ts
git -c user.name=gate-fixture -c user.email=gate-fixture@example.invalid commit -q -am 'feat(#1): change a significant surface'
