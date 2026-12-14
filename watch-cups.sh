#!/usr/bin/env bash
# Silent cup watcher: prints only cups not seen before. State: ~/.battle-training-cups.seen
set -euo pipefail
STATE="${HOME}/.battle-training-cups.seen"
touch "$STATE"
curl -s -A "Mozilla/5.0" https://api.battle.training/api/ladders | python3 -c '
import json,sys,os
state=os.path.expanduser("~/.battle-training-cups.seen")
seen=set(open(state).read().split())
new=[]
for l in json.load(sys.stdin)["ladders"]:
    if l.get("kind")=="cup" and l["slug"] not in seen:
        new.append(l); seen.add(l["slug"])
open(state,"w").write("\n".join(sorted(seen)))
for l in new:
    print("NEW CUP:",l["slug"],l["name"],"status",l["status"],"prize",l.get("prize"),"starts",l.get("starts_at"),"ends",l.get("ends_at"))
'
