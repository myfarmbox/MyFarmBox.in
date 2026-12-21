// Add cut styles to the existing market configuration from the product row.
function preparationWithCutStyles_(row, market) {
  const config = prepConfigForMarket_(row, market);
  if (market !== 'IN' || !config?.chopped || config.error) return config;

  const values = String(row.Cut_Styles_IN || '').toLowerCase().split(',');
  const cutStyles = MFBPreparation.cutStyles({
    ...config,
    cutStyles: values.map(value => value.trim()),
  });
  return cutStyles.length ? { ...config, cutStyles } : config;
}

// The existing order, billing and sheet paths use the returned preparation label.
function prepLineWithCutStyle_(product, variant, quantity, input) {
  const selection = MFBPreparation.choice(input);
  if (!selection.cutStyle) return prepLine_(product, variant, quantity, input);

  MFBPreparation.rate(product.preparation, selection);
  const line = prepLine_(product, variant, quantity, { peeled: true, chopped: true });
  return { ...line, preparation: MFBPreparation.name(selection) };
}
