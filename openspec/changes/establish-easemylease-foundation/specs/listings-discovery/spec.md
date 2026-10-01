## Purpose

Define distinct residential and commercial listings, publication safety, private media, and authorized discovery without inventing business approval rules.

## ADDED Requirements

### Requirement: LIST-01 Distinct property categories and stable inventory

The system SHALL separate residential and commercial categories in creation, validation, and discovery while using stable property/unit identities. New residential listings SHALL default to an editable 11 calendar months; commercial listings MUST require an explicit lister-specified term until an approved template exists. Required subtype/party/area fields and unit granularity are BLOCKED BY Q10 and Q25.

#### Scenario: New residential listing
- **WHEN** a lister starts a residential listing
- **THEN** the category-specific form defaults duration to 11 calendar months and permits an explicit override
- **AND** it makes no claim that this term avoids registration, tax, or legal requirements

#### Scenario: Commercial listing without a term
- **WHEN** a lister creates a commercial listing without selecting a duration or explicit term rule
- **THEN** submission is blocked with a field-level explanation and no invented commercial standard

#### Scenario: Edited duration survives navigation
- **WHEN** the lister saves an overridden residential duration and returns later
- **THEN** the saved override is preserved
- **AND** a category switch explicitly prompts for revalidation of incompatible fields rather than silently resetting agreed input

#### Scenario: Cross-property reference injection
- **WHEN** a caller combines one owner's property ID with another property's unit ID
- **THEN** database references and command authorization reject the relationship

### Requirement: LIST-02 Versioned submission and publication

The system SHALL allow publication only after approved completeness, authority, quota, moderation, and separate listing-OTP conditions pass for the relevant revision. Material edits MUST create a new revision and follow the approved review/reconfirmation rules. Specific state/counting and publication policy is BLOCKED BY Q06, Q08, Q25, and Q26.

#### Scenario: Submit with missing proof or authority
- **WHEN** a lister submits a listing without the required authority evidence or valid revision-bound confirmation
- **THEN** the command fails without publishing, and reports the missing prerequisite without exposing private review notes

#### Scenario: Edit races with approval
- **WHEN** a reviewer approves revision 4 while the owner has saved revision 5
- **THEN** stale approval fails or applies only to revision 4, and revision 5 cannot become public without its own required checks

#### Scenario: Advertisement changes during an active lease
- **WHEN** a permitted listing category, price, or duration edit is saved
- **THEN** it does not retroactively change executed lease terms or posted charges

### Requirement: LIST-03 Honest visibility and management status

The system SHALL publish only an explicit sanitized projection of eligible listings and SHALL distinguish owner-managed coordination from an active EaseMyLease coordination agreement. Draft, withheld, archived, or unsafe content MUST NOT appear in public search. A plan tier MUST NOT imply professional management, verified ownership, occupancy, or a rent guarantee.

#### Scenario: Paused or archived listing is requested directly
- **WHEN** an anonymous or unrelated user follows an old listing link
- **THEN** they receive a safe unavailable result and no private property/occupant fields

#### Scenario: Management agreement ends
- **WHEN** the coordination agreement ends or is suspended
- **THEN** the managed-service badge is removed according to effective time and current tenants' records remain available under their valid relationships

### Requirement: LIST-04 Media, reports, and moderation

The system SHALL quarantine uploaded listing media until authorized validation and sanitization complete. Published assets MUST exclude private documents, unnecessary location metadata, and occupant information. Reporting, review reasons, takedown, and appeal workflows SHALL be auditable; exact moderation policy is BLOCKED BY Q08 and Q19.

#### Scenario: Disallowed or malformed media
- **WHEN** an uploaded file exceeds approved limits, has mismatched content/type, or fails safety checks
- **THEN** it remains unavailable to discovery and the owner receives a safe replacement action

#### Scenario: Reporter targets another user with a fake report link
- **WHEN** a user submits a report for a listing
- **THEN** the server binds the report to the actual listing and authenticated reporter, restricts abuse, and reveals neither private reporter identity nor staff-only notes to the lister

### Requirement: LIST-05 Safe discovery and contact disclosure

The app SHALL support category selection and paginated authorized filtering by approved listing fields, with explicit no-result/error states. Public results MUST NOT reveal exact private unit/address instructions, owner phone, applicant data, or current occupancy details. Maps, favorites, direct contact sharing, and additional filters are BLOCKED BY Q20, Q24, and Q25 where applicable.

#### Scenario: Residential search excludes commercial results
- **WHEN** a user selects residential and a rent/location filter
- **THEN** only eligible residential projections matching those filters are returned, with stable pagination
- **AND** commercial category/price conventions are not silently mixed into the result

#### Scenario: Search counts cannot leak private inventory
- **WHEN** the user changes filters or queries aggregate result counts
- **THEN** results and counts use the same public/authorized dataset and reveal no withheld listings

#### Scenario: Confirmed visitor requests directions
- **WHEN** a visitor has an authorized confirmed visit and the approved disclosure policy allows instructions
- **THEN** the system provides only that visit's necessary directions and rechecks access after cancellation
