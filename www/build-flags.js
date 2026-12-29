// The Sideloadly test build overwrites this file to unlock Premium, because a sideloaded app can't use the App Store.
// It must stay false here: scripts/check-ios.mjs --store stops an App Store build otherwise.
window.__PANTRY_TEST_PRO = false;
