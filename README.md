# Pantry Passport — iPhone app

**Web app link (any iPhone):** https://codywang1-boop.github.io/pantry-passport/ — open in Safari, tap Share → Add to Home Screen. Every push to `main` updates it automatically.

Same app as the web version, wrapped for iPhone with Capacitor. It's built the same way as StrideBeat: Codemagic builds it on a cloud Mac, and Sideloadly installs it.

## What works on the iPhone right away
- Type ingredients, pick a food culture and get dishes from the built-in recipe book (64 dishes, 14 food cultures)
- My recipes: type your own recipes, edit or delete them, and add a photo of the dish (saved on the phone)
- Saved recipes, shopping list

## What needs the AI server (optional, see the last section)
- AI dish search with unlimited "More dishes"
- Reading ingredients from a photo
- Scanning a recipe from a photo

## How the iPhone version works
- The page is the same `www/` as the website. `www/ios-bridge.js` gives it the functions that Kotlin gives it on Android.
- `plugins/pantry-native`: Swift code for the Premium subscription (App Store), camera permission and copying the shopping list.
- `scripts/prepare-ios.sh`: every iPhone setting. All builds use it.
- `node scripts/check-ios.mjs` stops a build when something is missing on iPhone. `npm test` runs the page with a pretend iPhone.

## Build the .ipa (no Mac needed)
Push to a branch named `ios-<version>`. GitHub Actions tests it, builds it and puts `PantryPassport.ipa` in the release `ios-test`. A push to `main` goes to `ios-latest`.
These are test builds with Premium unlocked. Never send them to Apple; the App Store build is `ios-testflight` in `codemagic.yaml`.

## Install on your iPhone
1. Plug the iPhone into the PC and open **Sideloadly**.
2. Drag in `PantryPassport.ipa` and sign in with your Apple ID. Then tap Start.
3. On the iPhone, open Settings → General → VPN & Device Management → trust your Apple ID.
4. With a free Apple ID the app works for 7 days, then reinstall it with Sideloadly. A paid Apple Developer account ($99 a year) is needed for TestFlight and the App Store.

## Turn on AI (optional)
You pay Anthropic per use, usually a few cents per search or scan.
1. Make an API key at console.anthropic.com (Settings → API keys) and add some credit.
2. Make a free Cloudflare account. Then, in this folder's `ai-server`, run:
   ```
   npx wrangler login
   npx wrangler secret put ANTHROPIC_API_KEY    (paste the key)
   npx wrangler secret put APP_KEY              (make up a long password)
   npx wrangler deploy
   ```
   It prints an address like `https://pantry-passport-ai.<you>.workers.dev`.
3. Open `www/ai-bridge.js` and fill in `AI_URL` (that address) and `APP_KEY` (the same password).
4. Upload the changed file to GitHub and run the Codemagic build again.

Never put the Anthropic key itself in the app. It stays on the server.
