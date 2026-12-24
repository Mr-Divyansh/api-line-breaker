# Product Requirements Document (PRD)

# API LINE BREAKER

**Product:** Smart Digital Hospital Queue Management System  
**Team:** API Devs  
**Version:** 1.0  
**Status:** Proposed / Initial Development  
**Tagline:** Break the Queue. Not the Patient’s Time.

---

# 1. Product Overview

API Line Breaker is a digital hospital queue management platform designed to organize OPD patient registration, department-wise token generation, queue tracking and hospital administration.

The platform will connect patients, reception staff, doctors and hospital administrators through a centralized system.

## 1.1 Product Vision

To make hospital queue management more organized, transparent, accessible and efficient through simple digital technology.

## 1.2 Primary Objectives

- Reduce confusion caused by manual OPD queues.
- Simplify patient registration.
- Provide department-wise digital tokens.
- Display live queue information.
- Improve coordination between hospital staff.
- Provide operational analytics to administrators.

# 2. Target Users

## 2.1 Patients

People visiting hospitals who need to register, select departments and track their tokens.

## 2.2 Receptionists

Hospital staff responsible for patient registration and walk-in assistance.

## 2.3 Doctors

Authorized medical professionals responsible for managing their department's patient queue.

## 2.4 Hospital Administrators

Authorized users responsible for managing departments, staff, queues and operational reports.

# 3. Application Modules

The application will contain five major modules:

1. Public Website
2. Patient Module
3. Doctor & Staff Module
4. Hospital Admin Module
5. Queue Management & Analytics Module

# 4. Functional Requirements

## 4.1 Public Website

The homepage must include:

- API Line Breaker branding.
- Official tagline.
- Product introduction.
- Get Your Token CTA.
- Staff Login.
- How It Works section.
- Core features.
- Benefits.
- Footer and support information.

## 4.2 Patient Module

Patients must be able to:

- Register using required basic details.
- Register through QR-based access.
- Receive assistance from reception staff.
- Select an available department.
- Receive a unique token.
- View their queue position.
- View the currently serving token.
- View estimated waiting time.
- Check token status.

## 4.3 Token Management

The system must:

- Generate unique tokens.
- Maintain separate queues for departments.
- Track token status.
- Prevent duplicate active tokens for the same registration workflow.
- Update queue positions when the queue changes.
- Handle cancelled or no-show tokens according to hospital-defined rules.

Possible token statuses:

- Waiting
- Called
- In Consultation
- Completed
- Cancelled
- No Show

Emergency prioritization must only be performed by authorized medical staff under hospital protocols.

## 4.4 Doctor Module

Doctors must be able to:

- Access their assigned dashboard.
- View their department queue.
- View the current patient token.
- Call the next eligible token.
- Update consultation status.
- View completed consultations.

Doctors must not receive unrestricted access to other departments or administrative settings.

## 4.5 Reception Module

Reception staff must be able to:

- Register walk-in patients.
- Assist patients with registration.
- Select the appropriate department based on patient-provided information and hospital procedures.
- Generate tokens.
- View registration status.

## 4.6 Admin Module

Administrators must be able to:

- View overall dashboard statistics.
- Manage departments.
- Manage doctors and staff.
- Assign staff to departments.
- Monitor active queues.
- View patient registrations according to authorized permissions.
- Generate operational reports.
- Configure hospital queue settings.

# 5. Analytics & Reporting Requirements

Analytics is a core administrative feature.

The Admin Dashboard must provide the following metrics:

### 5.1 Overview Metrics

- Total registrations today.
- Total active tokens.
- Completed consultations.
- Cancelled tokens.
- Average waiting time.

### 5.2 Department Analytics

- Patients registered per department.
- Active tokens per department.
- Completed consultations per department.
- Average waiting time per department.

### 5.3 Queue Performance

- Average time between token generation and being called.
- Queue completion trends.
- Daily patient flow.
- Peak registration periods.

