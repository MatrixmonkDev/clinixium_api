# Kasm Integration API Endpoints - Postman Testing Guide

## Summary

### NEW Endpoints (20 total)
- **Developer:** 1 new endpoint (rotation only)
- **Physician:** 7 new endpoints (project list, project details, project cases/forms, access request, workspace link, workspace token generation)
- **Admin:** 12 new endpoints (added all access logs endpoint)
- **Shared:** 1 new endpoint (Kasm proxy - public, token-based)

### UPDATED Endpoints (3 total)
- **Developer:** 2 updated endpoints (step3-tools - now includes Kasm cast-link validation, step4-budget - now updates developer_hourly_rate and recalculates budget)
- **Admin:** 1 updated endpoint (project approve - now checks Kasm host approval)

---

## Authentication
All endpoints require JWT authentication in the `Authorization` header:
```
Authorization: Bearer <your_jwt_token>
```

---

## NEW API Endpoints

### Developer Endpoints (1 NEW)

### 1. Rotate Workspace Link (Published Only) - NEW
**Endpoint:** `PUT /api/developer/validation-projects/:project_id/workspace-link`
**Auth:** Developer JWT

**Request Body:**
```json
{
  "kasm_workspace_url": "https://kasm.example.com/#/cast/NewKey789XYZ"
}
```

**Response (Success):**
```json
{
  "success": true,
  "message": "Workspace link rotated successfully",
  "data": {
    "project_id": 1,
    "kasm_workspace_url": "https://kasm.example.com/#/cast/NewKey789XYZ",
    "kasm_link_updated_at": "2026-12-07T10:30:00.000Z"
  }
}
```

**Response (Host Not Approved):**
```json
{
  "success": false,
  "message": "Kasm host must be approved before rotating links"
}
```

**Response (Wrong Host):**
```json
{
  "success": false,
  "message": "New cast URL must be from the same approved Kasm host"
}
```

---

## UPDATED Existing Endpoints

### Developer Endpoints (2 UPDATED)

### 2. Save Step 3 Tools (Workspace Setup) - UPDATED
**Endpoint:** `POST /api/developer/projects/step3-tools`
**Auth:** Developer JWT

**New Request Body Fields (in addition to existing fields):**
```json
{
  "project_id": 1,
  "kasm_workspace_url": "https://kasm.example.com/#/cast/AbCdEf123456",
  "workspace_available_from": "2026-12-01",
  "workspace_available_until": "2026-12-30",
  "physician_access_expiry": "2027-01-05",
  "workspace_usage_guidelines": "Use approved apps only. No PHI export.",
  "physician_login_instructions": "Click Open workspace. No separate login is needed.",
  "technical_support_email": "support@example.com",
  "case_form_mapping": [...],
  "is_draft": true
}
```

**New Validations Added:**
- Cast URL format validation (must be `https://<host>/#/cast/<key>`)
- Date range validation (from < until < expiry)
- Auto-confirmation of checklist when Kasm URL is valid
- Only allows editing while project is in draft status

**New Response Fields (in addition to existing fields):**
```json
{
  "success": true,
  "message": "Workspace settings saved",
  "data": {
    "project_id": 1,
    "forms_per_case": 1,
    "form_workload": {...},
    "kasm_host_id": 1,
    "host_status": "pending",
    "step": 3,
    "is_draft": true
  }
}
```

**Response (Invalid Cast URL):**
```json
{
  "success": false,
  "message": "Invalid Kasm cast URL format. Must be: https://<host>/#/cast/<key> (or leave blank for non-Kasm projects)"
}
```

**Response (Checklist Not Confirmed):**
```json
{
  "success": false,
  "message": "Kasm setup checklist must be confirmed when using Kasm workspace"
}
```

**Response (Not Draft Status):**
```json
{
  "success": false,
  "message": "Workspace settings can only be edited while project is in draft status"
}
```

