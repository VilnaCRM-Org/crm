#!/bin/sh
set -eu
key=$(node -e 'const map = require("./config/source-exports.json");
const key = Object.keys(map).find((k) => !k.includes("*") && /\.tsx?$/.test(map[k]));
delete map[key];
require("fs").writeFileSync("config/source-exports.json", JSON.stringify(map, null, 2) + "\n");
process.stdout.write(key);')
rm -f "api/$(printf '%s\n' "$key" | sed 's|^\./||; s|/|-|g').api.md"
git -c user.name=gate-fixture -c user.email=gate-fixture@example.invalid commit -q -am "refactor(#1): drop the $key export"
