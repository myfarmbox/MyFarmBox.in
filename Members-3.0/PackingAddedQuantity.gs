// Added packing items accept an optional measured quantity in the line's kg/L/pcs/bunch unit.
// Legacy clients that send only whole-pack quantity still leave actual blank for weighing.
function packingAddedActual_(input, unit) {
  if (!Object.prototype.hasOwnProperty.call(input, 'actual')) return null;
  const actual = stockQuantity_(input.actual);
  if (['pcs', 'bunch'].includes(unit) && !Number.isInteger(actual))
    throw new Error('Enter whole pieces or bunches');
  return actual;
}
