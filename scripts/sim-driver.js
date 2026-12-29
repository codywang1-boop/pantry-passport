// Goes through the app by itself inside Apple's iPhone Simulator. scripts/sim-test.sh adds it to the
// simulator copy only; it is never part of www/ or of the .ipa. It uses the free recipe book, never the AI.
// It talks to sim-test.sh through the log: "SIMTEST ok|FAIL|shot|done ...".
(async () => {
  const say = t => console.log('SIMTEST ' + t);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const PAUSE = window.__SIM_PAUSE ?? 5000; // time for sim-test.sh to take the picture
  const $ = id => document.getElementById(id);
  const until = async (f, ms = 30000) => { const end = Date.now() + ms; for (;;) { try { if (f()) return true; } catch (e) {} if (Date.now() > end) return false; await wait(100); } };
  const check = (ok, what) => say((ok ? 'ok ' : 'FAIL ') + what);
  const shot = async name => { await wait(Math.min(PAUSE, 700)); say('shot ' + name); await wait(PAUSE); };
  const phase = localStorage.getItem('sim_phase') || '1';
  try {
    await aiReady;
    if (phase === '1') {
      check(IPHONE, 'the page knows it is the iPhone app');
      const cam = await Promise.race([Capacitor.Plugins.PantryNativeIOS.cameraState(), wait(10000)]);
      check(cam && ['ask', 'granted', 'blocked'].includes(cam.camera), 'Swift answers about the camera: ' + JSON.stringify(cam));
      check(await until(() => BILL.message || BILL.ready), 'Swift answers about Premium: ' + JSON.stringify(BILL));
      check(!isPremium(), 'Premium is locked');
      await shot('1-home');
      $('ingInput').value = 'eggs, tomatoes, rice'; $('goBtn').click();
      check(await until(() => /Tomato & Egg Stir-fry/.test($('results').textContent)), 'the recipe book finds dishes');
      await shot('2-dishes');
      document.querySelector('#results .dish').click(); await until(() => $('copyList'), 3000);
      if ($('copyList')) { $('copyList').click(); check(await until(() => /copied/.test($('sheetStatus').textContent), 5000), 'shopping list copied'); }
      else check(false, 'the first dish has a shopping list');
      await shot('3-dish'); closeSheet();
      openPaywall(); check(!/Google|Android/.test($('paywall').textContent), 'Premium window has iPhone wording');
      await shot('4-premium'); closeSheet();
      showView('mine'); openForm(null);
      $('fName').value = 'Simulator soup'; $('fIngs').value = '2 cups rice'; $('fSteps').value = 'Cook.'; $('fSave').click();
      check(await until(() => /Simulator soup/.test($('mineList').textContent), 5000), 'own recipe saved');
      await shot('5-my-recipes');
      localStorage.setItem('sim_phase', '2');
    } else {
      check(await until(() => /Simulator soup/.test($('mineList').textContent), 10000), 'own recipe is still there after closing the app');
      check(/egg/.test($('chips').textContent), 'ingredients are still there after closing the app');
      showView('mine'); await shot('6-reopened');
    }
    check(document.documentElement.scrollWidth <= innerWidth, 'nothing runs off the screen');
  } catch (e) { say('FAIL ' + (e && e.message || e)); }
  say('done ' + phase);
})();
