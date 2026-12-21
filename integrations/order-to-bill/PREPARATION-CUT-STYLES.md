# Preparation cut styles

The India storefront uses the existing Chop fee for Shredded and Diced (Cubes).
Use the India cut-style checkboxes in TeamDesk Preparation to select either
or both for a product. Whole produce remains available. Clearing both styles
restores the standard Chop option. Existing generic Chopped lines retain
their label and price.

The Members 3.0 backend reads the optional Cut_Styles_IN field on
Products_3.0 PRODUCT rows. Values are blank, shredded, diced, or shredded,
diced. India preparation and a positive Chop fee must already be enabled
for a style to appear to customers.

The live project extends ProductPreparation.gs so the existing catalog
and order workflow use the exact cut label, fee, and availability checks.
Phone drafts preserve the cut in the normalized preparation payload. The
older staging Code.gs in this repository is not the production backend.
