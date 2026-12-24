# API Documentation

## API Line Breaker

## 1. Overview

This document describes the proposed backend API structure.

The examples are illustrative. Actual routes, request formats, authentication methods, and response codes will be finalized during implementation.

## 2. API Conventions

Proposed base path:

`/api/v1`

General conventions:

- JSON request and response bodies.
- Consistent error responses.
- Server-side validation.
- Authentication for protected endpoints.
- Role-based authorization.
- Appropriate HTTP status codes.

## 3. Authentication

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /auth/register | Register an account |
| POST | /auth/login | Authenticate a user |
| POST | /auth/logout | End a session |
| GET | /auth/me | Get current user information |

## 4. Patient APIs

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /patients | Create patient registration |
| GET | /patients/me | View permitted patient profile |
| GET | /patients/me/tokens | View patient's tokens |

## 5. Department APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /departments | List available departments |
| GET | /departments/:id | View department information |

Administrative department creation, editing, and deletion must require appropriate permissions.

## 6. Queue APIs

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /queues/tokens | Generate a token |
| GET | /queues/tokens/:id | View token information |
| GET | /queues/departments/:id | View permitted queue information |
| PATCH | /queues/tokens/:id/status | Update token status |

Queue updates must be restricted to authorized staff.

## 7. Staff APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /staff/me | View assigned staff information |
| GET | /staff/queues | View assigned queue |
| GET | /staff/appointments | View permitted patient queue records |

## 8. Admin APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /admin/dashboard | View administration dashboard |
| GET | /admin/staff | List staff |
| POST | /admin/staff | Create staff record |
| PATCH | /admin/staff/:id | Update staff record |
| GET | /admin/departments | Manage departments |

## 9. Analytics APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /analytics/overview | Operational overview |
| GET | /analytics/queues | Queue performance |
| GET | /analytics/departments | Department-wise statistics |
| GET | /analytics/patient-flow | Patient flow statistics |

Analytics endpoints must enforce access permissions and return only necessary information.

## 10. Example Token Request

```json
{
  "department_id": "department-id",
  "patient_id": "patient-id"
}
```

## 11. Example Token Response

```json
{
  "success": true,
  "data": {
    "token_number": "A-024",
    "queue_status": "Waiting",
    "department": "General Medicine"
  }
}
```

The example uses fictional demonstration data.

## 12. Error Response Format

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The submitted information is invalid."
  }
}
```

## 13. Important Implementation Requirements

- Validate all incoming requests.
- Verify authorization on the server.
- Avoid exposing sensitive patient information.
- Handle duplicate token requests safely.
- Use transactions for critical queue updates.
- Apply rate limits where appropriate.
- Document all implemented endpoints.
- Keep this file synchronized with the actual backend.

---

*Status: Proposed API contract. Endpoints are not confirmed as implemented.*