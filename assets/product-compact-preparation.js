/* Harvest choices use the same quantities, prices and preparation payload as checkout. */
(function(root, factory) {
  if (typeof module !== 'undefined') module.exports = factory;
  else root.createCompactProductPreparationPicker = factory;
})(typeof window !== 'undefined' ? window : globalThis, function(doc, P) {
  function control(variant, config, input, onChange, productName) {
    const choices = [{ id: 'whole', selection: P.choice(null) }];
    if (P.weight(variant) !== null && config?.version === 1 && !config.error) {
      if (config.peeled) choices.push({ id: 'peeled', selection: { peeled: true, chopped: false } });
      const cuts = P.cutStyles(config);
      if (config.chopped && (!cuts.length || P.name(input) === 'Chopped')) {
        choices.push({ id: 'chopped', selection: { peeled: true, chopped: true }, legacy: cuts.length > 0 });
      }
      for (const cutStyle of ['shredded', 'diced']) {
        if (cuts.includes(cutStyle)) {
          choices.push({ id: cutStyle, selection: { peeled: true, chopped: true, cutStyle } });
        }
      }
    }
    if (choices.length === 1) return null;

    const element = doc.createElement('div');
    element.className = 'preparation-choices';
    element.setAttribute('role', 'group');
    element.setAttribute('aria-label', 'Preparation for ' + productName);

    let current = choices.find(option => P.key(option.selection) === P.key(input)) || choices[0];
    const buttons = new Map();
    function choose(id) {
      const next = choices.find(option => option.id === id);
      if (!next || next === current || next.legacy) return;
      current = next;
      for (const option of choices) {
        const button = buttons.get(option.id);
        button.setAttribute('aria-pressed', String(option === current));
        button.hidden = Boolean(option.legacy && option !== current);
      }
      onChange(current.selection);
    }

    for (const option of choices) {
      const button = doc.createElement('button');
      button.type = 'button';
      button.textContent = P.displayName(option.selection);
      button.setAttribute('aria-pressed', String(option === current));
      button.onclick = () => choose(option.id);
      element.append(button);
      buttons.set(option.id, button);
    }
    return { element, choices, choose };
  }
  return { control };
});
