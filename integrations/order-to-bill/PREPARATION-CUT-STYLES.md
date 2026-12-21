# Preparation cut styles

The India storefront uses the existing Chop fee for Shredded and Diced (Cubes).
The product team enables each style on the product row of `Products_3.0`.
An empty setting keeps the existing preparation choices. Existing Chopped order
lines and baskets keep their Chopped label.

## Members 3.0 Apps Script integration

Apply these changes to the current Members 3.0 project. The older example
`backend/Code.gs` in this repository is a staging implementation.

1. Add `backend/PreparationCutStyles.gs` to the project. Update the project's
   shared `MFBPreparation` definition to match `assets/preparation.js`, keeping
   only one definition. The CommonJS export is guarded and is only for Node tests.
2. In `catalogProducts30_`, replace the India preparation expression
   `prepConfigForMarket_(row, 'IN')` with `preparationWithCutStyles_(row, 'IN')`.
3. In the current order workflow, use `prepLineWithCutStyle_` in place of
   `prepLine_` for checkout and for items added to existing orders. For the
   phone-order draft path, retain the normalized `cutStyle` on saved lines and
   validate each style against the current catalog using `MFBPreparation.quote`
   or `prepLineWithCutStyle_`. The submitted phone draft uses the same checkout.
4. Publish the website and update the existing Apps Script web app with both
   changes before enabling a product. Add the header `Cut_Styles_IN` to
   `Products_3.0`. On each approved PRODUCT row, enter `shredded`, `diced`, or
   `shredded, diced`. The existing India Chop setting and fee must be enabled.
5. In a test environment, check an order with the same pack size in both styles.
   Verify separate rows and the existing Chop fee in cart and checkout, exact
   style names on both packing lines, and correct preparation fees when billing
   actual weights. Verify a saved phone draft preserves the cut after reopening.
