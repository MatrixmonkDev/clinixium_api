# Validation Project Creation API

## Overview
This API enables developers to create validation projects through a 5-step guided workflow with draft saving capabilities.

## Prerequisites
1. Run the SQL migration script to create required tables
2. Add pricing to `medical_departments` table:

```sql
ALTER TABLE `medical_departments`
ADD COLUMN `base_hourly_rate` decimal(10,2) DEFAULT NULL,
ADD COLUMN `currency` varchar(3) DEFAULT 'USD',
ADD COLUMN `min_rate_increase_percent` decimal(5,2) DEFAULT 0;
```

3. Install nanoid dependency:
```bash
npm install nanoid
```

## API Endpoints

### Base URL
All endpoints are prefixed with `/api/developer`

### Authentication
All endpoints require `authMiddleware(['developer'])` - Bearer token in Authorization header.

---

## Calculate Volume Metrics (Live Auto-calculation)

### POST `/api/developer/projects/calculate-volume-metrics`

Calculate volume metrics in real-time when user fills in Step 2 fields. This provides live auto-calculation for editable fields.

**Request Body:**
```json
{
  "total_cases": 80,
  "forms_per_case": 1,
  "physician_count": 5,
  "avg_form_minutes": 15
}
```

**Required Fields:**
- `total_cases` - Total number of cases
- `forms_per_case` - Forms per case
- `physician_count` - Number of physicians

**Optional Fields:**
- `avg_form_minutes` - Average minutes per form (defaults to 15 if not provided)

**How It Works:**

**Option 1: Use Default Time (15 minutes)**
```json
{
  "total_cases": 80,
  "forms_per_case": 1,
  "physician_count": 5
}
```
Uses default 15 minutes per form.

**Option 2: Use Custom Average Time**
```json
{
  "total_cases": 80,
  "forms_per_case": 1,
  "physician_count": 5,
  "avg_form_minutes": 20
}
```
Uses custom 20 minutes per form.

**Note:** Forms are selected in Step 3. Step 2 uses a default/custom average time for estimation. Step 3 will recalculate using actual form times from mapped forms.

**Response:**
```json
{
  "success": true,
  "data": {
    "hours_per_physician": 4.00,
    "forms_per_hour": 4.00,
    "max_forms_per_physician": 16,
    "total_forms": 80,
    "total_work_hours": 20.00,
    "calculation_note": "Based on 15 minutes average per form. Step 3 will recalculate using actual form times from mapped forms."
  }
}
```

**Calculation Formula:**
```
total_forms = total_cases × forms_per_case
total_work_minutes = total_forms × avg_form_minutes
total_work_hours = total_work_minutes / 60
hours_per_physician = total_work_hours / physician_count
forms_per_hour = 60 / avg_form_minutes
max_forms_per_physician = hours_per_physician × forms_per_hour
```

**Usage:**
1. User fills `total_cases` and `forms_per_case` in Step 2 UI
2. Frontend calls this endpoint with those values
3. Frontend auto-fills `hours_per_physician`, `forms_per_hour`, `max_forms_per_physician`
4. User can edit these auto-filled values if needed
5. Step 3 will recalculate using actual form times from mapped forms

**Example:**
```
Input: total_cases=80, forms_per_case=1, physician_count=5, avg_form_minutes=15
Output: hours_per_physician=4.00, forms_per_hour=4.00, max_forms_per_physician=16
```

---

## Step 1: Setup

### POST `/api/developer/projects/step1-setup`

Create new project setup information.

