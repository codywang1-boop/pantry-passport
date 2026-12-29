// Stops the build when the iPhone app falls behind the Android app or breaks an App Store rule.
//   node scripts/check-ios.mjs                 code checks
//   node scripts/check-ios.mjs --store         also: Premium must not be unlocked for free
//   node scripts/check-ios.mjs --plist x.json  also: the finished app's settings
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8').replace(/\r\n/g, '\n');
const args = process.argv.slice(2);
const problems = [];
const must = (ok, text) => { if (!ok) problems.push(text); };

const page = read('www/index.html'), bridge = read('www/ios-bridge.js');
const swift = read('plugins/pantry-native/ios/Sources/PantryNativePlugin/PantryNativePlugin.swift');
const kotlin = read('android/app/src/main/java/com/pantrypassport/app/MainActivity.kt');

// 1. Everything Android's MainActivity.kt offers the page (and all the page asks for) exists on iPhone.
const android = [...kotlin.matchAll(/@JavascriptInterface\s+fun (\w+)/g)].map(m => m[1]);
must(android.length >= 4, 'Could not find the functions in MainActivity.kt. Did the code change?');
const asked = [...page.matchAll(/PantryNative\.(\w+)/g)].map(m => m[1]);
const offered = bridge.slice(bridge.indexOf('window.PantryNative = {'));
for (const f of new Set([...android, ...asked]))
  must(new RegExp(`^    ${f}:`, 'm').test(offered), `ios-bridge.js has no "${f}", so that feature would not work on iPhone.`);

// 2. The bridge and the Swift code agree.
for (const f of new Set([...bridge.matchAll(/(?:call|quiet)\('(\w+)'/g)].map(m => m[1]))) {
  must(swift.includes(`CAPPluginMethod(name: "${f}"`), `Swift does not list "${f}" in pluginMethods.`);
  must(swift.includes(`@objc func ${f}(`), `Swift has no function "${f}".`);
}

// 3. The page loads the iPhone parts in the right order.
const at = s => page.indexOf(`<script src="${s}"></script>`);
must(at('build-flags.js') > 0 && at('ios-bridge.js') > at('build-flags.js') && page.indexOf('const IN_APP') > at('ios-bridge.js'), 'index.html must load build-flags.js, then ios-bridge.js, before its own script.');
must(page.includes('if(IPHONE) CODE_OK = false;'), 'An access code could unlock Premium on iPhone. Apple does not allow that.');
must(!/google play|play store/i.test(bridge), 'ios-bridge.js mentions Google Play.');

// 4. Version. Android may be ahead for a while, so that is only a warning.
const version = JSON.parse(read('package.json')).version;
const droid = (read('android/app/build.gradle.kts').match(/versionName = "([^"]+)"/) || [])[1];
if (droid !== version) console.log(`Note: iPhone is ${version}, Android is ${droid}.`);

// 5. Every build uses the shared setup.
const magic = read('codemagic.yaml');
must(!/cap add ios|PlistBuddy/.test(magic + read('.github/workflows/ios.yml')), 'A build sets up iOS by itself. Use scripts/prepare-ios.sh.');
const store = magic.split('ios-testflight:')[1] || '';
must(store.includes('prepare-ios.sh store') && !store.includes('prepare-ios.sh test'), 'The TestFlight build must use "prepare-ios.sh store".');

if (args.includes('--store')) must(/__PANTRY_TEST_PRO = false;/.test(read('www/build-flags.js')), 'Premium is unlocked for free (www/build-flags.js).');

if (args.includes('--plist')) {
  const p = JSON.parse(readFileSync(args[args.indexOf('--plist') + 1], 'utf8'));
  for (const k of ['NSCameraUsageDescription', 'NSPhotoLibraryUsageDescription']) must(p[k], `Info.plist has no ${k}; iOS would crash the app.`);
  must(p.CFBundleShortVersionString === version, 'Info.plist has the wrong version.');
}

if (problems.length) {
  console.error('iPhone check FAILED:\n- ' + problems.join('\n- '));
  process.exit(1);
}
console.log(`iPhone check OK (${version}).`);
