# Clinixium API - Complete Feature Documentation

## 📋 Table of Contents
- [Project Overview](#project-overview)
- [User Roles](#user-roles)
- [Shared Features](#shared-features)
- [Physician Features](#physician-features)
- [Developer Features](#developer-features)
- [Admin Features](#admin-features)
- [Core Workflows](#core-workflows)
- [Security Features](#security-features)
- [Database Schema](#database-schema)
- [API Endpoints](#api-endpoints)

---

## Project Overview

**Clinixium API** is a comprehensive physician validation and case annotation platform that connects three user roles (Physicians, Developers, and Admins) in a secure, role-based system. The platform enables developers to create medical validation projects, physicians to complete case annotations through secure Kasm workspaces, and admins to oversee the entire ecosystem with advanced RBAC controls.

### Technology Stack
- **Backend**: Node.js with Express (ES6 Modules)
- **Database**: MySQL 8.0+ with connection pooling
- **Cache/Queue**: Redis (for verification queues)
- **Authentication**: JWT (Access + Refresh tokens) + 2FA (Google Authenticator)
- **Security**: Helmet, CORS, Rate Limiting, Bcrypt password hashing
- **Email**: Mailjet (transactional emails with templates)
- **Payments**: Stripe (sandbox mode)
- **Workspace**: Kasm (virtual workspace integration)
- **Validation**: Joi (input validation)

---

## User Roles

### 1. Physicians (P)
- Public registration with email verification
- Mandatory 6-step onboarding process
- 2FA (Google Authenticator) required
- Browse published projects by department
- Apply for project access
- Complete assigned cases with form submissions
- Earn payouts for completed work
- Manage profile (requires admin approval for changes)

### 2. Developers (D)
- Manual account creation (admin-controlled)
- Create validation projects (4-step wizard)
- Build dynamic forms with form builder
- Define physician requirements & eligibility
- Configure Kasm workspaces
- Set pricing and budget
- Publish projects for physician applications
- Review physician applications
- Monitor project progress and workspace access

### 3. Admins (A)
- Manual account creation (super admin)
- Full RBAC system (roles, modules, permissions)
- Manage all users (physicians, developers, staff)
- Approve/reject developer projects
- Approve/reject form templates
- Manage medical departments, categories, modalities
- Configure Kasm hosts
- Monitor login activity and security
- Approve profile change requests
- Review NPI and medical license verifications
- Handle payout approvals

---

## Shared Features

### Authentication & Authorization
- **JWT Token System**
  - Access Token (15 minutes expiry)
  - Refresh Token (30 days expiry)
  - Token blacklist for secure logout
  - Automatic token refresh

- **Generic Auth Endpoints**
  - `POST /api/auth/refresh` - Refresh access token
  - `POST /api/auth/logout` - Logout (revoke tokens)

### Security Features
- **Account Lockout Protection**
  - 3-level progressive blocking system
  - Level 1: 3 failed attempts → 5 minutes block
  - Level 2: 8 failed attempts → 15 minutes block
  - Level 3: 18 failed attempts → 60 minutes block
  - Configurable via admin panel

- **Login Activity Tracking**
  - Track all login attempts (success/failed)
  - IP address logging
  - Browser/user-agent tracking
  - Failure reason recording

- **Session Management**
  - View all active sessions
  - Revoke specific sessions
  - Multi-device login detection
  - Session timeout handling

- **Security Middleware**
  - Helmet security headers (CSP, HSTS, X-Frame-Options)
  - CORS configuration
  - Rate limiting (100 requests/15 minutes)
  - Input validation with Joi
  - SQL injection prevention

### File Upload System
- **Multi-part Upload**
  - Document type categorization (identity, medical, profile, compliance)
  - File size validation
  - MIME type validation
  - Storage provider support (local, S3)

- **Upload Management**
  - View own uploads
  - Delete uploads
  - Verification status tracking
  - Admin verification workflow

### Profile Management
- **Basic Profile**
  - View profile
  - Update profile
  - Change password
  - Profile edit verification (requires admin approval for Physicians & Developers)

- **Profile Change Audit**
  - Track all profile change requests
  - Admin approval/rejection workflow
  - Change history logging
  - Statistics dashboard

### Email System
- **Email Templates**
  - Registration verification
  - Password reset
  - 2FA setup
  - Profile change verification
  - Project application updates
  - Case assignment notifications
  - Payout notifications
  - Compliance reminders

- **Template Management**
  - HTML email templates with header/footer
  - Theme support
  - Editable verification emails
  - Mailjet integration

### Kasm Proxy System
- **Secure Workspace Access**
  - Token-based public endpoint
  - Redirect to Kasm workspace
  - IP + user-agent binding
  - Session token generation

### Payout System
- **Payout Management**
  - Payout record creation
  - Payout status tracking (pending, approved, processing, completed, failed)
  - Payment method support (internal_wallet, stripe_sandbox, stripe_live)
  - Transaction audit trail

---

## Physician Features

### Authentication
- **Registration**
  - Email registration
  - Password validation
  - Email verification (pending)
  - Account creation

- **Login**
  - Email/password login
  - 2FA verification (if enabled)
  - Session token generation
  - Login history tracking

- **Two-Factor Authentication (2FA)**
  - Setup 2FA with Google Authenticator
  - Generate QR code
  - Verify 2FA token
  - Confirm 2FA setup
  - Disable 2FA

### Onboarding (6-Step Process)

#### Step 1: 2FA Setup
- Complete Google Authenticator setup
- Verify 2FA is working
- Mark step as complete

#### Step 2: Clinical Profile
- **Personal Information**
  - First name, last name
  - Phone number with country code
  - Timezone selection
  - Language preference

- **Professional Details**
  - Medical title
  - Career start year
  - Primary department selection
  - Multiple department associations
  - Medical category/sub-specialty selection
  - Practice setting selection
  - Imaging modality experience
  - AI annotation experience

- **Department Associations**
  - Select primary department
  - Add multiple departments
  - Set department priority

- **Category Associations**
  - Select medical categories
  - Sub-specialty selection
  - Hierarchical category support

- **Practice Settings**
  - Select practice settings
  - Add custom practice setting
  - Multiple settings support

- **Imaging Modalities**
  - Select imaging modalities
  - Add custom modality
  - Experience level tracking

- **AI Annotation Experience**
  - Select AI experience levels
  - Multiple experience types

#### Step 3: Medical Credentials
- **NPI Verification**
  - NPI number entry
  - NPI validation
  - Board certification details
  - Certification upload

- **Medical Licenses**
  - State license number
  - State selection
  - License expiration date
  - License document upload
  - Multiple state licenses
  - Verification queue submission

- **Board Certifications**
  - Certification name
  - Issuing organization
  - Certification date
  - Expiration date
  - Document upload

#### Step 4: Identity Verification
- **Government ID Upload**
  - ID type selection
  - Front side upload
  - Back side upload
  - Document verification

- **Selfie Upload**
  - Photo upload
  - Face verification
  - Manual or Stripe Identity verification

- **Verification Status**
  - Pending verification
  - Under review
  - Approved/Rejected
  - Rejection reason

#### Step 5: Compliance
- **Document Agreements**
  - Agreement template selection
  - Document review
  - Electronic signature
  - Agreement upload

- **Conflict of Interest**
  - Conflict of interest declaration
  - Additional details
  - Signature

- **Compliance Documents**
  - Document upload
  - Document type categorization
  - Verification status

#### Step 6: Final Completion
- Review all onboarding data
- Confirm completion
- Mark as onboarded
- Unlock project access

### Onboarding Management
- **Progress Tracking**
  - View current onboarding step
  - Step completion status
  - Pending steps

- **Data Retrieval**
  - Retrieve all onboarding data in single response
  - Edit incomplete steps
  - Skip optional steps

- **Reset Onboarding**
  - Reset onboarding progress (testing only)

### Project Management
- **Project Listing**
  - View all published projects
  - Filter by department
  - Filter by status
  - Search projects
  - View project details

- **Project Details**
  - Project title and description
  - Department and category
  - Physician requirements
  - Compensation details
  - Project timeline
  - Workspace availability

- **Project Access Request**
  - Apply for project access
  - Submit bid/pricing
  - View application status
  - View rejection reason

- **Declined Projects**
  - View declined project list
  - Decline projects from project list
  - View decline history

### Case Management
- **Case Listing**
  - View assigned cases
  - Filter by project
  - Filter by status
  - View case details

- **Case Details**
  - Case code and number
  - Project information
  - Form requirements
  - Deadline information
  - Status tracking

- **Form Submission**
  - Submit forms for assigned cases
  - Dynamic form rendering
  - Field validation
  - File upload support
  - Draft saving
  - Final submission

- **Query Management**
  - Respond to admin/developer queries
  - View query history
  - Submit clarification responses
  - Track query resolution

### Workspace Access
- **Workspace Link**
  - Get direct Kasm workspace URL
  - Security checks
  - Access validation

- **Workspace Token**
  - Generate session token
  - IP + user-agent binding
  - Token expiration
  - Token refresh

- **Workspace Access Logs**
  - View own access history
  - Track session duration
  - Access timestamps

### Profile Management
- **View Profile**
  - Personal information
  - Professional details
  - Credentials
  - Compliance status

- **Update Profile**
  - Update personal information
  - Update professional details
  - Upload documents
  - Submit for admin approval

- **Change Password**
  - Current password verification
  - New password validation
  - Password update

### Wallet & Payouts
- **View Wallet**
  - Current balance
  - Total earnings
  - Total withdrawn
  - Transaction history

- **Payout History**
  - View payout records
  - Filter by status
  - View payout details

- **Withdraw Funds**
  - Request withdrawal
  - Select payment method
  - Track withdrawal status

### Session Management
- **View Sessions**
  - List all active sessions
  - Device information
  - Login timestamps
  - IP addresses

- **Revoke Sessions**
  - Revoke specific session
  - Revoke all sessions
  - Logout from all devices

### Login History
- **View Login History**
  - All login attempts
  - Success/failure status
  - IP addresses
  - Browser information
  - Timestamps

---

## Developer Features

### Authentication
- **Login**
  - Email/password login
  - 2FA verification (if enabled)
  - Session token generation
  - Login history tracking

- **Two-Factor Authentication (2FA)**
  - Setup 2FA with Google Authenticator
  - Generate QR code
  - Verify 2FA token
  - Confirm 2FA setup
  - Disable 2FA

### Profile Management
- **View Profile**
  - Personal information
  - Organization details
  - Billing information
  - Representative details

- **Update Profile**
  - Update personal information
  - Update organization details
  - Update billing information
  - Submit for admin approval

- **Change Password**
  - Current password verification
  - New password validation
  - Password update

### Validation Project Management (4-Step Wizard)

#### Step 1: Setup
- **Basic Information**
  - Project title
  - Project code (auto-generated)
  - URL slug (SEO-friendly)
  - Internal reference
  - Description
  - Validation objective
  - Physician instructions

- **Timeline & Priority**
  - Start date
  - Deadline
  - Priority level (low, normal, high, urgent)

- **Department & Pricing**
  - Medical department selection
  - Base hourly rate (from department)
  - Developer hourly rate (custom)
  - Currency selection

- **Budget Calculation**
  - Physician count
  - Reserved hours per physician
  - Physician compensation
  - Total estimated cost
  - Rate update with budget recalculation

#### Step 2: Workforce
- **Specializations**
  - Medical category selection
  - Sub-specialty support
  - Physician count per category
  - Multiple specializations

- **Eligibility Rules**
  - Experience requirements
  - Certification requirements
  - License requirements
  - Rating requirements
  - Custom rules
  - Required/optional flags

- **Volume Settings**
  - Total cases
  - Forms per case
  - Hours per physician
  - Forms per hour
  - Max forms per physician
  - Volume metrics calculation (weighted approach with 10% buffer)

- **Case Generation**
  - Auto-generate case codes
  - Case number assignment
  - Duplicate prevention

#### Step 3: Tools
- **Form Selection**
  - Select form templates
  - Assign forms to cases
  - Form ordering
  - Required/optional forms
  - Form-to-case mapping

- **Kasm Configuration**
  - Kasm host selection
  - Workspace ID configuration
  - Workspace URL setup
  - Session duration
  - Max concurrent sessions
  - Connection testing (API test, session test)

- **Workspace Guidelines**
  - Workspace usage guidelines
  - Physician login instructions
  - Technical support email

- **Workspace Availability**
  - Workspace available from date
  - Workspace available until date
  - Physician access expiry

#### Step 4: Publish
- **Payment Terms**
  - Payment method selection (credit card, wire transfer, ACH)
  - Payment terms acceptance
  - Escrow terms acceptance
  - Funding confirmation

- **Submission Checklist**
  - Pre-publish checklist items
  - Item completion tracking
  - Completion timestamps

- **Project Submission**
  - Submit for admin review
  - Status: pending_review
  - Review tracking

### Project Management
- **View Projects**
  - List own projects
  - Filter by status (draft, pending_review, published, archived, rejected)
  - Search projects
  - Sort by date/priority

- **Project Details**
  - View complete project information
  - All wizard steps data
  - Project summary API
  - Budget breakdown

- **Edit Projects**
  - Edit draft projects
  - Update wizard steps
  - Budget recalculation
  - Save as draft

- **Delete Projects**
  - Delete own projects
  - Archive projects
  - Confirmation required

- **Project Thumbnail**
  - Upload project thumbnail
  - Image validation
  - Thumbnail display

- **Workspace Link Rotation**
  - Rotate workspace links for published projects
  - Security enhancement
  - Access management

### Form Builder
- **Form Template Management**
  - Create new form templates
  - Edit existing templates
  - Delete templates
  - Archive/restore templates
  - View template details

- **Form Properties**
  - Title and description
  - Version management
  - Status (draft, pending_approval, active, inactive, rejected, archived)
  - Specialty mapping
  - Instructions
  - Estimated completion time
  - Department assignment

- **Field Management**
  - Add fields (10+ types: text, textarea, number, email, file, dropdown, radio, checkbox, date, phone)
  - Edit field properties
  - Delete fields
  - Reorder fields (drag-and-drop)
  - Field validation rules
  - Required/optional fields
  - Width configuration (Bootstrap grid)

- **Field Properties**
  - Field label and name
  - Placeholder text
  - Sort order
  - Min/max length
  - Min/max value
  - Regex pattern
  - Validation message
  - Default value
  - File-specific settings (allowed types, max size)

- **Field Options**
  - Add options for dropdown/radio/checkbox
  - Option label and value
  - Sort order
  - Default selection

- **Category Assignment**
  - Assign medical categories
  - Multiple category support
  - Department filtering

- **Form Submission**
  - Submit for admin approval
  - Status: pending_approval
  - Approval workflow

- **Version History**
  - Track all changes
  - Version snapshots
  - Change summary
  - Change type (created, updated, archived, restored)
  - Rollback support

### Physician Application Management
- **View Applications**
  - List physician applications
  - Filter by project
  - Filter by status (pending, approved, rejected)
  - View application details

- **Review Applications**
  - View physician profile
  - View bid/pricing
  - View credentials
  - Check eligibility

- **Approve/Reject Applications**
  - Approve applications
  - Reject with reason
  - Bulk actions
  - Application tracking

- **Physician Bid List**
  - View bids per project
  - Compare pricing
  - Select physicians
  - Assignment management

### Workspace Access Monitoring
- **Access Logs**
  - View workspace access logs
  - Filter by project
  - Filter by physician
  - Filter by date range
  - Access statistics

- **Session Tracking**
  - Active sessions
  - Session duration
  - Login/logout times
  - IP addresses
  - User-agent information

- **Access Analytics**
  - Total access count
  - Unique physicians
  - Average session duration
  - Peak access times

### Department Pricing Lookup
- **View Department Rates**
  - Base hourly rates
  - Currency information
  - Rate history

### Session Management
- **View Sessions**
  - List all active sessions
  - Device information
  - Login timestamps
  - IP addresses

- **Revoke Sessions**
  - Revoke specific session
  - Revoke all sessions
  - Logout from all devices

### Login History
- **View Login History**
  - All login attempts
  - Success/failure status
  - IP addresses
  - Browser information
  - Timestamps

---

## Admin Features

### Authentication
- **Login**
  - Email/password login
  - 2FA verification (if enabled)
  - Session token generation
  - Login history tracking

- **Two-Factor Authentication (2FA)**
  - Setup 2FA with Google Authenticator
  - Generate QR code
  - Verify 2FA token
  - Confirm 2FA setup
  - Disable 2FA

### Profile Management
- **View Profile**
  - Personal information
  - Role information
  - Permissions

- **Update Profile**
  - Update personal information
  - Change password

- **Change Password**
  - Current password verification
  - New password validation
  - Password update

### RBAC System

#### Role Management
- **Create Roles**
  - Role name
  - Role description
  - System role flag
  - Role assignment

- **View Roles**
  - List all roles
  - Filter by status
  - View role details
  - View role permissions

- **Edit Roles**
  - Update role information
  - Assign/unassign permissions
  - Change system role flag

- **Delete Roles**
  - Delete custom roles
  - System roles protected

- **Duplicate Roles**
  - Clone existing roles
  - Copy permissions
  - Create new role

#### Module Management
- **Create Modules**
  - Module name
  - Display name
  - Description
  - Icon
  - Sort order

- **View Modules**
  - List all modules
  - Filter by status
  - View module details

- **Edit Modules**
  - Update module information
  - Change sort order
  - Enable/disable modules

- **Delete Modules**
  - Delete modules
  - Check dependencies

#### Permission Management
- **Create Permissions**
  - Permission name
  - Display name
  - Description

- **View Permissions**
  - List all permissions
  - Filter by status
  - View permission details

- **Edit Permissions**
  - Update permission information

- **Delete Permissions**
  - Delete permissions
  - Check usage

#### Role-Permission Assignment
- **Assign Permissions**
  - Select role
  - Select module
  - Select permissions
  - Bulk assignment

- **View Assignments**
  - View role permissions
  - Filter by role/module
  - Assignment history

- **Revoke Permissions**
  - Remove specific permissions
  - Bulk removal

#### Staff Management
- **Create Staff**
  - Admin account creation
  - Role assignment
  - Permission assignment
  - Contact information

- **View Staff**
  - List all staff
  - Filter by role
  - Filter by status
  - View staff details

- **Edit Staff**
  - Update staff information
  - Change role
  - Update permissions
  - Enable/disable account

- **Delete Staff**
  - Delete staff accounts
  - Check dependencies

### Physician Management
- **View Physicians**
  - List all physicians
  - Filter by status
  - Filter by onboarding step
  - Filter by department
  - Search physicians
  - View physician details

- **Physician Details**
  - Personal information
  - Professional details
  - Credentials
  - Compliance status
  - Onboarding progress
  - Application history
  - Case assignments
  - Payout history

- **Approve Physicians**
  - Approve pending physicians
  - Approve onboarding completion
  - Unlock project access

- **Reject Physicians**
  - Reject physician registration
  - Reject onboarding
  - Provide rejection reason

- **Revoke Access**
  - Revoke project access
  - Suspend account
  - Reactivate account

- **Delete Physicians**
  - Delete physician accounts
  - Data cleanup

### Developer Management
- **View Developers**
  - List all developers
  - Filter by status
  - Search developers
  - View developer details

- **Developer Details**
  - Personal information
  - Organization details
  - Billing information
  - Project history
  - Form templates

- **Approve Developers**
  - Approve pending developers
  - Grant project creation access

- **Reject Developers**
  - Reject developer registration
  - Provide rejection reason

- **Delete Developers**
  - Delete developer accounts
  - Data cleanup

### Validation Project Management
- **View Projects**
  - List all projects
  - Filter by status (draft, pending_review, published, archived, rejected)
  - Filter by developer
  - Filter by department
  - Search projects
  - View project details

- **Project Details**
  - Complete project information
  - All wizard steps data
  - Developer information
  - Budget breakdown
  - Application status
  - Case assignments

- **Approve Projects**
  - Review project details
  - Approve for publication
  - Set published date
  - Notify developer

- **Reject Projects**
  - Reject project submission
  - Provide rejection reason
  - Return to draft status
  - Notify developer

- **Archive Projects**
  - Archive completed projects
  - Archive rejected projects
  - Archive management

- **Delete Projects**
  - Delete projects
  - Data cleanup

### Form Template Management
- **View Form Templates**
  - List all form templates
  - Filter by status
  - Filter by creator (admin/developer)
  - Filter by department
  - Search templates
  - View template details

- **Form Template Details**
  - Template information
  - Field definitions
  - Category assignments
  - Version history
  - Usage statistics

- **Approve Form Templates**
  - Review developer submissions
  - Approve for use
  - Set as active
  - Notify developer

- **Reject Form Templates**
  - Reject template submission
  - Provide rejection reason
  - Request corrections
  - Notify developer

- **Request Corrections**
  - Request template changes
  - Provide correction details
  - Return to draft status
  - Notify developer

- **Archive/Restore Templates**
  - Archive unused templates
  - Restore archived templates
  - Template lifecycle management

- **Delete Templates**
  - Delete templates
  - Check usage
  - Data cleanup

### Project Physician Management
- **View Applications**
  - List all physician applications
  - Filter by project
  - Filter by status (pending, approved, rejected)
  - Filter by physician
  - View application details

- **Application Details**
  - Physician information
  - Project information
  - Bid/pricing
  - Credentials
  - Eligibility check

- **Approve Applications**
  - Review application
  - Approve physician
  - Grant workspace access
  - Notify physician
  - Track reviewer

- **Reject Applications**
  - Reject application
  - Provide rejection reason
  - Notify physician
  - Track reviewer

- **Revoke Access**
  - Revoke approved access
  - Provide reason
  - Notify physician
  - Update project counts

- **Physician Bid List**
  - View bids per project
  - Compare pricing
  - View physician details
  - Selection support

### Medical Department Management
- **View Departments**
  - List all departments
  - Filter by status
  - Filter by active/inactive
  - View department details

- **Create Departments**
  - Department name
  - Description
  - Base hourly rate
  - Currency
  - Minimum rate increase percent

- **Edit Departments**
  - Update department information
  - Update pricing
  - Enable/disable department

- **Delete Departments**
  - Delete departments
  - Check dependencies
  - Data cleanup

### Medical Category Management
- **View Categories**
  - List all categories
  - Filter by department
  - Filter by status
  - Hierarchical view
  - View category details

- **Create Categories**
  - Category name
  - Parent category (for sub-specialties)
  - Department assignment
  - Description

- **Edit Categories**
  - Update category information
  - Change parent category
  - Change department
  - Enable/disable category

- **Delete Categories**
  - Delete categories
  - Check dependencies
  - Data cleanup

### Practice Setting Management
- **View Practice Settings**
  - List all practice settings
  - Filter by status
  - View setting details

- **Create Practice Settings**
  - Setting name
  - Description

- **Edit Practice Settings**
  - Update setting information
  - Enable/disable setting

- **Delete Practice Settings**
  - Delete settings
  - Check usage
  - Data cleanup

### Imaging Modality Management
- **View Imaging Modalities**
  - List all imaging modalities
  - Filter by status
  - View modality details

- **Create Imaging Modalities**
  - Modality name
  - Description

- **Edit Imaging Modalities**
  - Update modality information
  - Enable/disable modality

- **Delete Imaging Modalities**
  - Delete modalities
  - Check usage
  - Data cleanup

### AI Annotation Experience Management
- **View AI Experiences**
  - List all AI experiences
  - Filter by status
  - View experience details

- **Create AI Experiences**
  - Experience name
  - Description

- **Edit AI Experiences**
  - Update experience information
  - Enable/disable experience

- **Delete AI Experiences**
  - Delete experiences
  - Check usage
  - Data cleanup

### Document Type Management
- **View Document Types**
  - List all document types
  - Filter by category (identity, medical, profile, compliance)
  - Filter by status
  - View type details

- **Create Document Types**
  - Type name
  - Description
  - Category assignment
  - Who can use (P, A, D)

- **Edit Document Types**
  - Update type information
  - Change category
  - Update usage permissions
  - Enable/disable type

- **Delete Document Types**
  - Delete types
  - Check usage
  - Data cleanup

### Kasm Host Management
- **View Kasm Hosts**
  - List all Kasm hosts
  - Filter by status
  - View host details

- **Create Kasm Hosts**
  - Host name
  - API URL
  - API key
  - Workspace configuration
  - Connection testing

- **Edit Kasm Hosts**
  - Update host information
  - Update API credentials
  - Test connection
  - Enable/disable host

- **Delete Kasm Hosts**
  - Delete hosts
  - Check usage
  - Data cleanup

### Workspace Access Monitoring
- **View Access Logs**
  - List all workspace access logs
  - Filter by project
  - Filter by physician
  - Filter by date range
  - Filter by status
  - View log details

- **Access Statistics**
  - Total access count
  - Unique physicians
  - Project-wise access
  - User-wise access
  - Time-based analytics
  - Average session duration
  - Peak access times

- **Access Details**
  - Session information
  - IP address
  - User-agent
  - Login/logout times
  - Duration
  - Project information
  - Physician information

### Case Assignment Management
- **View Case Assignments**
  - List all case assignments
  - Filter by project
  - Filter by physician
  - Filter by status
  - View assignment details

- **Case Assignment Details**
  - Assignment information
  - Case information
  - Physician information
  - Status tracking
  - Timestamps
  - Form submissions

- **Review Submissions**
  - View physician form submissions
  - Review submitted data
  - Check completeness
  - Validate responses

- **Send Queries**
  - Send clarification requests
  - Query on specific fields
  - Query on entire submission
  - Track query status

- **Review Query Responses**
  - View physician responses
  - Evaluate responses
  - Accept or reject
  - Close queries

- **Complete Cases**
  - Mark case as completed
  - Final review
  - Generate payout
  - Notify physician
  - Update project counts

- **Manage Declined Projects**
  - View physician declined projects
  - View decline reasons
  - Analytics on declines

### Profile Approval Management
- **View Change Requests**
  - List all profile change requests
  - Filter by user type (physician/developer)
  - Filter by status (pending, approved, rejected)
  - View request details

- **Request Details**
  - User information
  - Changed fields
  - Old values
  - New values
  - Change timestamp

- **Approve Changes**
  - Review changes
  - Approve profile update
  - Apply changes to profile
  - Notify user
  - Log approval

- **Reject Changes**
  - Reject profile update
  - Provide rejection reason
  - Notify user
  - Log rejection

- **Statistics**
  - Total requests
  - Approved count
  - Rejected count
  - Pending count
  - User-wise statistics

### NPI & Medical License Verification
- **View Verification Queue**
  - List pending verifications
  - Filter by type (NPI, license)
  - Filter by status
  - View verification details

- **Verification Details**
  - Physician information
  - NPI number
  - License information
  - State
  - Expiration date
  - Uploaded documents

- **Approve Verification**
  - Verify NPI
  - Verify license
  - Approve verification
  - Update physician status
  - Notify physician

- **Reject Verification**
  - Reject verification
  - Provide rejection reason
  - Request additional documents
  - Notify physician

### Payout Management
- **View Payouts**
  - List all payouts
  - Filter by status (pending, approved, processing, completed, failed)
  - Filter by physician
  - Filter by project
  - View payout details

- **Payout Details**
  - Payout information
  - Assignment information
  - Physician information
  - Project information
  - Amount
  - Payment method
  - Status tracking
  - Timestamps

- **Approve Payouts**
  - Review payout details
  - Approve for processing
  - Select payment method
  - Initiate Stripe transfer
  - Track approval

- **Process Payouts**
  - Process approved payouts
  - Execute Stripe transfer
  - Update status
  - Handle failures
  - Retry failed payouts

- **Payout Statistics**
  - Total payouts
  - Total amount
  - Pending amount
  - Completed amount
  - Failed amount
  - Physician-wise statistics

### Session Management
- **View Sessions**
  - List all active sessions
  - Filter by user type
  - Filter by user
  - View session details

- **Session Details**
  - User information
  - Device information
  - IP address
  - Login timestamp
  - Last activity

- **Revoke Sessions**
  - Revoke specific session
  - Revoke all user sessions
  - Revoke by IP
  - Force logout

### Login History & Security
- **View Login History**
  - List all login attempts
  - Filter by user type
  - Filter by user
  - Filter by status (success/failed)
  - Filter by IP
  - View attempt details

- **Attempt Details**
  - User information
  - IP address
  - Browser/user-agent
  - Status
  - Failure reason
  - Timestamp

- **Security Dashboard**
  - Total login attempts
  - Success/failure ratio
  - Blocked attempts
  - Active blocks
  - User-wise statistics
  - IP-wise statistics

### Blocking Configuration
- **View Blocking Levels**
  - List all blocking levels
  - View current configuration
  - Level details

- **Edit Blocking Levels**
  - Update max attempts
  - Update block duration
  - Enable/disable level
  - Save configuration

- **Blocking Statistics**
  - Total blocks
  - Level-wise blocks
  - Active blocks
  - User-wise blocks
  - IP-wise blocks

### Onboarding Options Management
- **Departments**
  - View available departments
  - Enable/disable for onboarding

- **Categories**
  - View available categories
  - Enable/disable for onboarding

- **Practice Settings**
  - View available settings
  - Enable/disable for onboarding

- **Imaging Modalities**
  - View available modalities
  - Enable/disable for onboarding

- **AI Experiences**
  - View available experiences
  - Enable/disable for onboarding

### Agreement Template Management
- **View Agreement Templates**
  - List all agreement templates
  - Filter by type
  - Filter by status
  - View template details

- **Create Agreement Templates**
  - Template name
  - Template content
  - Template type
  - Version management

- **Edit Agreement Templates**
  - Update template content
  - Update version
  - Enable/disable template

- **Delete Agreement Templates**
  - Delete templates
  - Check usage
  - Data cleanup

### Email Template Management
- **View Email Templates**
  - List all email templates
  - Filter by type
  - View template details

- **Create Email Templates**
  - Template name
  - Subject line
  - HTML content
  - Template variables

- **Edit Email Templates**
  - Update template content
  - Update subject
  - Test email sending

- **Delete Email Templates**
  - Delete templates
  - Check usage
  - Data cleanup

---

## Core Workflows

### 1. Physician Registration & Onboarding Workflow
```
1. Registration
   ├── Email/password registration
   ├── Account creation (status: pending)
   └── Email verification (pending implementation)

2. Login
   ├── Email/password authentication
   ├── 2FA setup (mandatory)
   ├── Generate access token
   └── Generate refresh token

3. Onboarding (6 Steps)
   ├── Step 1: 2FA Setup
   │   ├── Setup Google Authenticator
   │   ├── Scan QR code
   │   ├── Verify token
   │   └── Confirm setup
   ├── Step 2: Clinical Profile
   │   ├── Personal information
   │   ├── Professional details
   │   ├── Department associations
   │   ├── Category associations
   │   ├── Practice settings
   │   ├── Imaging modalities
   │   └── AI experiences
   ├── Step 3: Medical Credentials
   │   ├── NPI verification
   │   ├── Medical licenses
   │   ├── Board certifications
   │   └── Submit to verification queue
   ├── Step 4: Identity Verification
   │   ├── Government ID upload
   │   ├── Selfie upload
   │   ├── Manual or Stripe Identity verification
   │   └── Wait for approval
   ├── Step 5: Compliance
   │   ├── Document agreements
   │   ├── Conflict of interest declaration
   │   ├── Electronic signature
   │   └── Upload compliance documents
   └── Step 6: Final Completion
       ├── Review all data
       ├── Confirm completion
       └── Mark as onboarded (unlock project access)
```

### 2. Developer Project Creation Workflow
```
1. Login Authentication
   ├── Email/password authentication
   ├── 2FA verification (if enabled)
   └── Generate tokens

2. Project Creation (4-Step Wizard)
   ├── Step 1: Setup
   │   ├── Project information
   │   ├── Department selection
   │   ├── Pricing configuration
   │   ├── Budget calculation
   │   └── Save as draft
   ├── Step 2: Workforce
   │   ├── Specializations
   │   ├── Eligibility rules
   │   ├── Volume settings
   │   ├── Case generation
   │   └── Save as draft
   ├── Step 3: Tools
   │   ├── Form selection
   │   ├── Kasm configuration
   │   ├── Connection testing
   │   └── Save as draft
   └── Step 4: Publish
       ├── Payment terms acceptance
       ├── Submission checklist
       ├── Submit for review
       └── Status: pending_review

3. Admin Review
   ├── Admin reviews project
   ├── Approve/Reject project
   ├── If approved: Status → published
   └── If rejected: Return to draft with reason

4. Physician Applications
   ├── Physicians browse published projects
   ├── Submit applications with bid
   ├── Developer reviews applications
   ├── Approve/Reject applications
   └── Approved physicians get workspace access
```

### 3. Physician Project Application & Case Assignment Workflow
```
1. Browse Projects
   ├── View published projects
   ├── Filter by department
   ├── View project details
   └── Check eligibility

2. Apply for Project
   ├── Submit application
   ├── Provide bid/pricing
   └── Status: pending

3. Application Review
   ├── Developer/Admin reviews application
   ├── Check credentials
   ├── Approve/Reject application
   └── If approved: Grant workspace access

4. Case Assignment
   ├── System assigns cases to approved physicians
   ├── Generate assignment UUID
   ├── Status: assigned
   └── Notify physician

5. Workspace Access
   ├── Physician requests workspace link
   ├── Generate secure token (IP + user-agent binding)
   ├── Redirect to Kasm workspace
   └── Log access
```

### 4. Case Completion & Payout Workflow
```
1. Case Assignment
   ├── Physician views assigned cases
   ├── Access Kasm workspace
   └── Start working on case

2. Form Submission
   ├── Physician submits forms for case
   ├── Dynamic form validation
   ├── File uploads
   ├── Status: submitted
   └── Notify admin/developer

3. Review Process
   ├── Admin/Developer reviews submission
   ├── Send clarification requests (if needed)
   ├── Physician responds to queries
   ├── Final review
   └── Mark as completed

4. Payout Generation
   ├── Case completion triggers payout
   ├── Calculate amount based on budget
   ├── Status: pending
   └── Admin reviews payout

5. Payout Approval
   ├── Admin approves payout
   ├── Select payment method
   ├── Initiate Stripe transfer (sandbox)
   ├── Status: processing → completed
   └── Notify physician
```

### 5. Profile Change Approval Workflow
```
1. Profile Update Request
   ├── Physician/Developer updates profile
   ├── Changes submitted for approval
   ├── Status: pending
   └── Audit log created

2. Admin Review
   ├── Admin views change requests
   ├── Review changed fields
   ├── Old vs new values comparison
   └── Approve/Reject changes

3. Approval
   ├── If approved: Apply changes to profile
   ├── Notify user
   └── Log approval

4. Rejection
   ├── If rejected: Provide reason
   ├── Notify user
   └── Log rejection
```

### 6. NPI & Medical License Verification Workflow
```
1. Credential Submission
   ├── Physician submits NPI in onboarding
   ├── Physician submits medical licenses
   ├── Upload documents
   └── Submit to verification queue

2. Verification Queue
   ├── Admin views pending verifications
   ├── Review NPI number
   ├── Review license information
   └── Verify documents

3. Verification Decision
   ├── If verified: Approve verification
   ├── Update physician status
   ├── Notify physician
   └── If rejected: Provide reason
```

---

## Security Features

### Authentication Security
- **JWT Token System**
  - Access Token: 15 minutes expiry
  - Refresh Token: 30 days expiry
  - Token blacklist for secure logout
  - Automatic token refresh endpoint
  - Token validation middleware

- **Two-Factor Authentication (2FA)**
  - Google Authenticator integration
  - QR code generation
  - Time-based OTP verification
  - 2FA setup mandatory for physicians
  - Optional for admins and developers

- **Password Security**
  - Bcrypt password hashing
  - Salt rounds configuration
  - Password strength validation
  - Password change with current password verification

### Account Security
- **Account Lockout System**
  - 3-level progressive blocking
  - Level 1: 3 failed attempts → 5 minutes block
  - Level 2: 8 failed attempts → 15 minutes block
  - Level 3: 18 failed attempts → 60 minutes block
  - Configurable via admin panel
  - IP-based and user-based tracking

- **Login Activity Tracking**
  - Track all login attempts (success/failed)
  - IP address logging
  - Browser/user-agent tracking
  - Failure reason recording
  - Geographic location (optional)

- **Session Management**
  - View all active sessions
  - Revoke specific sessions
  - Revoke all sessions
  - Multi-device login detection
  - Session timeout handling
  - Last activity tracking

- **Multi-Device Login Detection**
  - Detect concurrent logins
  - Alert user on new device
  - Option to disable multiple devices
  - Session revocation on detection

### API Security
- **Security Headers**
  - Helmet middleware
  - Content Security Policy (CSP)
  - HTTP Strict Transport Security (HSTS)
  - X-Frame-Options
  - X-Content-Type-Options
  - Cross-Origin Embedder Policy

- **CORS Configuration**
  - Origin whitelist
  - Credentials support
  - Allowed methods
  - Allowed headers
  - Preflight handling

- **Rate Limiting**
  - 100 requests per 15 minutes per IP
  - Configurable window size
  - Configurable max requests
  - Disabled in development
  - Redis-backed (optional)

- **Input Validation**
  - Joi schema validation
  - Request body validation
  - Query parameter validation
  - Custom error messages
  - Sanitization

- **SQL Injection Prevention**
  - Parameterized queries
  - MySQL2 prepared statements
  - Input sanitization
  - Query logging

- **XSS Prevention**
  - Input sanitization
  - Output encoding
  - Content Security Policy
  - HttpOnly cookies

### Role-Based Access Control (RBAC)
- **Roles**
  - Super Administrator
  - Operations Admin
  - Custom roles

- **Modules**
  - Physicians
  - Developers
  - Forms
  - Projects
  - Kasm
  - Staff
  - Settings

- **Permissions**
  - View
  - Create
  - Edit
  - Delete
  - Approve
  - Reject

- **Access Control**
  - Middleware-based permission checking
  - Role assignment
  - Permission inheritance
  - Module-based access
  - User type protection (P/A/D)

### Audit & Compliance
- **Profile Change Audit Log**
  - Track all profile change requests
  - Old vs new values
  - Approval/rejection tracking
  - Change history
  - User and timestamp

- **Login History**
  - Complete login attempt history
  - Success/failure tracking
  - IP and browser information
  - Security analytics

- **Workspace Access Logs**
  - Complete workspace access history
  - Session tracking
  - IP and user-agent binding
  - Duration tracking
  - Project and user analytics

### Data Protection
- **Sensitive Data Handling**
  - No secrets in logs
  - Environment variables for configuration
  - Password hashing
  - Token encryption

- **File Upload Security**
  - File type validation
  - File size limits
  - MIME type checking
  - Virus scanning (optional)
  - Storage provider security

---

## Database Schema

### Core User Tables
- `physicians` - Physician profiles with onboarding status
- `admin_mst` - Admin accounts with RBAC
- `developer_mst` - Developer accounts
- `login_activity` - Login attempt tracking
- `blocking_attempts` - Account lockout tracking
- `blocking_config` - Configurable blocking levels

### Onboarding System
- `country_codes` - Country dial codes
- `timezones` - Timezone data
- `medical_departments` - Primary specialties
- `medical_categories` - Sub-specialties (hierarchical)
- `practice_settings` - Practice types
- `imaging_modalities` - Imaging equipment types
- `ai_annotation_experiences` - AI experience levels
- `doc_types` - Document categorization
- `user_uploads` - File uploads (identity, medical, compliance)

### Physician Profile Relations
- `physician_departments` - Many-to-many departments
- `physician_categories` - Many-to-many categories
- `physician_practice_settings` - Practice settings
- `physician_imaging_modalities` - Imaging modalities
- `physician_ai_experiences` - AI experience
- `physician_medical_licenses` - State licenses
- `physician_compliance_documents` - Compliance docs

### RBAC System
- `admin_roles` - Role definitions
- `admin_modules` - Feature modules
- `admin_permissions` - Permissions
- `role_module_permissions` - Role-permission mapping
- `admin_role_assignments` - Admin-role assignments

### Form Builder
- `form_templates` - Dynamic form definitions
- `form_template_categories` - Category assignments
- `form_fields` - Field definitions
- `form_field_options` - Options for select fields
- `form_submissions` - Physician form responses
- `form_submission_data` - Field values
- `form_version_history` - Version tracking

### Project Management
- `validation_projects` - Main project table
- `project_specializations` - Medical category requirements
- `project_eligibility_rules` - Physician eligibility criteria
- `project_volume_settings` - Volume metrics
- `project_cases` - Individual cases
- `project_case_form_mapping` - Form-to-case mapping
- `project_terms_acceptance` - Payment terms
- `project_submission_checklist` - Publishing checklist

### Case Assignment & Workflow
- `project_physicians` - Physician applications
- `physician_case_assignments` - Individual physician progress
- `physician_declined_projects` - Declined projects

### Payment System
- `payouts` - Payout records

### Kasm Integration
- `kasm_hosts` - Kasm server configurations
- `kasm_credentials` - Stored Kasm credentials
- `kasm_projects` - Developer Kasm projects
- `kasm_project_physicians` - Physician access
- `kasm_sessions` - Active session tracking
- `workspace_access_logs` - Access analytics

### Audit & Compliance
- `profile_change_audit_log` - Profile edit requests
- `email_templates` - Email template management
- `agreement_templates` - Compliance agreement templates

---

## API Endpoints

### Shared Endpoints
- `POST /api/auth/refresh` - Refresh access token
- `POST /api/auth/logout` - Logout
- `POST /api/upload` - File upload
- `GET /api/options/departments` - Get departments
- `GET /api/options/categories` - Get categories
- `GET /api/options/settings` - Get practice settings
- `GET /api/options/modalities` - Get imaging modalities
- `GET /api/options/ai-experiences` - Get AI experiences
- `GET /api/options/doc-types` - Get document types
- `GET /api/options/countries` - Get country codes
- `GET /api/options/timezones` - Get timezones
- `GET /api/options/states` - Get states
- `POST /api/profile-update/request` - Request profile change
- `GET /api/profile-update/requests` - View change requests (admin)
- `POST /api/profile-update/approve/:id` - Approve change (admin)
- `POST /api/profile-update/reject/:id` - Reject change (admin)
- `GET /api/profile-update/statistics` - Change statistics (admin)
- `GET /api/kasm-proxy/:token` - Kasm workspace proxy
- `GET /api/payouts` - View payouts
- `GET /api/payouts/:id` - View payout details
- `POST /api/payouts/approve/:id` - Approve payout (admin)
- `POST /api/payouts/process/:id` - Process payout (admin)

### Physician Endpoints
#### Authentication
- `POST /api/physicians/auth/register` - Register
- `POST /api/physicians/auth/login` - Login
- `POST /api/physicians/auth/2fa/setup` - Setup 2FA
- `POST /api/physicians/auth/2fa/verify` - Verify 2FA
- `POST /api/physicians/auth/2fa/confirm` - Confirm 2FA
- `POST /api/physicians/auth/2fa/disable` - Disable 2FA

#### Profile
- `GET /api/physicians/profile` - View profile
- `PUT /api/physicians/profile` - Update profile
- `POST /api/physicians/change-password` - Change password

#### Onboarding
- `GET /api/physicians/onboarding/progress` - Get onboarding progress
- `POST /api/physicians/onboarding/step1` - Step 1: 2FA Setup
- `POST /api/physicians/onboarding/step2` - Step 2: Clinical Profile
- `POST /api/physicians/onboarding/step3` - Step 3: Medical Credentials
- `POST /api/physicians/onboarding/step4` - Step 4: Identity Verification
- `POST /api/physicians/onboarding/step5` - Step 5: Compliance
- `POST /api/physicians/onboarding/step6` - Step 6: Final Completion
- `POST /api/physicians/onboarding/skip/:stepNumber` - Skip step
- `POST /api/physicians/onboarding/reset` - Reset onboarding
- `GET /api/physicians/onboarding/data` - Get all onboarding data

#### Projects
- `GET /api/physicians/projects` - View projects
- `GET /api/physicians/projects/:id` - View project details
- `POST /api/physicians/projects/:id/apply` - Apply for project
- `GET /api/physicians/declined-projects` - View declined projects
- `POST /api/physicians/decline-project/:id` - Decline project

#### Cases
- `GET /api/physicians/cases` - View assigned cases
- `GET /api/physicians/cases/:id` - View case details
- `GET /api/physicians/workspace-link/:projectId` - Get workspace link
- `POST /api/physicians/workspace-token/:projectId` - Generate workspace token

#### Case Assignments
- `GET /api/physicians/case-assignments` - View assignments
- `GET /api/physicians/case-assignments/:id` - View assignment details
- `POST /api/physicians/case-assignments/:id/submit` - Submit forms
- `POST /api/physicians/case-assignments/:id/respond-query` - Respond to query

#### Wallet
- `GET /api/physicians/wallet` - View wallet
- `GET /api/physicians/wallet/transactions` - View transactions

#### Sessions
- `GET /api/physicians/sessions` - View sessions
- `DELETE /api/physicians/sessions/:id` - Revoke session
- `DELETE /api/physicians/sessions` - Revoke all sessions

#### Login History
- `GET /api/physicians/login-history` - View login history

### Developer Endpoints
#### Authentication
- `POST /api/developer/auth/login` - Login
- `POST /api/developer/auth/2fa/setup` - Setup 2FA
- `POST /api/developer/auth/2fa/verify` - Verify 2FA
- `POST /api/developer/auth/2fa/confirm` - Confirm 2FA
- `POST /api/developer/auth/2fa/disable` - Disable 2FA

#### Profile
- `GET /api/developer/profile` - View profile
- `PUT /api/developer/profile` - Update profile
- `POST /api/developer/change-password` - Change password

#### Validation Projects
- `GET /api/developer/validation-projects` - View projects
- `GET /api/developer/validation-projects/:id` - View project details
- `POST /api/developer/validation-projects` - Create project
- `PUT /api/developer/validation-projects/:id` - Update project
- `DELETE /api/developer/validation-projects/:id` - Delete project
- `POST /api/developer/validation-projects/:id/step1` - Step 1: Setup
- `POST /api/developer/validation-projects/:id/step2` - Step 2: Workforce
- `POST /api/developer/validation-projects/:id/step3` - Step 3: Tools
- `POST /api/developer/validation-projects/:id/step4` - Step 4: Publish
- `GET /api/developer/validation-projects/:id/summary` - Project summary
- `POST /api/developer/validation-projects/:id/thumbnail` - Upload thumbnail
- `POST /api/developer/validation-projects/:id/rotate-link` - Rotate workspace link

#### Form Builder
- `GET /api/developer/forms` - View form templates
- `GET /api/developer/forms/:id` - View form template
- `POST /api/developer/forms` - Create form template
- `PUT /api/developer/forms/:id` - Update form template
- `DELETE /api/developer/forms/:id` - Delete form template
- `POST /api/developer/forms/:id/archive` - Archive form template
- `POST /api/developer/forms/:id/restore` - Restore form template
- `POST /api/developer/forms/:id/submit` - Submit for approval
- `GET /api/developer/forms/:id/version-history` - View version history
- `POST /api/developer/forms/:id/fields` - Add field
- `PUT /api/developer/forms/:id/fields/:fieldId` - Update field
- `DELETE /api/developer/forms/:id/fields/:fieldId` - Delete field
- `POST /api/developer/forms/:id/fields/:fieldId/options` - Add option
- `PUT /api/developer/forms/:id/fields/:fieldId/options/:optionId` - Update option
- `DELETE /api/developer/forms/:id/fields/:fieldId/options/:optionId` - Delete option
- `POST /api/developer/forms/:id/categories` - Assign categories

#### Project Physicians
- `GET /api/developer/project-physicians` - View applications
- `GET /api/developer/project-physicians/:id` - View application
- `POST /api/developer/project-physicians/:id/approve` - Approve application
- `POST /api/developer/project-physicians/:id/reject` - Reject application

#### Workspace Access Logs
- `GET /api/developer/workspace-logs` - View access logs
- `GET /api/developer/workspace-logs/statistics` - View statistics

#### Kasm
- `POST /api/developer/kasm/test-api` - Test Kasm API
- `POST /api/developer/kasm/test-session` - Test Kasm session

#### Sessions
- `GET /api/developer/sessions` - View sessions
- `DELETE /api/developer/sessions/:id` - Revoke session
- `DELETE /api/developer/sessions` - Revoke all sessions

#### Login History
- `GET /api/developer/login-history` - View login history

### Admin Endpoints
#### Authentication
- `POST /api/admin/auth/login` - Login
- `POST /api/admin/auth/2fa/setup` - Setup 2FA
- `POST /api/admin/auth/2fa/verify` - Verify 2FA
- `POST /api/admin/auth/2fa/confirm` - Confirm 2FA
- `POST /api/admin/auth/2fa/disable` - Disable 2FA

#### Profile
- `GET /api/admin/profile` - View profile
- `PUT /api/admin/profile` - Update profile
- `POST /api/admin/change-password` - Change password

#### Physicians
- `GET /api/admin/physicians` - View physicians
- `GET /api/admin/physicians/:id` - View physician details
- `POST /api/admin/physicians/:id/approve` - Approve physician
- `POST /api/admin/physicians/:id/reject` - Reject physician
- `POST /api/admin/physicians/:id/revoke-access` - Revoke access
- `DELETE /api/admin/physicians/:id` - Delete physician

#### Developers
- `GET /api/admin/developers` - View developers
- `GET /api/admin/developers/:id` - View developer details
- `POST /api/admin/developers/:id/approve` - Approve developer
- `POST /api/admin/developers/:id/reject` - Reject developer
- `DELETE /api/admin/developers/:id` - Delete developer

#### Validation Projects
- `GET /api/admin/validation-projects` - View projects
- `GET /api/admin/validation-projects/:id` - View project details
- `POST /api/admin/validation-projects/:id/approve` - Approve project
- `POST /api/admin/validation-projects/:id/reject` - Reject project
- `POST /api/admin/validation-projects/:id/archive` - Archive project
- `DELETE /api/admin/validation-projects/:id` - Delete project

#### Form Templates
- `GET /api/admin/forms` - View form templates
- `GET /api/admin/forms/:id` - View form template
- `POST /api/admin/forms/:id/approve` - Approve form template
- `POST /api/admin/forms/:id/reject` - Reject form template
- `POST /api/admin/forms/:id/request-correction` - Request corrections
- `POST /api/admin/forms/:id/archive` - Archive form template
- `POST /api/admin/forms/:id/restore` - Restore form template
- `DELETE /api/admin/forms/:id` - Delete form template

#### Project Physicians
- `GET /api/admin/project-physicians` - View applications
- `GET /api/admin/project-physicians/:id` - View application
- `POST /api/admin/project-physicians/:id/approve` - Approve application
- `POST /api/admin/project-physicians/:id/reject` - Reject application
- `POST /api/admin/project-physicians/:id/revoke-access` - Revoke access

#### Case Assignments
- `GET /api/admin/case-assignments` - View case assignments
- `GET /api/admin/case-assignments/:id` - View assignment details
- `POST /api/admin/case-assignments/:id/send-query` - Send query
- `POST /api/admin/case-assignments/:id/review-response` - Review response
- `POST /api/admin/case-assignments/:id/complete` - Complete case

#### Departments
- `GET /api/admin/departments` - View departments
- `POST /api/admin/departments` - Create department
- `PUT /api/admin/departments/:id` - Update department
- `DELETE /api/admin/departments/:id` - Delete department

#### Categories
- `GET /api/admin/categories` - View categories
- `POST /api/admin/categories` - Create category
- `PUT /api/admin/categories/:id` - Update category
- `DELETE /api/admin/categories/:id` - Delete category

#### Practice Settings
- `GET /api/admin/settings` - View practice settings
- `POST /api/admin/settings` - Create practice setting
- `PUT /api/admin/settings/:id` - Update practice setting
- `DELETE /api/admin/settings/:id` - Delete practice setting

#### Imaging Modalities
- `GET /api/admin/modalities` - View imaging modalities
- `POST /api/admin/modalities` - Create imaging modality
- `PUT /api/admin/modalities/:id` - Update imaging modality
- `DELETE /api/admin/modalities/:id` - Delete imaging modality

#### AI Experiences
- `GET /api/admin/ai-experiences` - View AI experiences
- `POST /api/admin/ai-experiences` - Create AI experience
- `PUT /api/admin/ai-experiences/:id` - Update AI experience
- `DELETE /api/admin/ai-experiences/:id` - Delete AI experience

#### Doc Types
- `GET /api/admin/doc-types` - View document types
- `POST /api/admin/doc-types` - Create document type
- `PUT /api/admin/doc-types/:id` - Update document type
- `DELETE /api/admin/doc-types/:id` - Delete document type

#### Kasm Hosts
- `GET /api/admin/kasm-hosts` - View Kasm hosts
- `POST /api/admin/kasm-hosts` - Create Kasm host
- `PUT /api/admin/kasm-hosts/:id` - Update Kasm host
- `DELETE /api/admin/kasm-hosts/:id` - Delete Kasm host

#### Workspace Access Logs
- `GET /api/admin/workspace-logs` - View access logs
- `GET /api/admin/workspace-logs/statistics` - View statistics

#### Roles
- `GET /api/admin/roles` - View roles
- `POST /api/admin/roles` - Create role
- `PUT /api/admin/roles/:id` - Update role
- `DELETE /api/admin/roles/:id` - Delete role
- `POST /api/admin/roles/:id/duplicate` - Duplicate role

#### Modules
- `GET /api/admin/modules` - View modules
- `POST /api/admin/modules` - Create module
- `PUT /api/admin/modules/:id` - Update module
- `DELETE /api/admin/modules/:id` - Delete module

#### Permissions
- `GET /api/admin/permissions` - View permissions
- `POST /api/admin/permissions` - Create permission
- `PUT /api/admin/permissions/:id` - Update permission
- `DELETE /api/admin/permissions/:id` - Delete permission

#### Staff
- `GET /api/admin/staff` - View staff
- `POST /api/admin/staff` - Create staff
- `PUT /api/admin/staff/:id` - Update staff
- `DELETE /api/admin/staff/:id` - Delete staff

#### Profile Approvals
- `GET /api/admin/profile-approvals` - View change requests
- `GET /api/admin/profile-approvals/:id` - View request details
- `POST /api/admin/profile-approvals/:id/approve` - Approve change
- `POST /api/admin/profile-approvals/:id/reject` - Reject change
- `GET /api/admin/profile-approvals/statistics` - View statistics

#### Sessions
- `GET /api/admin/sessions` - View sessions
- `DELETE /api/admin/sessions/:id` - Revoke session
- `DELETE /api/admin/sessions` - Revoke all sessions

#### Login History
- `GET /api/admin/login-history` - View login history
- `GET /api/admin/login-history/statistics` - View statistics

#### Blocking Configuration
- `GET /api/admin/blocking` - View blocking configuration
- `PUT /api/admin/blocking/:level` - Update blocking level

#### Agreement Templates
- `GET /api/admin/agreement-templates` - View agreement templates
- `POST /api/admin/agreement-templates` - Create agreement template
- `PUT /api/admin/agreement-templates/:id` - Update agreement template
- `DELETE /api/admin/agreement-templates/:id` - Delete agreement template

#### Email Templates
- `GET /api/admin/email-templates` - View email templates
- `POST /api/admin/email-templates` - Create email template
- `PUT /api/admin/email-templates/:id` - Update email template
- `DELETE /api/admin/email-templates/:id` - Delete email template

### Webhook Endpoints
- `POST /api/webhooks/stripe` - Stripe payment webhooks

### Health Check
- `GET /health` - Server health status
- `GET /` - API info

---

## Pending Features

### Not Implemented
- Real Payment Integration (Stripe in sandbox mode only - needs production credentials)
- SMS API Integration (SMS service not provided)
- Email verification for physician registration (pending)

---

## Conclusion

This document provides a comprehensive overview of all functionality implemented in the Clinixium API project. The platform is production-ready with advanced security features, role-based access control, and complete workflows for physician validation projects. The microservices architecture ensures scalability and maintainability, while the extensive security measures protect user data and prevent unauthorized access.

For any questions or clarifications about specific features, please refer to the source code or contact the development team.
