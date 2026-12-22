(() => {
  'use strict';

  const preference = document.querySelector('#usage-preference');
  const input = document.querySelector('#allow-usage-analytics');
  const status = document.querySelector('#usage-status');
  const storageKey = 'mfb.usage-opt-out';

  try {
    const browserOptOut = navigator.globalPrivacyControl || navigator.doNotTrack === '1';
    input.checked = !browserOptOut && localStorage.getItem(storageKey) !== '1';
    if (browserOptOut) {
      input.disabled = true;
      status.textContent = 'Your browser privacy setting turns usage analytics off.';
    }
  } catch {
    input.disabled = true;
    status.textContent = 'Browser storage is unavailable, so usage analytics is off.';
  }

  preference.hidden = false;
  input.addEventListener('change', () => {
    try {
      if (input.checked) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, '1');
      status.textContent = 'Preference saved for this browser.';
    } catch {
      input.checked = !input.checked;
      status.textContent = 'Your browser could not save this preference.';
    }
  });
})();
