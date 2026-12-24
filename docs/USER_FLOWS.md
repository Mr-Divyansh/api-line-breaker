# User Flows

## API Line Breaker

This document describes the proposed user journeys for different system roles.

## 1. Patient Flow

1. Patient opens the hospital website.
2. Patient selects Patient Registration.
3. Patient enters the required information.
4. Patient selects a hospital department.
5. System validates the registration.
6. System generates a department-wise token.
7. Patient receives token confirmation.
8. Patient views current queue progress.
9. Patient visits the department when called.
10. Authorized staff update the token status.

## 2. Receptionist Flow

1. Receptionist logs in.
2. Receptionist opens the reception dashboard.
3. Receptionist searches for or registers a patient.
4. Receptionist selects the appropriate department.
5. Receptionist generates a token.
6. Receptionist views active queue information.
7. Receptionist assists patients with registration issues.

## 3. Doctor / Staff Flow

1. Staff member logs in.
2. System verifies assigned role and permissions.
3. Staff member opens the assigned department queue.
4. Staff member views waiting tokens.
5. Staff member calls the next eligible patient.
6. Staff member updates the token status.
7. Consultation is marked completed when appropriate.

## 4. Hospital Admin Flow

1. Administrator logs in.
2. Administrator opens the admin dashboard.
3. Administrator reviews operational statistics.
4. Administrator manages departments.
5. Administrator manages authorized staff accounts.
6. Administrator reviews queue performance.
7. Administrator generates operational reports.

## 5. Public Queue Display Flow

1. Display screen loads the permitted hospital queue information.
2. System retrieves current serving token information.
3. Screen shows the serving token and relevant department.
4. Screen refreshes when queue information changes.
5. Only approved public information is displayed.

## 6. Emergency Handling

- Emergency cases must be handled according to hospital-approved procedures.
- Only authorized medical personnel may determine emergency prioritization.
- The application must not make autonomous medical urgency decisions.
- All applicable queue changes should be recorded.

## 7. Failure Scenarios

The system should handle:

- Network interruptions.
- Duplicate registration attempts.
- Invalid patient input.
- Token generation conflicts.
- Unauthorized access.
- Failed queue updates.
- Database connectivity problems.

The user should receive clear error messages and safe retry options where appropriate.

---

*These workflows describe the intended behavior and must be validated with actual hospital requirements.*