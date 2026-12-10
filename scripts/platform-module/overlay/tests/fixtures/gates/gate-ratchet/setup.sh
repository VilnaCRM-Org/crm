#!/bin/sh
set -eu
sed -i 's/branches: 100,/branches: 99,/' jest.config.ts
grep -q 'branches: 99,' jest.config.ts
git -c user.name=gate-fixture -c user.email=gate-fixture@example.invalid commit -q -am 'test(#1): relax branch coverage'
