/* iPhone only. Gives the page the same window.PantryNative that MainActivity.kt gives it on Android.
 * On the website and on Android this file does nothing.
 * Swift side: plugins/pantry-native. scripts/check-ios.mjs fails the build if a function is missing here. */
(function () {
  const Cap = window.Capacitor;
  if (!Cap || !Cap.isNativePlatform || !Cap.isNativePlatform()) return;
  const IOS = (Cap.Plugins || {}).PantryNativeIOS;
  const call = (name, arg) => { try { const p = IOS[name](arg); p.catch(() => {}); return p; } catch (e) { return Promise.reject(e); } };
  const quiet = (name, arg) => { call(name, arg).catch(() => {}); };

  // ---- Premium (App Store subscription) ----
  const TEST = window.__PANTRY_TEST_PRO === true;
  let billing = { ready: false, premium: TEST, pending: false, trialDays: 0, message: '' };
  if (IOS && !TEST) IOS.addListener('billing', d => {
    billing = d;
    if (window.__pantryBilling) window.__pantryBilling(d);
  });

  // ---- Camera: iOS shows a black camera when it is blocked, so say how to turn it on ----
  let camera = 'ask';
  const checkCamera = () => { call('cameraState').then(r => { camera = r.camera; }).catch(() => {}); };
  checkCamera();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    checkCamera();
    if (!TEST) quiet('billingRefresh');
  });
  document.addEventListener('change', checkCamera, true); // right after the first photo question

  // ---- Copy shopping list ----
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: text => call('copyText', { text }) } });

  window.PantryNative = {
    isIphone: () => true,
    cameraBlocked: () => camera === 'blocked',
    billingState: () => JSON.stringify(billing),
    billingRefresh: () => quiet('billingRefresh'),
    billingRestore: () => quiet('billingRestore'),
    billingBuy: () => quiet('billingBuy'),
    manageSubscription: () => quiet('manageSubscription'),
  };
  document.documentElement.classList.add('iphone');
})();