### 3. Save Step 4 Budget (Pricing) - UPDATED
**Endpoint:** `POST /api/developer/projects/step4-budget`
**Auth:** Developer JWT

**Request Body:**
```json
{
  "project_id": 1,
  "developer_hourly_rate": 75,
  "is_draft": true
}
```

**Request Body Fields:**
- `project_id` (required): Project ID
- `developer_hourly_rate` (optional): Update the developer hourly rate (triggers budget recalculation)
- `is_draft` (optional): Set to `true` to save as draft without publishing

**Validations:**
- `developer_hourly_rate` cannot be lower than department base rate

**Fields Updated When Rate Changes:**
- `developer_hourly_rate` - Set to new value
- `reserved_hours` - Recalculated as `hours_per_physician × physician_count`
- `physician_compensation` - Recalculated as `physician_base_hourly_rate × reserved_hours`
- `total_estimated_cost` - Recalculated as `developer_hourly_rate × reserved_hours`

**Response (Success - Rate Updated):**
```json
{
  "success": true,
  "message": "Pricing updated. Use publish endpoint for step 4 review.",
  "data": {
    "project_id": 1,
    "base_hourly_rate": 50,
    "developer_hourly_rate": 75,
    "reserved_hours": 5.88,
    "physician_compensation": 58.80,
    "total_estimated_cost": 441.00,
    "step": 1,
    "is_draft": true
  }
}
```

**Response (Rate Below Base):**
```json
{
  "success": false,
  "message": "Physician hourly rate cannot be lower than department base rate (50)"
}
```

### 4. Get Project Summary (All Steps Data)
**Endpoint:** `GET /api/developer/projects/:project_id/summary`
**Auth:** Developer JWT

**Response (Success):**
```json
{
  "success": true,
  "data": {
    "project": {
      "id": 1,
      "project_title": "Cardiac Validation Study",
      "project_code": "CARDIACVAL-83742",
      "developer_hourly_rate": 75,
      "base_hourly_rate": 50,
      "reserved_hours": 5.88,
      "physician_compensation": 58.80,
      "total_estimated_cost": 441.00,
      "status": "draft",
      ... (all project fields)
    },
    "specializations": [...],
    "eligibility": {...},
    "volume_settings": {
      "total_cases": 8,
      "forms_per_case": 2,
      "hours_per_physician": 2.94,
      "forms_per_hour": 3,
      "max_forms_per_physician": 9
    },
    "terms_acceptance": {...},
    "checklist": [...],
    "cases": [...],
    "physicians": [...]
  }
}
```

**Note:** This API returns all data from Steps 1-4, including updated budget fields after rate changes.

### 5. Publish Project (Step 5)
**Endpoint:** `POST /api/developer/projects/publish`
**Auth:** Developer JWT

**Request Body:**
```json
{
  "project_id": 1,
  "payment_method": "credit_card",
  "payment_terms_accepted": true,
  "escrow_terms_accepted": true,
  "funding_confirmed": true,
  "is_draft": false
}
```

**Request Body Fields:**
- `project_id` (required): Project ID
- `payment_method` (required if not draft): `credit_card`, `wire_transfer`, or `ach`
- `payment_terms_accepted` (required if not draft): Must be `true` to publish
- `escrow_terms_accepted` (required if not draft): Must be `true` to publish
- `funding_confirmed` (required if not draft): Must be `true` to publish
- `demo_funded` (optional): Alternative to `funding_confirmed` for demo mode
- `is_draft` (optional): Set to `true` to save as draft without publishing

**Validations:**
- All required fields from Steps 1-4 must be completed before publishing
- Payment terms and escrow terms must be accepted to publish
- Funding must be confirmed to publish

**Response (Success):**
```json
{
  "success": true,
  "message": "Project submitted for review",
  "data": {
    "project_id": 1,
    "status": "pending_review",
    "payment_method": "credit_card",
    "funding_confirmed": true,
    "step": 4,
    "is_draft": false
  }
}
```

