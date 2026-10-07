# Phase-one listing API

All functions below are in `public`; use the caller's Supabase JWT. UUID keys are random idempotency keys reused only for the same logical request. Authorization is rechecked on replay. Errors use the safe codes in the foundation contracts. Privileged state is never read from user metadata.

## Content

`p_content` is an object containing `category` (`residential` or `commercial`), `property_type` (`whole_home`, `room`, `office`, `shop_showroom`, `warehouse`), `society` (text), `floor` (text), `description` (text), `pin` (six digits), `term_months` (positive integer; residential defaults to 11), `lister_role` (`owner`, `broker`, `business`), `photo_sections` (array), and optional `youtube_url` and `floor_plan_asset_id`.

Each photo section is `{ "key": "kitchen", "label": "Kitchen", "applicable": true, "asset_ids": ["uuid"] }`. Section keys are unique. All applicable sections need one or two validated assets at submission; inapplicable sections have no assets. The lister identifies real rooms/areas; the backend never fabricates a kitchen for a warehouse. Video links accept only `https://www.youtube.com/watch?v=VIDEO_ID` or `https://youtu.be/VIDEO_ID`, where `VIDEO_ID` is 11 URL-safe characters. A floor plan is optional. Unknown content keys are rejected.

`p_terms` contains `rent_minor`, `maintenance_minor`, `deposit_minor`, `brokerage_minor` (nonnegative integers), `currency` (`INR`), `maintenance_included` (boolean), and `available` (boolean). Unknown keys are rejected. Unit number is the separate private `p_private_unit`, never content. Text and derivatives require manual publication-safety review; units/contact details must not be placed in public text or photos.

## Commands

- `create_listing(p_content jsonb, p_terms jsonb, p_private_unit text, p_key uuid)`
- `save_listing_revision(p_listing_id uuid, p_content jsonb, p_expected_version integer, p_key uuid)`
- `submit_listing_revision(p_listing_id uuid, p_revision integer, p_expected_version integer, p_proof_id uuid, p_authority_declared boolean, p_key uuid)`
- `review_listing_revision(p_listing_id uuid, p_revision integer, p_expected_version integer, p_decision text, p_reason text, p_key uuid)`; decision is `approved` or `rejected`; rejection requires a reason
- `update_listing_terms(p_listing_id uuid, p_terms jsonb, p_expected_terms_version integer, p_key uuid)`
- `set_listing_state(p_listing_id uuid, p_state text, p_expected_version integer, p_key uuid)`; state is `paused`, `enabled`, `archived`, or `restored`
- `reconfirm_listing(p_listing_id uuid, p_expected_version integer, p_key uuid)`
- `moderate_listing(p_listing_id uuid, p_hidden boolean, p_reason text, p_expected_version integer, p_key uuid)`

Listing command results contain `listing_id`, `version`, `revision`, `terms_version`, and `state`. Content revision and immediate money/availability version are independent. Review binds exactly to the proposed revision. Submission consumes a fresh proof with operation `submit_listing_revision`, listing ID and revision. Proof acquisition is the separate Auth API.

## Reads

- `browse_listings(p_category text default null, p_pin text default null, p_limit integer default 30)` returns a JSON array of eligible approved public projections
- `get_listing(p_listing_id uuid)` returns the current private listing for owner or current reviewer, including proposed/approved content and private unit
- `my_listings()` returns the caller's private listings
- `review_queue()` returns submitted revisions within the current staff PIN or central scope
- `listing_context()` returns `{ tier, capacity, used, staff_role, staff_pin, purchases_enabled: false }`
- `resolve_whatsapp_contact(p_listing_id uuid)` returns `{ url, recipient: "lister", disclosure }`; requires completed verification and current public eligibility, and is never included in public browse results

## Staff and media boundary

Staff bootstrap is a trusted local/database administration task, never a signup switch. `set_staff_membership(p_account_id uuid, p_role text, p_pin text, p_active boolean, p_key uuid)` requires a live central membership. Roles are `pin_reviewer` and `central_reviewer`. PIN reassignment immediately changes review scope; no location polling is used.

`register_listing_media(p_listing_id uuid, p_section_key text, p_kind text, p_key uuid)` creates a pending media association and returns `{asset_id, bucket, object_path}` for a private upload. Kind is `photo` or `floor_plan`. Only the owner may upload that exact path, once. Original downloads are owner/current-reviewer scoped. Public derivative delivery is separate and must require current published revision eligibility.

The first-phase source does not invent media inspection success. A trusted validator must inspect actual bytes and produce sanitized derivatives before an asset can be used in a submitted listing. The approved live media pipeline and Auth rollout gates must be verified before production use. Paid purchases, managed-contact routing, recovery evidence and ranking weights are outside this slice and remain unavailable.
