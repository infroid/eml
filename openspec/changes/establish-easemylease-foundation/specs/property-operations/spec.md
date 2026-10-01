## Purpose

Specify property-care workflows, inspections, private documents, and handovers with scoped authority, consent, cost controls, and truthful service expectations.

## ADDED Requirements

### Requirement: OPS-01 Maintenance intake and truthful urgency

The system SHALL permit authorized tenancy/property participants to submit a request with category, description, urgency, optional evidence, and access preference. It MUST distinguish shared updates from restricted notes and MUST NOT promise emergency dispatch or round-the-clock coverage. Live urgency/escalation/closure behavior is BLOCKED BY Q15 and Q18.

#### Scenario: Tenant reports urgent damage
- **WHEN** an authorized tenant chooses an urgent category
- **THEN** the app shows approved emergency guidance and the real service availability before submission
- **AND** successful submission means a ticket was recorded, not that emergency help was dispatched

#### Scenario: Request references a different tenancy
- **WHEN** a reporter supplies an unrelated lease or unit
- **THEN** the command is denied even if the reporter can see a public listing for the property

### Requirement: OPS-02 Scoped spending approvals and evidence

The system SHALL track estimates, responsible payer, approver, approval scope/ceiling, status, and actual expense evidence before representing work as authorized. Quote changes above scope MUST require renewed approval. Thresholds, emergency exceptions, owner non-response, and payer rules are BLOCKED BY Q11, Q15, and Q18.

#### Scenario: Quote exceeds approved amount
- **WHEN** the expected commitment exceeds the recorded approval ceiling or changes purpose
- **THEN** the job returns to approval and no stale approval is reused

#### Scenario: Owner rejects an estimate
- **WHEN** the authorized owner rejects a quote
- **THEN** the rejection and reason are recorded and scheduling cannot imply permission to spend under that quote

#### Scenario: Emergency exception is requested
- **WHEN** a manager invokes an emergency override
- **THEN** it succeeds only under the explicitly approved exception policy, with actor, reason, evidence, and subsequent review recorded

### Requirement: OPS-03 Versioned inspections and shared findings

The system SHALL associate inspections with a property/unit, purpose, tenancy where relevant, responsible actor, versioned items, readings, inventory, photos, and participant acknowledgments. Acknowledgment MUST NOT be represented as agreement to liability. Recurring schedules and category-specific inspection templates are BLOCKED BY Q14, Q18, and Q24.

#### Scenario: Move-out differs from move-in evidence
- **WHEN** a reviewer compares two inspections
- **THEN** both original versions and evidence remain visible to authorized parties and proposed charges require a separate approved financial process

#### Scenario: Inspection amended after acknowledgment
- **WHEN** an inspector edits a material finding after a party acknowledged it
- **THEN** a new version is created and the earlier acknowledgment does not silently apply to the amendment

### Requirement: OPS-04 Coordination and ownership handover

The system SHALL produce an authorized handover checklist for unresolved repairs, visits, leases, documents, financial disputes, assignments, and future tasks when coordination/ownership responsibility changes. Ending service MUST NOT erase tenant records or falsely close unfinished work. Responsibility and access transitions are BLOCKED BY Q11 and Q14.

#### Scenario: Management ends with an open repair
- **WHEN** a coordination agreement reaches its approved end
- **THEN** the open repair remains visible to the permitted parties, a responsible handover route is recorded, and revoked staff cannot continue acting

### Requirement: OPS-05 Private document associations and access

The system SHALL store original documents in private Storage with typed database associations, category/purpose, uploader, hash, size/type, version, and current access status. Access MUST be checked against the underlying relationship and purpose, not a filename, path prefix, UUID, or generic staff role. Collection and recipient policy are BLOCKED BY Q19.

#### Scenario: User guesses another document path
- **WHEN** a user attempts direct Storage access or asks for a signed URL for an unrelated document
- **THEN** access is denied by current association-based policy

#### Scenario: User owns a property but not a sensitive document grant
- **WHEN** the owner requests an applicant's identity scan
- **THEN** ownership alone does not grant access and the explicit authorized purpose/grant is required

#### Scenario: Access revoked after a document was cached
- **WHEN** a user's document grant is revoked after a prior successful download
- **THEN** new access to revocation-sensitive evidence requires live authorization and is denied even with warm application/CDN caches under the tested serving design
- **AND** the product does not claim that copies already downloaded to another device can be recalled

### Requirement: OPS-06 Safe upload and version lifecycle

The system SHALL use pending/quarantined uploads, server type/size/content validation, image metadata sanitization, and finalization after object success. Executed documents MUST use new immutable versions rather than overwrite. Orphan cleanup, scan/review strategy, and retention schedules are BLOCKED BY Q19 and Q22.

#### Scenario: Upload interrupted before metadata finalization
- **WHEN** the connection stops after partial object upload
- **THEN** no usable document is exposed, a resumable/retry path is shown where supported, and approved cleanup can remove the orphan later

#### Scenario: Client spoofs MIME or object ownership
- **WHEN** declared type or associated actor differs from validated file facts or authenticated identity
- **THEN** finalization fails and the object stays quarantined

### Requirement: OPS-07 Retention, deletion, and export

The system SHALL apply approved purpose/category retention, legal holds, consent versions, and access history to private records. Deletion/export requests MUST verify identity and prevent cross-party disclosure. No indefinite retention or immediate destruction of active contractual evidence may be inferred; production behavior is BLOCKED BY Q19 and Q21.

#### Scenario: Account deletion requested during an active lease
- **WHEN** a verified party requests deletion
- **THEN** the request is tracked, applicable holds/obligations are reviewed under approved policy, and unnecessary data is removed without silently destroying another party's required records

#### Scenario: User requests a data export
- **WHEN** an export is generated
- **THEN** it contains only the approved user's data and explicitly shared records, with third-party private documents and secrets excluded
