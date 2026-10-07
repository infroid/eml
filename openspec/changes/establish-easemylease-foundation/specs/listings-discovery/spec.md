## Purpose

Define the approved residential/commercial marketplace, structured media, moderation, search, public visibility and listing freshness.

## ADDED Requirements

### Requirement: LIST-01 Categories and terms

The system SHALL separate residential/commercial creation and discovery. Residential whole homes and individual rooms SHALL be supported, with an editable 11-calendar-month term default. Commercial offices, shops/showrooms and warehouses SHALL be supported through structured subtype fields; extended taxonomy remains G08. Commercial terms MUST be explicit, with no invented legal standard.

#### Scenario: Editable residential default
- **WHEN** a lister starts a residential listing and changes the initial term
- **THEN** 11 calendar months is the initial value and the saved override survives reload; no registration/tax exemption is claimed

#### Scenario: Commercial term and room type
- **WHEN** a commercial listing lacks a term, or a residential room is searched
- **THEN** the missing commercial term blocks submission; room results remain distinct from whole homes with appropriate shared-space information

### Requirement: LIST-02 Eligible listers and authority declaration

Owners, authorized brokers and property-management businesses SHALL be able to list under their own accounts, with role and brokerage disclosed. Submission SHALL require an authority-to-list declaration. Documentary authority evidence MUST be requested only when an EML reviewer identifies concern; phone verification MUST NOT be called ownership verification.

#### Scenario: Routine submission
- **WHEN** an eligible lister submits a complete listing with the declaration
- **THEN** routine submission does not require the exceptional-recovery government-ID/property-document bundle

#### Scenario: Reviewer concern
- **WHEN** a reviewer finds an authority concern
- **THEN** the listing remains pending/restricted until the purpose-specific evidence request is resolved, with private evidence excluded from discovery

### Requirement: LIST-03 Manual publication and revision review

Every initial listing SHALL require passkey confirmation and manual EML approval. Photos, description, location and type edits SHALL be privately reviewed before replacing public content; the previous approved version SHALL remain public unless paused/hidden. Price and availability edits SHALL apply immediately through authorized commands. Revision races MUST NOT publish unapproved content.

#### Scenario: Pending material edit
- **WHEN** a published description/photo/location/type change awaits review
- **THEN** the approved version remains visible, proposed content stays private, and the lister can pause immediately

#### Scenario: Price update races with review
- **WHEN** a current price/availability edit occurs while an earlier content revision is reviewed
- **THEN** the immediate authorized values are preserved; approval cannot overwrite newer values or publish a different unreviewed revision

### Requirement: LIST-04 Reports and resubmission

Users SHALL be able to report misleading/inappropriate listings with a reason and optional explanation. Reports alone MUST NOT automatically hide content. EML staff SHALL review before action and may hide a listing. Rejection SHALL include a lister-visible reason and permit edit/resubmit, which requires reapproval.

#### Scenario: Malicious report
- **WHEN** a report is submitted against an approved listing
- **THEN** it enters a scoped review queue without automatic takedown or exposing reporter/private staff information

#### Scenario: Rejected listing corrected
- **WHEN** the lister edits a rejected listing and resubmits
- **THEN** the reason/history remain available to authorized parties and the listing returns for manual review, not immediate publication

### Requirement: LIST-05 Public location and private contact

Published results SHALL expose society/building, floor and approved location details for discovery while keeping the specific house/unit number private. Public photos/text MUST NOT bypass that boundary. Browsing SHALL be free; WhatsApp contact requires verified sign-in but no paid tenant plan. Private evidence, personal occupant identity and contact numbers MUST NOT leak through public projections.

#### Scenario: Society search
- **WHEN** an anonymous user searches a society/building
- **THEN** eligible results include building/floor information but not the specific private unit number

#### Scenario: Contact from public listing
- **WHEN** a signed-out visitor taps WhatsApp contact
- **THEN** sign-in is required; a verified account can proceed without buying a tenant subscription and understands WhatsApp exposes the recipient number

### Requirement: LIST-06 Structured content and money disclosure

Listings SHALL separate rent, maintenance, deposit and brokerage, with a maintenance-included flag. Optional lock-in, notice and expected rent-increase fields and structured furnishing, parking, pets, water and power-backup fields SHALL support unspecified values. Advertised amounts/terms MUST NOT create an EML tenancy ledger or contractual guarantee.