**Response (Missing Required Fields):**
```json
{
  "success": false,
  "message": "Complete required fields before publish: project title, validation objective, physician instructions, schedule, physician count, total cases, Kasm workspace URL, physician hourly rate in department settings"
}
```

**Response (Terms Not Accepted):**
```json
{
  "success": false,
  "message": "Payment terms and escrow terms must be accepted before publishing"
}
```

**Response (Funding Not Confirmed):**
```json
{
  "success": false,
  "message": "Funding confirmation is required before publishing"
}
```

---

### Physician Endpoints (3 NEW)

### 2. List Projects - NEW
**Endpoint:** `GET /api/physicians/projects?status=approved`
**Auth:** Physician JWT

**Query Parameters:**
- `status` (optional): Filter by access status (requested, approved, rejected, revoked). If not provided, shows ALL available projects.

**Response (Success - All Available Projects):**
```json
{
  "success": true,
  "data": [
    {
      "project_id": 1,
      "project_code": "VP-BSHPDEFG",
      "project_title": "Chest AI Validation Study",
      "description": "Validation study for chest X-ray AI model",
      "validation_objective": "Validate AI model accuracy on chest X-rays",
      "workspace_available_from": "2026-12-01",
      "workspace_available_until": "2026-12-30",
      "physician_access_expiry": "2027-01-05",
      "project_status": "published",
      "use_kasm": 1,
      "developer_name": "John Doe",
      "access_status": null,
      "requested_at": null,
      "reviewed_at": null
    }
  ]
}
```

**Response (Success - Filtered by Status):**
```json
{
  "success": true,
  "data": [
    {
      "project_id": 1,
      "project_code": "VP-BSHPDEFG",
      "project_title": "Chest AI Validation Study",
      "status": "approved",
      "workspace_available_from": "2026-12-01",
      "workspace_available_until": "2026-12-30",
      "physician_access_expiry": "2027-01-05",
      "project_status": "published",
      "developer_name": "John Doe"
    }
  ]
}
```

**Important:**
- Physicians can see ALL published projects where their medical_department_id matches the project's medical_department_id
- Does NOT require physician to have requested access (shows all available projects)
- If `status` query parameter is provided, filters by that access status
- If `status` is not provided, shows all available projects (access_status will be null for unrequested projects)

---

### 2.5. Get Project Details - NEW
**Endpoint:** `GET /api/physicians/projects/:project_id/details`
**Auth:** Physician JWT

**Response (Success):**
```json
{
  "success": true,
  "data": {
    "id": 1,
    "project_code": "VP-BSHPDEFG",
    "project_title": "Chest AI Validation Study",
    "description": "Validation study for chest X-ray AI model",
    "validation_objective": "Validate AI model accuracy on chest X-rays",
    "internal_reference": "REF-2024-001",
    "workspace_available_from": "2026-12-10T00:00:00.000Z",
    "workspace_available_until": "2026-12-20T23:59:59.000Z",
    "physician_access_expiry": "2026-12-25T23:59:59.000Z",
    "workspace_usage_guidelines": "Follow standard radiology protocols...",
    "physician_login_instructions": "Click Open workspace. No separate login is needed.",
    "technical_support_email": "support@example.com",
    "use_kasm": 1,
    "project_status": "published",
    "developer_name": "Dr. Sarah Johnson",
    "developer_email": "sarah@example.com",
    "medical_department_name": "Radiology",
    "total_cases": 100,
    "access_status": "approved",
    "requested_at": "2026-12-05T10:00:00.000Z",
    "approved_at": "2026-12-06T14:30:00.000Z"
  }
}
```

**Important:**
- Physician must have approved access to view project details
- Sensitive data (Kasm URLs, host info, credentials) is NOT included
- Only shows project metadata and public information

---

### 3.5. Get Project Cases and Forms (Preview) - NEW
**Endpoint:** `GET /api/physicians/projects/:project_id/cases`
**Auth:** Physician JWT

