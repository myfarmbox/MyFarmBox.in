window.MFBBasket = (() => {
  const key = "mfb-india-cart-v1";
  function read() {
    try {
      const lines = JSON.parse(localStorage.getItem(key) || "[]");
      const clean = Array.isArray(lines) ? lines.filter(line =>
        typeof line?.variant === "string" && Number.isInteger(line.quantity) && line.quantity > 0) : [];
      try { return window.MFBPreparation ? MFBPreparation.group(clean) : clean; } catch { return clean; }
    } catch {
      return [];
    }
  }
  function write(lines) {
    localStorage.setItem(key, JSON.stringify(lines));
    refresh();
  }
  function refresh() {
    const count = read().reduce((total, line) => total + line.quantity, 0);
    document.querySelectorAll("[data-cart-count]").forEach(node => node.textContent = count);
  }
  window.addEventListener("pageshow", refresh);
  window.addEventListener("storage", refresh);
  return { read, write, refresh };
})();
