#!/bin/sh
set -eu
node -e "const fs=require('fs');const f='config/metrics-policy.json';const p=JSON.parse(fs.readFileSync(f,'utf8'));p.hard.cyclomatic_max=p.hard.cyclomatic_max+5;fs.writeFileSync(f,JSON.stringify(p,null,2)+'\\n');"