**Response (Success):**
```json
{
  "success": true,
  "data": {
    "project_id": 1,
    "total_cases": 100,
    "cases": [
      {
        "id": 1,
        "case_code": "CASE-000001",
        "case_number": 1,
        "status": "pending",
        "forms": [
          {
            "form_template_id": 5,
            "form_title": "Chest X-Ray Analysis Form",
            "form_description": "Standard chest X-ray annotation form",
            "form_order": 1,
            "is_required": true,
            "estimated_completion_time": 15,
            "fields": [
              {
                "field_id": 23,
                "field_label": "Patient Age",
                "field_name": "patient_age",
                "field_type": "number",
                "placeholder": "Enter age",
                "sort_order": 1,
                "is_required": true,
                "min_value": 0,
                "max_value": 120,
                "width": "col-6",
                "default_value": null,
                "options": []
              },
              {
                "field_id": 24,
                "field_label": "Gender",
                "field_name": "gender",
                "field_type": "select",
                "placeholder": "Select gender",
                "sort_order": 2,
                "is_required": true,
                "width": "col-6",
                "default_value": null,
                "options": [
                  {
                    "option_value": "male",
                    "option_label": "Male",
                    "sort_order": 1,
                    "is_default": false
                  },
                  {
                    "option_value": "female",
                    "option_label": "Female",
                    "sort_order": 2,
                    "is_default": false
                  },
                  {
                    "option_value": "other",
                    "option_label": "Other",
                    "sort_order": 3,
                    "is_default": false
                  }
                ]
              },
              {
                "field_id": 25,
                "field_label": "Findings",
                "field_name": "findings",
                "field_type": "textarea",
                "placeholder": "Describe findings",
                "sort_order": 3,
                "is_required": true,
                "min_length": 10,
                "max_length": 1000,
                "width": "col-12",
                "default_value": null,
                "options": []
              }
            ]
          },
          {
            "form_template_id": 8,
            "form_title": "AI Confidence Rating",
            "form_description": "Rate AI model confidence on findings",
            "form_order": 2,
            "is_required": true,
            "estimated_completion_time": 5,
            "fields": [...]
          }
        ]
      },
      {
        "id": 2,
        "case_code": "CASE-000002",
        "case_number": 2,
        "status": "pending",
        "forms": [...]
      }
    ],
    "access_status": "approved",
    "requested_at": "2026-12-05T10:00:00.000Z",
    "approved_at": "2026-12-06T14:30:00.000Z"
  }
}
```

**Important:**
- Physician must have at least requested access (not necessarily approved)
- Available for preview before approval
- Can also be used after approval
- Shows case codes, case numbers, status, and assigned forms
- Shows form metadata (title, description, estimated time)
- **Shows form fields (field_label, field_name, field_type, validations, etc.)**
- **Shows field options (dropdown values, checkbox options, radio options)**
- Does NOT show form data/submissions (only template info and field definitions)

---

### 4. Request Project Access - NEW
**Endpoint:** `POST /api/physicians/projects/:project_id/access-request`
**Auth:** Physician JWT

**Request Body:** (Empty - just the project_id in URL)

**Response (Success - New Request):**
```json
{
  "success": true,
  "message": "Access request submitted successfully",
  "data": {
    "project_id": 1,
    "status": "requested",
    "id": 5
  }
}
```

**Response (Already Requested):**
```json
{
  "success": true,
  "message": "Access request already requested",
  "data": {
    "project_id": 1,
    "status": "requested",
    "id": 5
  }
}
```

**Response (Already Approved):**
```json
{
  "success": true,
  "message": "Access request already approved",
  "data": {
    "project_id": 1,
    "status": "approved",
    "id": 5
  }
}
```

**Response (Rejected/Revoked):**
```json
{
  "success": false,
  "message": "Cannot request access: current status is rejected"
}
```

