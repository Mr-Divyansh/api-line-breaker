# User Flows

## 1. Patient — Get My Token (No Login)
1. Click **Get Your Token** on the homepage or scan an entrance QR code (`/?action=register`).
2. Answer *"What problem are you experiencing today?"* from the 13-category Lucide icon grid.
   - Selecting **Emergency** navigates directly to **Emergency Help** (explicit confirmation before `tel:112`).
   - A clear disclaimer notes that categories route queues and are not medical diagnoses.
3. Fill essential registration fields (name, age, phone, optional visit reason and doctor) and submit.
4. Receive a confirmation slip with token number, department room, estimated wait, and a private QR link (`/?track=<opaque_token>`).
5. Open live tracking immediately without creating an account.

## 2. Patient — Track Token & Simulated Messaging
- Open the private tracking link (`/?track=...`), pick a slip saved in the current browser session, or (in Demo Mode) load a sample slip.
- Full view shows live countdown, `previous → next` event timeline, and simulated in-app messages.
- Public token-number lookup shows minimal queue status only with zero personal details.

## 3. Patient — Get Location & Indoor Navigation
1. Open **Find a Place**.
2. Use the *"Where are you currently?"* card to try approximate browser location or choose a landmark manually (chips or dropdown). The UI clearly explains that indoor GPS cannot pinpoint rooms.
3. Select a destination and toggle **Step-Free / Lift Route** if needed.
4. Explore the `960×560` multi-floor SVG blueprint (zoom/pan, floor switching, animated route line).
5. Read or listen to corridor-aware directions in **English** or **Hindi** using Web Speech API (when supported).

## 4. Doctor — Consultation Queue
- Sign in via `/auth/login` (`HttpOnly` cookie session).
- View only the assigned department queue (Admin can switch departments).
- Call Next Patient, Start Consultation, Complete, Skip, Mark No Show, Cancel, or escalate priority with an audit note.
- Extend waiting allowance on eligible `Called`, `Skipped`, or `No Show` tokens.
- Global grace period duration is read-only for Doctors and configured by Admins.

## 5. Receptionist — Walk-In Assisted Registration
- Register walk-in patients or search existing records to issue a department token.
- View and print/copy the private QR slip box (`/?track=...`) to hand to patients without smartphones.

## 6. Hospital Admin — Operations & Settings
- View honest storage status banner (PostgreSQL Connected vs. Demo Mode in-memory store).
- Inspect analytics charts, manage departments, create staff accounts (min 12-char passwords), add map facilities, configure grace period & `auto_advance_enabled`, and review audit logs.