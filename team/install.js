'use strict';

(() => {
  const install = document.getElementById('teamInstall');
  const button = document.getElementById('teamInstallButton');
  const help = document.getElementById('teamInstallHelp');
  const standalone = window.matchMedia('(display-mode: standalone)');
  let installPrompt = null;

  function updateVisibility() {
    install.hidden = standalone.matches || navigator.standalone === true;
  }

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installPrompt = event;
  });

  window.addEventListener('appinstalled', () => {
    installPrompt = null;
    install.hidden = true;
  });

  button.addEventListener('click', async () => {
    if (installPrompt) {
      const prompt = installPrompt;
      installPrompt = null;
      help.hidden = true;
      button.setAttribute('aria-expanded', 'false');
      try {
        await prompt.prompt();
        return;
      } catch {
        // Use browser instructions if the native prompt is unavailable.
      }
    }
    help.hidden = !help.hidden;
    button.setAttribute('aria-expanded', String(!help.hidden));
  });

  standalone.addEventListener('change', updateVisibility);
  updateVisibility();
})();