**Response (Medical Department Mismatch):**
```json
{
  "success": false,
  "message": "You cannot request access to this project. Your medical department does not match the project's medical department."
}
```

**Important:** Physicians can only request access to projects where their medical_department_id matches the project's medical_department_id.

**Response (Account Not Approved):**
```json
{
  "success": false,
  "message": "Physician account must be approved to request project access"
}
```

---

### 5. Get Workspace Link (THE CRITICAL SECURITY GATE) - NEW
**Endpoint:** `GET /api/physicians/projects/:project_id/workspace`
**Auth:** Physician JWT

**Request Body:** (Empty)

**Response (Success - Link Issued):**
```json
{
  "success": true,
  "message": "OK",
  "data": {
    "url": "https://kasm.example.com/#/cast/AbCdEf123456",
    "guidelines": "Use approved apps only. No PHI export.",
    "instructions": "Click Open workspace. No separate login is needed."
  }
}
```

**Response (Access Denied - Generic):**
```json
{
  "success": false,
  "message": "Access denied"
}
```

**Note:** This returns a generic 403 for ANY rule failure (no info leakage about which rule failed).

**Possible reasons for denial:**
- Project not published
- Kasm host not approved
- Physician not approved for this project
- Physician account locked
- Outside workspace available dates
- Past physician access expiry

---

### 6. Generate Workspace Token (Proxy Token System) - NEW
**Endpoint:** `POST /api/physicians/projects/:project_id/workspace-token`
**Auth:** Physician JWT

**Request Body:** (Empty)

**Response (Success):**
```json
{
  "success": true,
  "message": "Workspace token generated successfully",
  "data": {
    "token": "abc123xyz789def456",
    "proxy_url": "https://api.clinixium.ai/api/proxy/kasm?token=abc123xyz789def456",
    "expires_at": "2026-12-25T23:59:59.000Z"
  }
}
```

**Response (Access Denied):**
```json
{
  "success": false,
  "message": "You are not approved for this project"
}
```

**Usage:**
1. Frontend calls this endpoint to get a session token
2. Token is bound to physician's IP address and user-agent
3. Token expires at `physician_access_expiry` (project duration)
4. Frontend sets iframe src to `proxy_url`
5. Proxy validates token and redirects to Kasm workspace

**Security Features:**
- ✅ IP binding prevents sharing to different networks
- ✅ User-agent binding prevents sharing to different browsers
- ✅ Token is revocable if physician is removed
- ✅ Long-lived (matches project duration)
- ✅ Session-based (can reuse same token for duration)

**Important:**
- Token can only be used from the same IP and browser that generated it
- If physician's IP changes, they must request a new token
- Token becomes invalid if physician is revoked or project status changes

---

### 7. Proxy Endpoint (Public - No Auth Required) - NEW
**Endpoint:** `GET /api/proxy/kasm?token={token}`
**Auth:** Token-based (no JWT required)

**Response (Success - Redirect):**
- HTTP 302 redirect to Kasm workspace URL
- Browser automatically follows redirect
- Kasm workspace loads in iframe

**Response (Access Denied):**
```json
{
  "success": false,
  "message": "Invalid or expired token"
}
```

**Security Checks (performed on every request):**
- Token exists in Redis
- IP address matches token's stored IP
- User-agent matches token's stored user-agent
- Token not expired
- Physician still approved for project
- Physician account still active
- Project still published
- Date/time windows still valid

**Important:**
- This endpoint is public (no JWT) - token provides authentication
- Redirect does not hide final Kasm URL from browser
- Does not proxy subsequent Kasm traffic
- Kasm must allow framing (X-Frame-Options/CSP) for iframe to work

---

### Admin Endpoints (11 NEW)

### 5. List Kasm Hosts - NEW
**Endpoint:** `GET /api/admin/kasm-hosts?status=pending`
**Auth:** Admin JWT

**Query Parameters:**
- `status` (optional): `pending`, `approved`, `rejected`, `disabled`
- `page` (optional): Default 1
- `limit` (optional): Default 50

