'use strict';
var MFBPackingAddedQuantity = (() => {
  function settings(variant) {
    const original = String(variant.unit || '').toLowerCase();
    const unit = ({g:'kg', ml:'L', kg:'kg', l:'L', pcs:'pcs', bunch:'bunch'})[original];
    const net = Number(variant.net) / (['g','ml'].includes(original) ? 1000 : 1);
    const packs = Number(variant.min || 1);
    if (!unit || !Number.isFinite(net) || net <= 0 || !Number.isInteger(packs) || packs < 1)
      throw Error('This product needs a valid pack size and unit.');
    const whole = ['pcs','bunch'].includes(unit);
    return {unit, net, packs, min:whole ? '1' : '0.001', step:whole ? '1' : '0.001', value:net*packs};
  }
  function request(variant, raw) {
    const config = settings(variant), actual = Number(raw);
    if (raw === null || String(raw).trim() === '' || !Number.isFinite(actual) || actual <= 0 || actual > 1000000)
      throw Error('Enter a positive actual quantity in '+config.unit+'.');
    if (['pcs','bunch'].includes(config.unit) && !Number.isInteger(actual))
      throw Error('Enter whole pieces or bunches.');
    if (Math.abs(actual*1000-Math.round(actual*1000)) > 0.00001)
      throw Error('Use up to three quantity decimals.');
    // The catalogue pack snapshot stays intact; actual is the measured billing quantity.
    return {variant:variant.id, quantity:config.packs, actual};
  }
  return {settings, request};
})();
if (typeof module !== 'undefined') module.exports=MFBPackingAddedQuantity;
