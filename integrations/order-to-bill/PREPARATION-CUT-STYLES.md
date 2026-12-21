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

## Product photos

On a PRODUCT row of Products_3.0, use Image_URL for the whole-product image.
Paste public direct HTTPS image URLs in Image_Peeled_URL, Image_Chopped_URL,
Image_Shredded_URL, or Image_Diced_URL. These product-level photos are shared
across pack sizes. A missing photo falls back to the whole photo. Photo URLs
do not enable a preparation choice or change its fee.

The India storefront changes the image and price when members tap a preparation
button. Touch swipes move between preparations that have distinct photos. The
product is added only when a member taps Add.

The live catalogue adapter in WebsiteProductSource.gs includes the
CatalogPreparationPhotos.gs helper and exposes its optional prepImages map.