**Request Body:**
```json
{
  "project_title": "Cardiac CT Validation Study",
  "internal_reference": "CT-CARD-2024-001",
  "description": "Validation of AI model for cardiac CT analysis",
  "validation_objective": "Validate AI model accuracy in detecting coronary artery disease",
  "physician_instructions": "Review each case and annotate findings",
  "start_date": "2024-12-01",
  "deadline": "2024-12-31",
  "priority": "normal", // enum: 'low', 'normal', 'high', 'urgent'
  "medical_department_id": 1, // Required - from medical_departments table
  "specializations": [
    {
      "category_id": 5,
      "physician_count": 6
    }
  ],
  "developer_hourly_rate": 160.00, // Optional - if not provided, uses department base rate
  "platform_fee_percent": 15.00, // Optional - defaults to 15%
  "is_draft": true // Set to false to move to next step
}
```

**Important:**
- Do NOT send `project_id` in Step 1 - it only creates new projects
- Use the returned `project_id` for Steps 2, 3, 4, 5

**Response:**
```json
{
  "success": true,
  "message": "Draft saved successfully",
  "data": {
    "project_id": 123,
    "project_code": "VP-ABC12345",
    "base_hourly_rate": 150.00,
    "developer_hourly_rate": 150.00,
    "step": 1,
    "is_draft": true
  }
}
```

**Key Features:**
- Only creates new projects (no updates in Step 1)
- Auto-generates `project_code` for new projects
- Auto-populates `base_hourly_rate` from department
- Returns `project_id` for use in subsequent steps
- Initializes `developer_hourly_rate` to base rate
- Saves specializations (category + physician count)
- Supports both new project creation and draft updates

---

## Step 2: Workforce

### POST `/api/developer/projects/step2-workforce`

Configure physician allocation and workload settings.

**Request Body:**
```json
{
  "project_id": 123,
  "physician_count": 5,
  "minimum_years_experience": 3,
  "minimum_platform_rating": 4.0,
  "state_licensing_requirement": "Any active US state license",
  "required_certifications": "Board certification in relevant specialty",
  "volume_settings": {
    "total_cases": 80,
    "cases_per_physician": 17,
    "forms_per_case": 1,
    "throughput_per_day": 5
  },
  "consistency_checks": [
    {
      "check_type": "data_quality",
      "check_description": "Ensure all DICOM files are valid"
    }
  ],
  "is_draft": true
}
```

**Response:**
```json
{
  "success": true,
  "message": "Workforce settings saved",
  "data": {
    "project_id": 123,
    "step": 2,
    "is_draft": true
  }
}
```

**Key Features:**
- Saves eligibility rules for physician matching
- Configures volume and throughput settings
- Auto-calculates estimated completion days
- Records consistency checks

---

## Step 3: Tools

### POST `/api/developer/projects/step3-tools`

Configure forms, workspace, and Kasm integration.

**Request Body:**
```json
{
  "project_id": 123,
  "use_kasm": true,
  "kasm_workspace_url": "https://dummy-kasm-workspace.com/demo",
  "kasm_workspace_reference": "KASM-REF-001",
  "anonymized_case_id_prefix": "ANON-",
  "workspace_available_from": "2024-12-01",
  "workspace_available_until": "2024-12-31",
  "physician_access_expiry": "2024-12-31",
  "workspace_usage_guidelines": "Follow all security protocols...",
  "physician_login_instructions": "Use your credentials to login...",
  "technical_support_email": "support@clinixium.com",
  "case_form_mapping": [
    {
      "case_code": "CASE-000001",
      "form_template_ids": [1]
    },
    {
      "case_code": "CASE-000002",
      "form_template_ids": [1]
    },
    {
      "case_code": "CASE-000003",
      "form_template_ids": [2]
    }
  ],
  "workspace_settings": {
    "workspace_type": "kasm",
    "access_control": "restricted",
    "data_retention_days": 30,
    "allow_download": false,
    "allow_export": false,
    "developer_visibility": "private"
  },
  "is_draft": true
}
```

**Response:**
```json
{
  "success": true,
  "message": "Tools settings saved",
  "data": {
    "project_id": 123,
    "step": 3,
    "is_draft": true
  }
}
```

**Key Features:**
- Supports Kasm workspace integration (dummy URL allowed)
- Case-to-form mapping for individual case assignments
- Configurable workspace security settings
- Data retention and export controls