**Response (Success):**
```json
{
  "success": true,
  "data": {
    "hosts": [
      {
        "id": 1,
        "developer_id": 11,
        "host": "kasm.example.com",
        "status": "pending",
        "checklist_confirmed_at": "2026-12-07T10:00:00.000Z",
        "rejection_reason": null,
        "reviewed_by": null,
        "reviewed_at": null,
        "created_at": "2026-12-07T09:00:00.000Z",
        "updated_at": "2026-12-07T10:00:00.000Z",
        "user_name": "John Doe",
        "user_email": "john@example.com"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 50
    }
  }
}
```

---

### 6. Get Single Kasm Host - NEW
**Endpoint:** `GET /api/admin/kasm-hosts/:host_id`
**Auth:** Admin JWT

**Response (Success):**
```json
{
  "success": true,
  "data": {
    "id": 1,
    "developer_id": 11,
    "host": "kasm.example.com",
    "status": "pending",
    "checklist_confirmed_at": "2026-12-07T10:00:00.000Z",
    "rejection_reason": null,
    "reviewed_by": null,
    "reviewed_at": null,
    "created_at": "2026-12-07T09:00:00.000Z",
    "updated_at": "2026-12-07T10:00:00.000Z",
    "user_name": "John Doe",
    "user_email": "john@example.com"
  }
}
```

---

### 7. Approve/Reject Kasm Host - NEW
**Endpoint:** `PUT /api/admin/kasm-hosts/:host_id/approve`
**Auth:** Admin JWT

**Request Body (Approve):**
```json
{
  "status": "approved",
  "reason": null
}
```

**Request Body (Reject):**
```json
{
  "status": "rejected",
  "reason": "Kasm server not reachable or configuration incomplete"
}
```

**Request Body (Disable):**
```json
{
  "status": "disabled",
  "reason": "Security concern - temporarily disabled"
}
```

**Response (Success):**
```json
{
  "success": true,
  "message": "Kasm host approved successfully",
  "data": {
    "host_id": 1,
    "status": "approved",
    "reason": null
  }
}
```

---

### 8. Get Developer's Kasm Hosts - NEW
**Endpoint:** `GET /api/admin/developers/:developer_id/kasm-hosts`
**Auth:** Admin JWT

**Response (Success):**
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "developer_id": 11,
      "host": "kasm.example.com",
      "status": "approved",
      "checklist_confirmed_at": "2026-12-07T10:00:00.000Z",
      "created_at": "2026-12-07T09:00:00.000Z"
    }
  ]
}
```

---

### 9. List Physicians for a Project - NEW
**Endpoint:** `GET /api/admin/validation-projects/:project_id/physicians`
**Auth:** Admin JWT

**Query Parameters:**
- `status` (optional): `requested`, `approved`, `rejected`, `revoked`

**Response (Success):**
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "project_id": 1,
      "physician_id": 4,
      "status": "requested",
      "requested_at": "2026-12-07T10:00:00.000Z",
      "reviewed_by": null,
      "reviewed_at": null,
      "reason": null,
      "first_name": "Emily",
      "last_name": "Carter",
      "email": "emily@example.com",
      "uuid": "7573b401-7c4a-437a-b932-ea1cc6128690",
      "developer_name": "John Doe"
    }
  ]
}
```

---

### 10. Approve Physician Request - NEW
**Endpoint:** `PUT /api/admin/validation-projects/:project_id/physicians/:physicianId/approve`
**Auth:** Admin JWT

**Request Body:** (Empty)

**Response (Success):**
```json
{
  "success": true,
  "message": "Physician approved successfully",
  "data": {
    "project_id": 1,
    "physician_id": 4
  }
}
```

**Response (Cap Reached):**
```json
{
  "success": false,
  "message": "Cannot approve: physician cap for this project has been reached"
}
```

---

