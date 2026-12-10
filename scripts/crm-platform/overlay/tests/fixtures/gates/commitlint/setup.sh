#!/bin/sh
set -eu
git -c user.name=gate-fixture -c user.email=gate-fixture@example.invalid commit -q --allow-empty -m 'Updated stuff'
