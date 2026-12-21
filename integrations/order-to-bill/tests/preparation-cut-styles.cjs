const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const preparation = require('../../../assets/preparation.js');

const config = { version: 1, peeled: true, chopped: true, peelRate: 1000, chopRate: 2000 };
const variant = { id: 'carrot-250', unit: 'g', net: 250, price: 2400 };
const context = {
  MFBPreparation: preparation,
  prepConfigForMarket_: () => config,
  prepLine_(product, pack, quantity, input) {
    const quote = preparation.quote(pack, quantity, input, product.preparation);
    return {
      preparation: quote.name,
      preparationRate: quote.rate,
      preparationValue: quote.preparation,
      produceValue: quote.produce,
      value: quote.total,
    };
  },
};
vm.createContext(context);
vm.runInContext(fs.readFileSync(
  require('node:path').join(__dirname, '../backend/PreparationCutStyles.gs'), 'utf8',
), context);

const row = { Cut_Styles_IN: ' shredded, DICED, shredded, unknown ' };
const settings = context.preparationWithCutStyles_(row, 'IN');
assert.deepEqual(settings.cutStyles, ['shredded', 'diced']);
assert.equal(context.preparationWithCutStyles_(row, 'SG'), config);
assert.equal(context.preparationWithCutStyles_({}, 'IN'), config);

const shredded = { peeled: true, chopped: true, cutStyle: 'shredded' };
const diced = { peeled: true, chopped: true, cutStyle: 'diced' };
const oldChop = { peeled: false, chopped: true };
const products = [{ preparation: settings }, { preparation: config }];
for (const [input, label] of [[shredded, 'Shredded'], [diced, 'Diced (Cubes)'], [oldChop, 'Chopped']]) {
  const line = context.prepLineWithCutStyle_(products[0], variant, 2, input);
  assert.deepEqual({ ...line }, {
    preparation: label,
    preparationRate: 2000,
    preparationValue: 1000,
    produceValue: 4800,
    value: 5800,
  });
  assert.deepEqual(preparation.actual({ price: variant.price, net: 0.25, ...line }, 0.4),
    { value: 4640, produceValue: 3840, preparationValue: 800 });
}
assert.throws(() => context.prepLineWithCutStyle_(products[1], variant, 1, diced), /no longer available/);
assert.throws(() => preparation.choice({ ...diced, chopped: false }), /Invalid cut style/);
assert.throws(() => preparation.choice({ ...diced, cutStyle: 'sliced' }), /Invalid cut style/);
const groups = preparation.group([shredded, diced, oldChop, shredded].map(input => ({
  variant: variant.id, quantity: 1, preparation: input,
})));
assert.deepEqual(groups.map(line => [preparation.name(line.preparation), line.quantity]),
  [['Shredded', 2], ['Diced (Cubes)', 1], ['Chopped', 1]]);
console.log('PASS cut styles, legacy Chopped, pricing, per-product opt-in and separate order lines');
