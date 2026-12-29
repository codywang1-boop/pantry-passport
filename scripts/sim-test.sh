#!/bin/bash
# Runs the real iPhone app in Apple's Simulator, with Premium locked like in the App Store. Needs a Mac (GitHub has one).
# Pictures and the log go to sim-out/.
set -euo pipefail
cd "$(dirname "$0")/.."
APP_ID=com.codywang.pantrypassport
mkdir -p sim-out
bash scripts/prepare-ios.sh store
cp scripts/sim-driver.js ios/App/App/public/
node -e "const f='ios/App/App/public/index.html',fs=require('fs');const p=fs.readFileSync(f,'utf8');if(!p.includes('</body>'))process.exit(1);fs.writeFileSync(f,p.replace('</body>','<script src=\"sim-driver.js\"></script></body>'))"

# Smallest-looking iPhone first (SE), else any iPhone.
DEVICE=$(xcrun simctl list devices available -j | node -e "
const d=Object.entries(JSON.parse(require('fs').readFileSync(0,'utf8')).devices).filter(([r])=>/iOS/.test(r)).flatMap(([r,l])=>l.map(x=>({...x,r}))).filter(x=>/^iPhone/.test(x.name));
const p=d.find(x=>/SE/.test(x.name))||d[0]; if(!p)process.exit(1); console.error('Simulator: '+p.name+' '+p.r.split('.').pop()); console.log(p.udid)")
xcrun simctl boot "$DEVICE" || true   # starts up while the app is being built

(cd ios/App && xcodebuild -workspace App.xcworkspace -scheme App -configuration Debug -sdk iphonesimulator \
  -destination "id=$DEVICE" -derivedDataPath ../../build-sim CODE_SIGNING_ALLOWED=NO build) > sim-out/xcodebuild.log 2>&1 \
  || { grep -E "error:" sim-out/xcodebuild.log | sort -u | head -10 | sed 's/^/::error::/'; exit 1; }
xcrun simctl bootstatus "$DEVICE" -b
xcrun simctl install "$DEVICE" build-sim/Build/Products/Debug-iphonesimulator/App.app

run() { # opens the app, takes each picture the driver asks for, waits for "done"
  local log="sim-out/run-$1.log" seen=0 line
  : > "$log"
  xcrun simctl launch --console-pty "$DEVICE" "$APP_ID" > "$log" 2>&1 &
  for _ in $(seq 1 360); do
    line=$(tr -d '\r' < "$log" | grep -a -o 'SIMTEST .*' | sed -n "$((seen + 1))p" || true)
    if [ -z "$line" ]; then sleep 0.5; continue; fi
    seen=$((seen + 1)); echo "$line"
    case "$line" in
      "SIMTEST shot "*) xcrun simctl io "$DEVICE" screenshot "sim-out/${line#SIMTEST shot }.png" > /dev/null 2>&1 ;;
      "SIMTEST done $1"*) sleep 5; xcrun simctl terminate "$DEVICE" "$APP_ID" || true; return 0 ;;
      "SIMTEST done "*) echo "SIMTEST FAIL wrong run, the app forgot its data" >> "$log"; return 1 ;;
    esac
  done
  echo "SIMTEST FAIL the app did not finish run $1" >> "$log"; return 1
}
ok=0
run 1 && { xcrun simctl pbpaste "$DEVICE" | grep -q "Shopping list" || echo "SIMTEST FAIL the shopping list is not on the clipboard" >> sim-out/run-1.log; run 2; } || ok=1
if grep -a -h -o 'SIMTEST FAIL.*' sim-out/run-*.log | tr -d '\r' | sed 's/^/::error::/'; then ok=1; fi
exit $ok
