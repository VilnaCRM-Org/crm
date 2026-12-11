#!/bin/sh
set -eu
printf 'aws_access_key_id = AKIA%s\n' 'Q7Z3M2X4K6W5P3Y2' > gate-fixture-leak.txt
git add gate-fixture-leak.txt
git -c user.name=gate-fixture -c user.email=gate-fixture@example.invalid commit -q -m 'chore(#1): add a seeded credential'