### 11. Reject Physician Request - NEW
**Endpoint:** `PUT /api/admin/validation-projects/:project_id/physicians/:physicianId/reject`
**Auth:** Admin JWT

**Request Body:**
```json
{
  "reason": "Physician does not meet required specialization"
}
```

**Response (Success):**
```json
{
  "success": true,
  "message": "Physician request rejected",
  "data": {
    "project_id": 1,
    "physician_id": 4,
    "reason": "Physician does not meet required specialization"
  }
}
```

---

### 12. Revoke Physician Access - NEW
**Endpoint:** `PUT /api/admin/validation-projects/:project_id/physicians/:physicianId/revoke`
**Auth:** Admin JWT

**Request Body:**
```json
{
  "reason": "Physician violated usage guidelines"
}
```

**Response (Success):**
```json
{
  "success": true,
  "message": "Physician access revoked. Developer has been notified to rotate the Kasm cast key.",
  "data": {
    "project_id": 1,
    "physician_id": 4,
    "reason": "Physician violated usage guidelines"
  }
}
```

---

### 13. Get All Access Logs (Including Host Approvals) - NEW
**Endpoint:** `GET /api/admin/access-logs`
**Auth:** Admin JWT

**Query Parameters:**
- `page` (optional): Default 1
- `limit` (optional): Default 100

**Response (Success):**
```json
{
  "success": true,
  "data": {
    "logs": [
      {
        "id": 1,
        "project_id": null,
        "user_type": "admin",
        "user_id": 2,
        "event": "host_approved",
        "ip": "192.168.1.1",
        "user_agent": "Mozilla/5.0...",
        "created_at": "2026-12-07T10:00:00.000Z",
        "user_name": "Admin User",
        "project_code": null,
        "project_title": null
      },
      {
        "id": 2,
        "project_id": 1,
        "user_type": "physician",
        "user_id": 4,
        "event": "link_issued",
        "ip": "192.168.1.100",
        "user_agent": "Mozilla/5.0...",
        "created_at": "2026-12-07T10:30:00.000Z",
        "user_name": "Emily Carter",
        "project_code": "VP-BSHPDEFG",
        "project_title": "Chest AI Validation Study"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 100
    }
  }
}
```

---

### 14. Get Project Access Logs - NEW
**Endpoint:** `GET /api/admin/validation-projects/:project_id/access-logs`
**Auth:** Admin JWT

**Query Parameters:**
- `page` (optional): Default 1
- `limit` (optional): Default 100

**Response (Success):**
```json
{
  "success": true,
  "data": {
    "logs": [
      {
        "id": 1,
        "project_id": 1,
        "user_type": "physician",
        "user_id": 4,
        "event": "link_issued",
        "ip": "192.168.1.100",
        "user_agent": "Mozilla/5.0...",
        "created_at": "2026-12-07T10:30:00.000Z",
        "user_name": "Emily Carter"
      },
      {
        "id": 2,
        "project_id": 1,
        "user_type": "physician",
        "user_id": 5,
        "event": "link_denied",
        "ip": "192.168.1.101",
        "user_agent": "Mozilla/5.0...",
        "created_at": "2026-12-07T10:35:00.000Z",
        "user_name": "Jonathan Doe"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 100
    }
  }
}
```

---

### 15. Get User Access Logs - NEW
**Endpoint:** `GET /api/admin/access-logs/:user_type/:user_id`
**Auth:** Admin JWT

**URL Parameters:**
- `user_type`: `developer`, `physician`, or `admin`
- `user_id`: The user's ID

**Query Parameters:**
- `page` (optional): Default 1
- `limit` (optional): Default 100

**Example URL:** `GET /api/admin/access-logs/physician/4`

**Response (Success):**
```json
{
  "success": true,
  "data": {
    "logs": [
      {
        "id": 1,
        "project_id": 1,
        "user_type": "physician",
        "user_id": 4,
        "event": "link_issued",
        "ip": "192.168.1.100",
        "user_agent": "Mozilla/5.0...",
        "created_at": "2026-12-07T10:30:00.000Z",
        "project_code": "VP-BSHPDEFG",
        "project_title": "Chest AI Validation Study"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 100
    }
  }
}
```

