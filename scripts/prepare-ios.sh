#!/bin/bash
# Creates the Xcode project with every iPhone setting. All builds use this one script.
#   scripts/prepare-ios.sh test    Premium unlocked, for Sideloadly only
#   scripts/prepare-ios.sh store   for TestFlight and the App Store
# BUILD_NO = build number (must go up with every TestFlight upload).
set -euo pipefail
cd "$(dirname "$0")/.."
MODE="${1:?use: prepare-ios.sh test|store}"
VERSION=$(node -p "require('./package.json').version")
case "$MODE" in
  test) echo 'window.__PANTRY_TEST_PRO = true;' > www/build-flags.js ;;
  store) node scripts/check-ios.mjs --store ;;
  *) echo "Unknown mode: $MODE"; exit 1 ;;
esac
node scripts/check-ios.mjs

[ -d ios ] || npx cap add ios
# The App Store subscription code (StoreKit 2) needs iOS 15.
sed -i.bak "s/platform :ios, '1[0-4][.0-9]*'/platform :ios, '15.0'/" ios/App/Podfile
sed -i.bak 's/IPHONEOS_DEPLOYMENT_TARGET = 1[0-4][.0-9]*;/IPHONEOS_DEPLOYMENT_TARGET = 15.0;/' ios/App/App.xcodeproj/project.pbxproj
npx cap sync ios
# The Play Store pictures belong to the website, not the app.
rm -rf ios/App/App/public/play

ASSETS=ios/App/App/Assets.xcassets
cp resources/AppIcon-1024.png "$ASSETS/AppIcon.appiconset/AppIcon-512@2x.png"
for f in "$ASSETS"/Splash.imageset/*.png; do cp resources/splash-2732.png "$f"; done

PLIST=ios/App/App/Info.plist
put() { /usr/libexec/PlistBuddy -c "Delete :$1" "$PLIST" 2>/dev/null || true; /usr/libexec/PlistBuddy -c "Add :$1 $2 $3" "$PLIST"; }
put NSCameraUsageDescription string "Take photos of your ingredients, recipes or dishes."
put NSPhotoLibraryUsageDescription string "Pick photos of your ingredients, recipes or dishes."
# White clock and battery on the violet top bar.
put UIStatusBarStyle string UIStatusBarStyleLightContent
put ITSAppUsesNonExemptEncryption bool false
put CFBundleShortVersionString string "$VERSION"
put CFBundleVersion string "${BUILD_NO:-1}"
plutil -convert json -o build-plist.json "$PLIST"
node scripts/check-ios.mjs --plist build-plist.json
