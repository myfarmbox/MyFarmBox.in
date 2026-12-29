'use strict';

(() => {
  const byId = id => document.getElementById(id);
  const work = byId('teamWork');
  const menu = byId('team-account');
  const workspaces = byId('team-workspaces');
  const quick = work.querySelector('.team-quick');
  const items = document.querySelectorAll('[data-permission]');
  const metrics = byId('teamCycleMetrics');
  const date = byId('teamCycleDate');
  const formatDate = new Intl.DateTimeFormat('en-IN', {
    weekday: 'long', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata',
  });
  const countFields = [
    [byId('teamCycleOrders'), 'orders'],
    [byId('teamCyclePacking'), 'awaitingPacking'],
    [byId('teamCycleReady'), 'ready'],
  ];
  let cycleRequest = 0;

  async function loadCycle() {
    const request = ++cycleRequest;
    metrics.hidden = true;
    date.textContent = 'Loading delivery cycle…';
    try {
      const snapshot = await MFB.api('operationsDashboard');
      if (request !== cycleRequest || work.hidden) return;
      if (!Array.isArray(snapshot?.cycles) || !/^\d{4}-\d{2}-\d{2}$/.test(snapshot.today)) {
        throw new Error('Incomplete delivery snapshot');
      }
      const next = snapshot.cycles
        .filter(cycle => /^\d{4}-\d{2}-\d{2}$/.test(cycle.date) && cycle.date >= snapshot.today)
        .sort((a, b) => a.date.localeCompare(b.date))[0];
      if (!next) {
        date.textContent = 'No upcoming delivery';
        return;
      }
      for (const [node, field] of countFields) {
        const value = next[field];
        node.textContent = Number.isInteger(value) && value >= 0 ? String(value) : '—';
      }
      date.textContent = formatDate.format(new Date(next.date + 'T12:00:00+05:30'));
      metrics.hidden = false;
    } catch {
      if (request === cycleRequest && !work.hidden) date.textContent = 'Delivery summary unavailable';
    }
  }

  MFB.auth(() => {
    const access = window.MFBTeamAccess?.current;
    for (const item of document.querySelectorAll('[data-owner]')) item.hidden = access?.owner !== true;
    if (!access?.allowed) return;
    for (const item of items) {
      item.hidden = !access.menus.includes(item.dataset.permission);
    }
    quick.hidden = !quick.querySelector('.team-card:not([hidden])');
    workspaces.hidden = !workspaces.querySelector('li:not([hidden])');
    byId('teamBrowse').hidden = workspaces.hidden;
    work.querySelector('.team-empty').hidden = !workspaces.hidden;
    work.hidden = false;
    byId('googleLogin').hidden = true;
    byId('logout').hidden = false;
    if (access.menus.includes('packing')) void loadCycle();
  });

  document.addEventListener('mfb:team-access', event => {
    cycleRequest++;
    metrics.hidden = true;
    if (!event.detail?.allowed) menu.open = false;
  });

  window.addEventListener('pageshow', event => {
    if (event.persisted && !work.hidden && window.MFBTeamAccess?.current?.menus.includes('packing')) {
      void loadCycle();
    }
  });

  byId('teamBrowse').addEventListener('click', () => {
    workspaces.open = true;
    workspaces.querySelector('summary').focus({preventScroll: true});
  });
  byId('teamAccountLink').addEventListener('click', () => {
    menu.open = true;
    menu.querySelector('summary').focus({preventScroll: true});
  });
  menu.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !menu.open) return;
    menu.open = false;
    menu.querySelector('summary').focus();
  });
  byId('logout').onclick = async () => {
    await MFB.signout();
    location.reload();
  };
})();

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('sw.js', {scope: './'}).catch(() => {});
}
