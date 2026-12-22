'use strict';

(() => {
  const work = document.getElementById('teamWork');
  const menu = document.querySelector('.team-menu');
  const cards = [...work.querySelectorAll('[data-permission]')];
  const groups = work.querySelectorAll('.team-group');

  MFB.auth(() => {
    const access = window.MFBTeamAccess?.current;
    if (!access?.allowed) return;

    for (const card of cards) {
      card.hidden = !access.menus.includes(card.dataset.permission);
    }
    for (const group of groups) {
      group.hidden = !group.querySelector('.team-card:not([hidden])');
    }
    work.querySelector('.team-empty').hidden = cards.some(card => !card.hidden);
    work.hidden = false;
    document.getElementById('googleLogin').hidden = true;
    document.getElementById('logout').hidden = false;
  });

  document.addEventListener('mfb:team-access', event => {
    if (!event.detail?.allowed) menu.open = false;
  });

  menu.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !menu.open) return;
    menu.open = false;
    menu.querySelector('summary').focus();
  });

  document.getElementById('logout').onclick = async () => {
    await MFB.signout();
    location.reload();
  };
})();

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('sw.js', {scope: './'}).catch(() => {});
}
