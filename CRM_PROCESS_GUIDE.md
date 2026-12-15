# EDUCALL CRM — End-to-End Process Guide

This document explains how **EDUCALL CRM** manages the complete education admission lifecycle—from a student's first enquiry to final registration, payment collection, document verification, and reporting.

---

## 1. High-Level CRM Workflow

```mermaid
flowchart TD
    A["1. Student Enquiry / Lead Capture"] --> B["2. Duplicate Phone Check & Lead Assignment"]
    B --> C["3. Inbound / Outbound Calling"]
    C --> D["4. AI Call Summary & Lead Qualification (Gemini)"]
    D --> E{"Student Decision?"}
    E -- "Needs More Time" --> F["5. Schedule Follow-up (Today / Upcoming)"]
    F --> C
    E -- "Not Interested / Lost" --> G["Mark Lead Closed"]
    E -- "Ready to Enroll" --> H["6. Student Registration Form"]
    H --> I["7. Upload Documents (Protected Storage)"]
    I --> J["8. Record Payment & Issue Receipt"]
    J --> K["9. Admin Verification & Approval"]
    K --> L["10. Dashboard Analytics & CSV Reports"]
```

---

## 2. User Roles & Permissions

| Capability | Admin | Telecaller |
|---|---|---|
| View all leads & calls | Yes | Assigned only |
| Create enquiries & update lead status | Yes | Yes |
| Assign / bulk-assign leads | Yes | No |
| Delete leads / courses | Yes | No |
| Manage courses (add/edit/deactivate) | Yes | View only |
| Manage users / telecallers | Yes | No |
| Log inbound & outbound calls | Yes | Yes |
| Schedule & complete follow-ups | Yes | Assigned only |
| Create student registrations (Draft / Submitted) | Yes | Yes |
| Verify / Approve / Reject registrations | Yes | No |
| Record payments & generate receipts | Yes | Yes (own registrations) |
| Upload & download student documents | Yes | Authorized records only |
| Use AI Assistant (Gemini) | Yes | Authorized records only |
| View reports & export CSV | All records | Own records |

> **Security Rule**: Permissions are enforced on every protected backend API endpoint via JWT authentication and role-based middleware—not just hidden in the UI.

---

## 3. Step-by-Step CRM Process

### Step 1 — Lead Capture (Enquiry Creation)
Leads enter the CRM from multiple sources:
- Website, WhatsApp, Facebook, Instagram, Google Ads, Walk-in, Referral, or Other.
- Created manually from **Leads → New Lead** or the top bar **Quick Add → New Lead Enquiry**.
- **Duplicate Detection**: When entering a phone number, the CRM checks `students` and `leads` to prevent duplicate profiles and lets staff link a new enquiry to an existing student.

**Lead Status Lifecycle:**
`New` → `Contacted` → `Interested` / `Follow-up` → `Registered` (or `Not Interested` / `Lost`)

### Step 2 — Lead Assignment
- Admins assign individual leads or select multiple rows for **Bulk Assign** to active telecallers.
- Leads created directly by a telecaller are automatically assigned to them.

### Step 3 — Call Management (Inbound & Outbound)
- **Outbound Queue**: Telecallers view assigned leads in **Call Management**, initiate click-to-call (currently Demo/Manual logging mode), record call duration, status (`Initiated`, `Ringing`, `Answered`, `Busy`, `No Answer`, `Failed`, `Completed`), and notes.
- **Inbound Caller Lookup**: Click **Caller Lookup** in the top bar (or in Call Management) and enter a phone number to see if the caller is an existing student/lead, inspect prior call history, log the call, and optionally schedule a follow-up.
- **Webhook Ready**: If a paid telephony provider (Exotel, Twilio, Knowlarity, etc.) is connected later, webhooks arrive at `POST /api/telephony/webhook/:provider`, verify HMAC signatures, ignore duplicate events, and auto-create leads for unknown callers.

### Step 4 — Follow-up Management
- Every pending callback is scheduled with a **date**, **time**, **priority** (`Low`, `Medium`, `High`, `Urgent`), and **notes**.
- The **Follow-ups** page groups tasks into:
  - **Today's** (due today)
  - **Overdue** (missed callbacks)
  - **Upcoming** (future dates)
  - **Completed** (finished callbacks)
- Supports both **List View** and **Agenda View**.

