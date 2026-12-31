# Grocery catalogue

Products_3.0 is the only storefront product source. Grocery3.0 was imported into rows 500–895 on 31 December 2026: 99 products and 297 variants. Original rows 1–499 were preserved. The source sheet remains unchanged. Native copying preserved 185 price formulas, their evaluated values, images, validation and availability.

Product_ID uses 64 matched legacy master-list IDs and 35 new IDs, Product-618 through Product-652. Handles are unique lowercase slugs; variants use product slug plus actual pack size. Black Eyed Pea's copied Toor Dal name, parent links, and pack handles were corrected during import. Existing unrelated Product_ID reuse was not changed.

Grocery_Group (AY) stores one of Cooking Essentials; Sweeteners; Dals, Pulses & Sprouts; Rice & Millets; Nuts & Dry Fruits; Flours, Rava & Flakes. Counts are 13, 8, 22, 34, 8, 14 respectively. Dried Ginger and Cardamom belong to Cooking Essentials; Palm Candy belongs to Sweeteners.

The deployed WebsiteProductSource.gs adapter exposes groceryGroup on each catalogue product. Backend version 88 adds this field without changing prices, country rules, preparation, or checkout behavior. There are 44 India-available groceries and 55 unavailable per the source flags. Unavailable products are not activated by this import.

The storefront displays All plus the six Grocery filters, separately from the vegetable Essential/Seasonal filters. Searching while a Grocery subgroup is selected resets to All groceries. Filtering does not write to the cart.

Verification: node products/grocery-groups.test.cjs; node tests/grocery-catalog.cjs; existing products/tests/*.cjs.