---

### 16. Get Project Access Statistics - NEW
**Endpoint:** `GET /api/admin/validation-projects/:project_id/access-stats`
**Auth:** Admin JWT

**Response (Success):**
```json
{
  "success": true,
  "data": {
    "link_issued": 15,
    "link_denied": 3,
    "link_changed": 2,
    "host_approved": 1,
    "access_revoked": 1
  }
}
```

---

## UPDATED Existing Endpoints (2)

### 17. Approve Project - UPDATED
**Endpoint:** `PUT /api/admin/validation-projects/:project_id/approve`
**Auth:** Admin JWT

**Request Body:**
```json
{
  "notes": "Project looks good, approved."
}
```

**Response (Success):**
```json
{
  "success": true,
  "message": "Project approved successfully",
  "data": {
    "project_id": 1,
    "status": "published",
    "published_at": "2026-12-07T10:00:00.000Z"
  }
}
```

**Response (Host Not Approved - NEW CHECK):**
```json
{
  "success": false,
  "message": "Project Kasm host must be approved before the project can be approved"
}
```

---

## 📝 Test Scenarios

### Scenario 1: Complete Developer Flow
1. Create a draft project (existing endpoint)
2. Save workspace settings with cast URL via step3-tools (Endpoint #2 - UPDATED)
3. Publish project (existing endpoint)
4. Wait for admin to approve host

### Scenario 2: Complete Admin Flow
1. List pending Kasm hosts (Endpoint #4)
2. Approve a host (Endpoint #6)
3. List pending physician requests (Endpoint #8)
4. Approve a physician (Endpoint #9)
5. View access logs (Endpoint #13 or #14)

### Scenario 3: Complete Physician Flow
1. List available projects (Endpoint #3)
2. Request access to a project (Endpoint #4)
3. Wait for admin approval
4. Get workspace link (Endpoint #5)
5. Render iframe with the URL

### Scenario 4: Revoke and Rotate
1. Admin revokes physician access (Endpoint #11)
2. Developer sees rotation flag in project
3. Developer rotates cast key (Endpoint #1 - NEW)
4. Physician can no longer access with old link

### Scenario 5: Security Test
1. Physician tries to get link before approval → 403
2. Physician tries to get link after expiry → 403
3. Physician tries to get link for rejected project → 403
4. Physician tries to get link with locked account → 403
5. Admin tries to approve project with pending host → 409
6. Admin tries to approve beyond physician cap → 409
7. Developer tries to save invalid cast URL → 400
8. Developer tries to save Kasm URL without checklist → 400

---

## 🚨 Common Error Responses

### 400 Bad Request
```json
{
  "success": false,
  "message": "Invalid input or validation error"
}
```

### 403 Forbidden
```json
{
  "success": false,
  "message": "Access denied"
}
```

### 404 Not Found
```json
{
  "success": false,
  "message": "Resource not found"
}
```

### 409 Conflict
```json
{
  "success": false,
  "message": "Resource conflict or rule violation"
}
```

### 500 Internal Server Error
```json
{
  "success": false,
  "message": "Internal server error"
}
```

---

## 📌 Notes

1. **All dates should be in ISO 8601 format:** `YYYY-MM-DD` or `YYYY-MM-DDTHH:mm:ss.sssZ`
2. **Cast URL format:** Must be `https://<host>/#/cast/<key>` where key is 4-64 alphanumeric characters
3. **Generic 403:** The physician workspace endpoint returns a generic "Access denied" message for security - it does not reveal which rule failed.
4. **Rate Limiting:** Consider adding rate limiting to the physician workspace endpoint in production.
5. **Cache Control:** The workspace link endpoint sets `Cache-Control: no-store` to prevent caching of sensitive URLs.
