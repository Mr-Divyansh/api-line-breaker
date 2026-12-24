# Database Schema

## API Line Breaker

## 1. Overview

This document describes the proposed database structure for API Line Breaker.

The final schema will depend on the selected database technology and implementation requirements.

## 2. Proposed Entities

### Users

Stores application user accounts.

| Field | Description |
|---|---|
| id | Unique user identifier |
| name | User's display name |
| email | Login email, if applicable |
| password_hash | Secure password hash, if password authentication is used |
| role_id | Assigned role |
| is_active | Account status |
| created_at | Creation timestamp |
| updated_at | Last update timestamp |

### Roles

Defines user permissions.

| Field | Description |
|---|---|
| id | Unique role identifier |
| name | Role name |
| description | Role description |

Example roles: Patient, Receptionist, Doctor, Hospital Admin, System Admin.

### Hospitals

Stores hospital information.

| Field | Description |
|---|---|
| id | Unique hospital identifier |
| name | Hospital name |
| address | Hospital address |
| contact | Official contact information |
| is_active | Hospital status |

### Departments

Stores hospital departments.

| Field | Description |
|---|---|
| id | Unique department identifier |
| hospital_id | Related hospital |
| name | Department name |
| description | Department description |
| is_active | Department status |

### Patients

Stores minimum necessary patient identity information.

| Field | Description |
|---|---|
| id | Unique patient identifier |
| user_id | Optional linked user account |
| patient_reference | Internal patient reference |
| created_at | Creation timestamp |

Additional personal information should only be collected when required and approved.

### Staff

Stores doctor and hospital staff information.

| Field | Description |
|---|---|
| id | Unique staff identifier |
| user_id | Related user account |
| hospital_id | Assigned hospital |
| department_id | Assigned department |
| designation | Staff designation |
| is_active | Employment/account status |

### Queue Tokens

Stores patient queue tokens.

| Field | Description |
|---|---|
| id | Unique token identifier |
| hospital_id | Hospital identifier |
| department_id | Department identifier |
| patient_id | Patient identifier |
| token_number | Display token number |
| queue_status | Current status |
| issued_at | Token creation time |
| called_at | Time token was called |
| completed_at | Completion time |

Suggested statuses:

- Waiting
- Called
- In Consultation
- Completed
- Cancelled
- No Show

The actual status transitions must be defined in backend business rules.

### Queue Status History

Stores queue status changes.

| Field | Description |
|---|---|
| id | Unique history identifier |
| token_id | Related token |
| previous_status | Previous status |
| new_status | Updated status |
| changed_by | Authorized staff identifier |
| changed_at | Change timestamp |

### Audit Logs

Records important administrative and operational actions.

| Field | Description |
|---|---|
| id | Unique log identifier |
| actor_id | User who performed the action |
| action | Action description |
| entity_type | Affected record type |
| entity_id | Affected record identifier |
| created_at | Action timestamp |

Avoid storing passwords, authentication tokens, or unnecessary patient information in logs.

## 3. Relationships

```text
Hospitals
   |
   +---- Departments
   |         |
   |         +---- Staff
   |         |
   |         +---- Queue Tokens
   |
   +---- Staff

Users
   |
   +---- Roles
   |
   +---- Staff

Patients
   |
   +---- Queue Tokens
                |
                +---- Queue Status History
```

## 4. Database Rules

- Use unique primary keys.
- Apply foreign key constraints where supported.
- Index frequently searched fields.
- Prevent duplicate token allocation within the applicable queue scope.
- Store timestamps consistently.
- Apply access controls to sensitive records.
- Define data retention and deletion policies.
- Use database transactions for critical queue operations.

## 5. Privacy Considerations

- Collect only necessary patient information.
- Restrict access according to user roles.
- Avoid exposing personal information on public display screens.
- Use fictional records in development and demonstration.
- Protect backups and production database access.

## 6. Pending Decisions

- Final database engine.
- Token numbering and reset policy.
- Multi-hospital data isolation.
- Patient identity verification.
- Data retention requirements.
- Backup and recovery strategy.

---

*This is a proposed logical schema, not an implemented database migration.*