---

## Step 4: Budget

### POST `/api/developer/projects/step4-budget`

Configure pricing and payment settings.

**Request Body:**
```json
{
  "project_id": 123,
  "developer_hourly_rate": 160.00, // Must be >= base_hourly_rate (e.g., 150)
  "platform_fee_percent": 15.00,
  "reserved_hours": 50.0,
  "simulate_funding": false, // Set to true for development testing
  "is_draft": true
}
```

**Response:**
```json
{
  "success": true,
  "message": "Budget settings saved",
  "data": {
    "project_id": 123,
    "base_hourly_rate": 150.00,
    "developer_hourly_rate": 160.00,
    "effective_rate": 160.00,
    "physician_compensation": 8000.00,
    "platform_fee_amount": 1200.00,
    "total_estimated_cost": 9200.00,
    "step": 4,
    "is_draft": true
  }
}
```

**Pricing Formula:**
```
Effective Rate = Developer Rate
Physician Compensation = Effective Rate × Reserved Hours
Platform Fee = Physician Compensation × (Platform Fee % / 100)
Total Cost = Physician Compensation + Platform Fee
```

**Validation:**
- Developer rate cannot be lower than department base rate
- No tax calculation (removed as requested)

---

## Step 5: Publish

### POST `/api/developer/projects/publish`

Submit project for review or direct publication.

**Request Body:**
```json
{
  "project_id": 123,
  "nda_accepted": true,
  "phi_compliance_accepted": true,
  "payment_terms_accepted": true,
  "accuracy_confirmation": true,
  "is_draft": false // Set to true to save as final draft
}
```

**Response:**
```json
{
  "success": true,
  "message": "Project submitted for review",
  "data": {
    "project_id": 123,
    "status": "pending_review",
    "step": 5,
    "is_draft": false
  }
}
```

**Key Features:**
- Requires all terms to be accepted
- Auto-initializes submission checklist
- Updates project status to pending_review

---

## Additional Endpoints

### GET `/api/developer/projects/:project_id/summary`

Get complete project summary for review step.

**Response:**
```json
{
  "success": true,
  "data": {
    "project": { /* All project fields */ },
    "specializations": [ /* Array of specializations */ ],
    "form_templates": [ /* Array of assigned forms */ ],
    "eligibility_rules": [ /* Array of eligibility rules */ ],
    "volume_settings": { /* Volume configuration */ },
    "workspace_settings": { /* Workspace configuration */ },
    "terms_acceptance": { /* Terms acceptance status */ },
    "checklist": [ /* Submission checklist */ ]
  }
}
```

---

### GET `/api/developer/projects`

List developer's projects with pagination.

**Query Parameters:**
- `status` (optional): Filter by status (draft, pending_review, published, archived)
- `page` (optional): Page number (default: 1)
- `limit` (optional): Items per page (default: 20)

**Response:**
```json
{
  "success": true,
  "data": {
    "projects": [ /* Array of projects */ ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 50,
      "pages": 3
    }
  }
}
```

---

### DELETE `/api/developer/projects/:project_id`

Delete a draft project.

**Response:**
```json
{
  "success": true,
  "message": "Project deleted successfully"
}
```

**Note:** Only draft projects can be deleted.

---

### GET `/api/developer/departments/:department_id/pricing`

Get department pricing information.

**Response:**
```json
{
  "success": true,
  "data": {
    "id": 1,
    "name": "Cardiology",
    "base_hourly_rate": 150.00,
    "currency": "USD",
    "min_rate_increase_percent": 0
  }
}
```

---

### GET `/api/developer/projects/:project_id/cases`

Get all cases for a project with their form mappings (for Tools step).