#### Scenario: Maintenance included
- **WHEN** a lister marks maintenance included
- **THEN** the display does not misleadingly add the same maintenance amount again to the advertised total

#### Scenario: Unknown amenity
- **WHEN** a lister leaves an amenity unspecified
- **THEN** the app shows unspecified rather than asserting the amenity exists or penalizing an inapplicable field as missing

### Requirement: LIST-07 Organized photos and optional floor plan

Listings SHALL require one or two photos per applicable room/area, including applicable bathroom, kitchen, balcony and shared areas. Non-room properties SHALL use relevant area-based sections. YouTube links SHALL replace uploaded video. Floor plans SHALL remain encouraged but optional, accepting any drawing type without explicit provenance messaging. Inapplicable rooms MUST NOT be invented to meet the photo rule.

#### Scenario: Photo cap
- **WHEN** a lister adds a third image to one section
- **THEN** the app requests replacement/removal rather than accepting an overcrowded section

#### Scenario: Missing applicable photo
- **WHEN** an applicable room or area has no photograph at submission
- **THEN** validation identifies the missing section and requires at least one photo, without asking non-room properties for nonexistent rooms

#### Scenario: No floor plan
- **WHEN** a complete listing has no floor plan
- **THEN** absence alone does not block submission; no UI labels discriminate owner-drawn versus professional plans

### Requirement: LIST-08 Validated published media

Uploaded images/floor plans SHALL remain private/pending until validated for size, type/content, authorized association and publication safety. Sanitized public derivatives MUST remove unnecessary location metadata and private unit/identity information. Originals and concern/recovery evidence MUST NOT become public through media paths or external-link handling.

#### Scenario: Spoofed file
- **WHEN** an upload has a misleading MIME type or fails approved checks
- **THEN** it remains unavailable publicly and receives a safe correction action

#### Scenario: YouTube link
- **WHEN** a user supplies an external video link
- **THEN** the system accepts only the approved YouTube URL format and does not fetch arbitrary internal URLs or upload/host video

### Requirement: LIST-09 Thirty-day availability freshness

Published listings SHALL require availability reconfirmation within 30 days, with a reminder beforehand and one-tap reconfirmation. Without reconfirmation they SHALL pause automatically. A pause MUST preserve history and continue to count toward the non-archived allowance. Reconfirmation MUST NOT bypass moderation, plan disabling or administrative hiding.

#### Scenario: Stale listing
- **WHEN** 30 days elapse without availability reconfirmation
- **THEN** the listing leaves public discovery through a paused state and the lister receives the in-app/push status

#### Scenario: Concurrent refresh and sweep
- **WHEN** a valid reconfirmation races with the stale-listing job
- **THEN** the transaction evaluates current confirmation time and never pauses a freshly confirmed listing using stale data

### Requirement: LIST-10 Completeness and deterministic discovery

The system SHALL show a public Listing completeness score based on relevant structured information, not property quality or ownership verification. Search SHALL apply filters/relevance first, completeness among similarly relevant results next, and Max > Pro > Free only on remaining ties. Weights/relevance bands remain G08; paid tier MUST NOT override a more relevant result.

#### Scenario: Tier tie-break
- **WHEN** two results remain tied after relevance and completeness
- **THEN** their order uses Max before Pro before Free, with a stable final deterministic tie-break

#### Scenario: Irrelevant paid result
- **WHEN** a Max listing fails a filter or is less relevant than another result
- **THEN** payment cannot make it pass the filter or override the approved relevance precedence

### Requirement: LIST-11 Favourites without alert expansion

Signed-in users SHALL be able to maintain private favourites/shortlists. The build MUST NOT add saved searches or matching-property push alerts. Favourite availability and detail access MUST reflect current listing visibility rather than disclose archived/hidden/private content.

#### Scenario: Saved listing hidden
- **WHEN** a favourite listing is hidden or archived
- **THEN** the shortlist shows a safe unavailable status without preserving private withdrawn content

#### Scenario: Favourite action
- **WHEN** a user favourites a listing
- **THEN** only that account's shortlist changes; no matching-search alert subscription is created