### 5.4 Analytics Visualization

Use:

- KPI cards.
- Bar charts.
- Line charts.
- Department comparison charts.
- Daily and weekly reports.

Analytics must use actual system records. Demo data must be clearly identified as sample data.

# 6. Hospital Display Screen

A dedicated display interface must show:

- Department name.
- Currently serving token.
- Upcoming tokens.
- Queue status.

The display must use large, readable typography suitable for hospital waiting areas.

# 7. User Roles & Permissions

| Feature | Patient | Receptionist | Doctor | Admin |
|---|---|---|---|---|
| Register patient | Yes | Yes | No | Yes |
| View own token | Yes | Yes | No | Yes |
| Manage department queue | No | Limited | Assigned | Yes |
| Call next token | No | No | Assigned | Authorized |
| Manage staff | No | No | No | Yes |
| View analytics | No | Limited | Department-specific | Yes |
| System settings | No | No | No | Yes |

Permissions must be enforced on the backend, not only hidden in the frontend.

# 8. Non-Functional Requirements

## Performance
- Fast page loading.
- Efficient queue updates.
- Optimized database queries.

## Security
- Secure authentication.
- Role-based access control.
- Server-side authorization.
- Input validation.
- Protection of sensitive patient information.
- Secure handling of session credentials.

## Accessibility
- Mobile-friendly interfaces.
- Readable text.
- Clear navigation.
- High contrast.
- Simple forms.
- Staff-assisted access for patients without smartphones.

## Reliability
- Consistent token status.
- Prevention of duplicate token assignment.
- Safe handling of simultaneous queue updates.
- Error handling and logging.

# 9. Main User Journeys

### Patient Journey

Homepage → Registration → Department Selection → Token Generation → Live Queue Tracking.

### Receptionist Journey

Staff Login → Reception Dashboard → Patient Registration → Department Selection → Token Generation.

### Doctor Journey

Staff Login → Doctor Dashboard → Department Queue → Call Token → Update Consultation Status.

### Admin Journey

Admin Login → Admin Dashboard → Monitor Queues → Manage Departments and Staff → View Analytics.

# 10. MVP Scope

The first working version must prioritize:

1. Public Homepage.
2. Patient Registration.
3. Department Selection.
4. Token Generation.
5. Live Queue Tracking.
6. Reception Dashboard.
7. Doctor Dashboard.
8. Basic Admin Dashboard.
9. Essential Queue Analytics.

# 11. Future Scope

The following features are not required for the initial MVP:

- SMS notifications.
- WhatsApp notifications.
- Appointment booking integration.
- Multi-hospital management.
- Advanced analytics.
- External healthcare system integration.
- Additional language support.

# 12. Out of Scope

The initial product is not intended to provide:

- AI medical diagnosis.
- Online medical consultations.
- Pharmacy management.
- Full electronic medical records.
- Insurance processing.
- Automated clinical emergency decisions.

# 13. Success Criteria

The MVP will be considered functionally ready when:

- A patient can complete registration.
- A department-wise token can be generated.
- Queue positions update correctly.
- Authorized staff can manage their queues.
- Admin can manage departments and staff.
- Operational analytics reflect actual recorded data.
- Role-based access controls work correctly.
- The application works on mobile and desktop.
- Core workflows pass testing.

# 14. Assumptions & Dependencies

- Hospital departments and staff are configured by administrators.
- Queue rules are defined by the hospital.
- Estimated waiting times are approximate, not guaranteed.
- Actual deployment requires hospital approval and appropriate data protection measures.
- The initial development environment may use fictional demonstration records.

# 15. Final Product Goal

Build a reliable, secure and user-friendly hospital queue management platform that connects patients, doctors, reception staff and hospital administrators through one organized digital system.

**API LINE BREAKER**

**Break the Queue. Not the Patient’s Time.**

Developed by API Devs.