**Response:**
```json
{
  "success": true,
  "data": {
    "cases": [
      {
        "id": 1,
        "project_id": 123,
        "case_code": "CASE-000001",
        "case_number": 1,
        "status": "pending",
        "form_mappings": [
          {
            "id": 1,
            "form_template_id": 1,
            "form_title": "Patient Medical History Form",
            "form_order": 1
          }
        ]
      },
      {
        "id": 2,
        "project_id": 123,
        "case_code": "CASE-000002",
        "case_number": 2,
        "status": "pending",
        "form_mappings": []
      }
    ],
    "forms_per_case": 1
  }
}
```

---

## Workflow Example

### Frontend Implementation Flow:

```javascript
// Step 1: Initialize project
const step1Response = await fetch('/api/developer/projects/step1-setup', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    project_title: "My Project",
    medical_department_id: 1,
    specializations: [{ category_id: 5, physician_count: 6 }],
    is_draft: true
  })
});
const { project_id } = await step1Response.json().data;

// Step 2: Configure workforce
await fetch('/api/developer/projects/step2-workforce', {
  method: 'POST',
  headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    project_id,
    physician_count: 6,
    is_draft: true
  })
});

// Step 3: Configure tools
await fetch('/api/developer/projects/step3-tools', {
  method: 'POST',
  headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    project_id,
    use_kasm: true,
    kasm_workspace_url: 'https://dummy-kasm-workspace.com/demo',
    is_draft: true
  })
});

// Step 4: Configure budget
await fetch('/api/developer/projects/step4-budget', {
  method: 'POST',
  headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    project_id,
    developer_hourly_rate: 160,
    reserved_hours: 50,
    is_draft: true
  })
});

// Step 5: Publish
await fetch('/api/developer/projects/publish', {
  method: 'POST',
  headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    project_id,
    publication_mode: 'admin_review',
    nda_accepted: true,
    phi_compliance_accepted: true,
    payment_terms_accepted: true,
    accuracy_confirmation: true,
    notify_physicians: true,
    is_draft: false
  })
});
```

---

## Error Handling

All endpoints return consistent error responses:

```json
{
  "success": false,
  "message": "Error description"
}
```

Common error codes:
- `400`: Validation error or invalid input
- `401`: Unauthorized (missing or invalid token)
- `404`: Project not found
- `500`: Server error

---

## Database Tables Created

1. `validation_projects` - Main project table
2. `project_specializations` - Category/physician count mappings
3. `project_eligibility_rules` - Physician eligibility criteria
4. `project_consistency_checks` - Data quality checks
5. `project_volume_settings` - Volume and throughput config (includes forms_per_case)
6. `project_workspace_settings` - Workspace security settings
7. `project_terms_acceptance` - Legal terms acceptance
8. `project_cases` - Individual cases (CASE-000001, etc.)
9. `project_case_form_mapping` - Forms assigned to each case
10. `project_submission_checklist` - Pre-submission checklist

---

## Notes

- **Draft Saving**: Each step supports `is_draft: true` to save progress without publishing
- **Project Code**: Auto-generated on first save (Step 1)
- **Department Pricing**: Auto-populated from `medical_departments.base_hourly_rate`
- **Rate Validation**: Developer cannot set rate lower than department base rate
- **No Tax**: Tax functionality removed as requested
- **Kasm Dummy URL**: Supported for development - use any valid URL format
- **Step Tracking**: Each endpoint returns current step number
- **Ownership**: All operations verify developer ownership before proceeding
- **Forms per Case**: Controls how many forms can be assigned to each case (1 = single form, >1 = multiple forms)
- **Case Generation**: Auto-generates cases (CASE-000001, etc.) based on total_cases in Workforce step
- **Case-to-Form Mapping**: Allows mapping specific forms to individual cases in Tools step

---

## Testing

Use Postman or similar tool to test endpoints. Remember to:
1. Include valid Bearer token in Authorization header
2. Ensure medical department has `base_hourly_rate` set
3. Use valid IDs for foreign key references
4. Set `is_draft: true` during development to avoid accidental publishing