### Step 5 — AI Assistant (Google Gemini)
Powered server-side using `GEMINI_API_KEY` and `gemini-3.5-flash`:
- **Call Summary**: Paste an authorized call transcript → extracts summary, student requirements, interested course, sentiment, and follow-up suggestions.
- **Lead Qualification**: Analyzes a lead record → suggests priority, interest level, reasoning, next action, and key risks.
- **Follow-up Message**: Drafts WhatsApp, Email, or SMS follow-up text in the selected tone.
- **CRM Assistant**: Answers read-only questions strictly from your authorized CRM summary data.

> **Safety**: AI outputs are advisory only. The AI never deletes records, modifies payments, or approves registrations automatically.

### Step 6 — Student Registration
From **Registrations → New Registration**:
1. Optionally select an existing **Lead** to auto-fill student details.
2. Fill **Personal Details** (name, phone, email, DOB, gender, address).
3. Fill **Educational Details** (qualification, institution, passing year).
4. Select **Course**, **Batch**, **Discount**, and optional **Initial Payment**.
5. Save as **Draft** or **Submitted**.
   - The backend runs a **MySQL transaction** to create/link the `student`, generate a unique `registration_number` (`REG-...`), record the initial `payment` + receipt (`RCP-...`) if paid, and automatically update the linked lead status to **`Registered`**.
6. An **Admin** reviews and marks the registration **Verified**, **Approved**, or **Rejected**.

### Step 7 — Document Management
- Upload student **Photographs**, **ID Proofs**, **Educational Certificates**, or **Other Documents** in **Documents**.
- Allowed formats: `JPG`, `PNG`, `WEBP`, `PDF` (default max 5 MB).
- Files are stored with randomized UUID names on the server and downloaded **only through authenticated, authorized API requests** (`GET /api/documents/:id/download`).

### Step 8 — Payments & Receipts
- Supports full fees, registration fees, and partial installments via `Cash`, `UPI`, `Bank Transfer`, `Card`, or `Other`.
- Each payment executes inside a **database transaction** that:
  1. Locks the registration row (`FOR UPDATE`).
  2. Validates the amount does not exceed `remaining_amount`.
  3. Generates a unique receipt number (`RCP-...`).
  4. Recalculates `amount_paid`, `remaining_amount`, and `payment_status` (`Unpaid` → `Partial` → `Paid`).

### Step 9 — Dashboard & Reports
- **Dashboard**: Real-time MySQL KPIs, daily enquiries, weekly inbound/outbound calls, monthly registrations, course-wise enquiries, conversion funnel, and top telecallers.
- **Reports**: Date-filtered breakdown by lead source, course registrations/revenue, and telecaller performance with **CSV export**.

---

## 4. Database Tables Overview

| Table | Purpose |
|---|---|
| `users` | Admin & telecaller accounts (bcrypt password hashes) |
| `courses` | Course catalog, durations, modes, and fees |
| `students` | Master unique student profiles (deduplicated by phone) |
| `leads` | Student enquiries, sources, statuses, priorities, assignment |
| `calls` | Inbound/outbound call logs, duration, notes, transcripts |
| `call_events` | Detailed lifecycle events per call |
| `follow_ups` | Scheduled callbacks and completion status |
| `registrations` | Enrollments, net fees, balances, approval status |
| `documents` | Protected uploaded document metadata |
| `payments` | Installments, methods, references, receipt numbers |
| `activities` | Audit timeline across leads, registrations, payments |
| `ai_summaries` | Stored history of Gemini AI analyses |
| `telephony_providers` | Registered telephony adapters (manual / live webhook) |
| `webhook_events` | Idempotency log for incoming provider webhooks |

---

## 5. Quick Start Checklist for Daily Operations

1. **Admin** sets up courses in **Courses** and adds staff in **Telecallers**.
2. **Admin** assigns new enquiries to telecallers in **Leads**.
3. **Telecallers** check **Follow-ups → Overdue & Today's** first every morning.
4. **Telecallers** call leads from **Call Management**, log outcomes, and use **AI Assistant** for follow-up message drafts.
5. When a student confirms admission, **Telecallers** submit a form in **Registrations**, upload documents in **Documents**, and record fees in **Payments**.
6. **Admin** approves registrations and tracks conversions/revenue in **Dashboard** and **Reports**.
