"use strict";
window.MFBPending = (() => {
  const counts = new WeakMap();

  function start(...elements) {
    const targets = elements.filter(Boolean);
    for (const element of targets) {
      counts.set(element, (counts.get(element) || 0) + 1);
      element.setAttribute("data-mfb-pending", "");
    }
    let finished = false;
    return () => {
      if (finished) return;
      finished = true;
      for (const element of targets) {
        const remaining = counts.get(element) - 1;
        if (remaining) counts.set(element, remaining);
        else {
          counts.delete(element);
          element.removeAttribute("data-mfb-pending");
        }
      }
    };
  }

  return { start };
})();
