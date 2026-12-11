#!/bin/sh
set -eu
mv gpl-package node_modules/gate-fixture-gpl
node -e "const fs=require('fs');const p=JSON.parse(fs.readFileSync('package.json','utf8'));p.dependencies={...(p.dependencies||{}),'gate-fixture-gpl':'1.0.0'};fs.writeFileSync('package.json',JSON.stringify(p,null,2)+'\\n');"
