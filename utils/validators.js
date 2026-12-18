import Joi from 'joi';

const registerSchema = Joi.object({
  email: Joi.string().email().required().messages({
    'string.email': 'Please provide a valid email',
    'any.required': 'Email is required',
  }),
  password: Joi.string()
    .min(8)
    .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
    .required()
    .messages({
      'string.min': 'Password must be at least 8 characters',
      'string.pattern.base': 'Password must contain uppercase, lowercase, number, and special character',
      'any.required': 'Password is required',
    }),
  first_name: Joi.string().min(2).max(100).required().messages({
    'string.min': 'First name must be at least 2 characters',
    'string.max': 'First name must not exceed 100 characters',
    'any.required': 'First name is required',
  }),
  last_name: Joi.string().min(2).max(100).required().messages({
    'string.min': 'Last name must be at least 2 characters',
    'string.max': 'Last name must not exceed 100 characters',
    'any.required': 'Last name is required',
  }),
});

const loginSchema = Joi.object({
  email: Joi.string().email().required().messages({
    'string.email': 'Please provide a valid email',
    'any.required': 'Email is required',
  }),
  password: Joi.string().required().messages({
    'any.required': 'Password is required',
  }),
});

const staffRegisterSchema = Joi.object({
  email: Joi.string().email().required().messages({
    'string.email': 'Please provide a valid email',
    'any.required': 'Email is required',
  }),
  password: Joi.string()
    .min(8)
    .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
    .required()
    .messages({
      'string.min': 'Password must be at least 8 characters',
      'string.pattern.base': 'Password must contain uppercase, lowercase, number, and special character',
      'any.required': 'Password is required',
    }),
  confirm_password: Joi.string()
    .valid(Joi.ref('password'))
    .required()
    .messages({
      'any.only': 'Passwords do not match',
      'any.required': 'Confirm password is required',
    }),
  user_name: Joi.string().min(2).max(100).required().messages({
    'any.required': 'User name is required',
  }),
  user_mname: Joi.string().max(100).allow('', null),
  user_lname: Joi.string().max(100).allow('', null),
});

const updateProfileSchema = Joi.object({
  first_name: Joi.string().min(2).max(100),
  last_name: Joi.string().min(2).max(100),
  phone_number: Joi.string().allow('', null),
  country_code_id: Joi.number().integer().allow(null),
  timezone_id: Joi.number().integer().allow(null),
  professional_title: Joi.string().valid('MD', 'DO'),
  language: Joi.string(),
  about_me: Joi.string().max(2000),
  career_start_year: Joi.number().integer().min(1900).max(new Date().getFullYear()),
  practice_setting: Joi.string().valid('hospital', 'private_practice', 'academic', 'clinic', 'telemedicine', 'other'),
  practice_setting_other: Joi.string().max(150),
  hospital_affiliation: Joi.string().max(255),
  ai_annotation_experience: Joi.string().valid('none', 'some', 'moderate', 'expert'),
  npi_number: Joi.string().length(10),
  board_certified: Joi.boolean(),
  profile_photo_upload_id: Joi.number().integer().allow(null),
  // Onboarding-related fields (all optional for edit profile)
  primary_department_id: Joi.number().integer().allow(null),
  category_ids: Joi.array().items(Joi.number().integer()).allow(null),
  sub_sub_category_ids: Joi.array().items(Joi.number().integer()).allow(null),
  practice_setting_ids: Joi.array().items(Joi.number().integer()).allow(null),
  imaging_modalities: Joi.array().items(
    Joi.object({
      imaging_modality_id: Joi.number().integer().allow(null),
      other_modality: Joi.string().allow('', null),
    }).or('imaging_modality_id', 'other_modality')
  ).allow(null),
  ai_annotation_experience_id: Joi.number().integer().allow(null),
  medical_licenses: Joi.array().items(
    Joi.object({
      license_number: Joi.string().min(5).max(100),
      state: Joi.string().min(2).max(100),
      expiry_date: Joi.date().iso(),
    })
  ).allow(null),
  medical_license_upload_ids: Joi.array().items(Joi.number().integer()).allow(null),
  board_certification_upload_ids: Joi.array().items(Joi.number().integer()).allow(null),
  identity_document_upload_ids: Joi.array().items(Joi.number().integer()).allow(null),
  selfie_upload_id: Joi.number().integer().allow(null),
});

const staffUpdateProfileSchema = Joi.object({
  user_name: Joi.string().min(2).max(100),
  user_mname: Joi.string().max(100).allow('', null),
  user_lname: Joi.string().max(100).allow('', null),
  thumbnail_upload_id: Joi.number().integer().allow(null),
});

const developerUpdateProfileSchema = Joi.object({
  // Main Account Name (developer_mst table)
  user_name: Joi.string().min(2).max(100).allow('', null),
  user_mname: Joi.string().max(100).allow('', null),
  user_lname: Joi.string().max(100).allow('', null),
  // Step 1: Organization Details
  legal_organization_name: Joi.string().min(2).max(255).allow('', null),
  organization_type: Joi.string().min(2).max(100).allow('', null),
  organization_website: Joi.string().uri().allow('', null),
  business_registration_number: Joi.string().max(100).allow('', null),
  country_id: Joi.number().integer().allow(null),
  street_address: Joi.string().min(5).max(255).allow('', null),
  city: Joi.string().min(2).max(100).allow('', null),
  state: Joi.string().min(2).max(100).allow('', null),
  zip_code: Joi.string().min(3).max(20).allow('', null),
  // Step 2: Representative Details
  first_name: Joi.string().min(2).max(100).allow('', null),
  last_name: Joi.string().min(2).max(100).allow('', null),
  email: Joi.string().email().allow('', null),
  phone_number: Joi.string().max(20).allow('', null),
  country_code_id: Joi.number().integer().allow(null),
  role: Joi.string().min(2).max(100).allow('', null),
  // Step 4: Billing Details
  billing_email: Joi.string().email().allow('', null),
  billing_phone: Joi.string().max(20).allow('', null),
  billing_country_code_id: Joi.number().integer().allow(null),
  billing_address: Joi.string().min(5).max(255).allow('', null),
  billing_city: Joi.string().min(2).max(100).allow('', null),
  billing_state: Joi.string().min(2).max(100).allow('', null),
  billing_zip_code: Joi.string().min(3).max(20).allow('', null),
  billing_country_id: Joi.number().integer().allow(null),
  tax_id: Joi.string().max(100).allow('', null),
  // Thumbnail
  thumbnail_upload_id: Joi.number().integer().allow(null),
});

const changePasswordSchema = Joi.object({
  current_password: Joi.string().required().messages({
    'any.required': 'Current password is required',
  }),
  new_password: Joi.string()
    .min(8)
    .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
    .invalid(Joi.ref('current_password'))
    .required()
    .messages({
      'string.min': 'Password must be at least 8 characters',
      'string.pattern.base': 'Password must contain uppercase, lowercase, number, and special character',
      'any.invalid': 'New password must be different from current password',
      'any.required': 'New password is required',
    }),
});

// Simple change password schema for admin/developer (less strict)
const simpleChangePasswordSchema = Joi.object({
  current_password: Joi.string().required().messages({
    'any.required': 'Current password is required',
  }),
  new_password: Joi.string()
    .min(6)
    .invalid(Joi.ref('current_password'))
    .required()
    .messages({
      'string.min': 'Password must be at least 6 characters',
      'any.invalid': 'New password must be different from current password',
      'any.required': 'New password is required',
    }),
});

const twoFactorSetupSchema = Joi.object({
  secret: Joi.string().required().messages({
    'any.required': 'Secret is required',
  }),
  two_factor_code: Joi.string().length(6).required().messages({
    'string.length': '2FA code must be 6 digits',
    'any.required': '2FA code is required',
  }),
});

const twoFactorVerifySchema = Joi.object({
  two_factor_code: Joi.string().required().messages({
    'any.required': '2FA code is required',
  }),
  use_recovery_code: Joi.boolean().default(false),
});

const resendVerificationEmailSchema = Joi.object({
  email: Joi.string().email().required().messages({
    'string.email': 'Please provide a valid email',
    'any.required': 'Email is required',
  }),
});

// Developer Onboarding Step 1: Organization Details
const developerOnboardingStep1Schema = Joi.object({
  legal_organization_name: Joi.string().min(2).max(255).allow('', null),
  organization_type: Joi.string().min(2).max(100).allow('', null),
  organization_website: Joi.string().uri().allow('', null),
  business_registration_number: Joi.string().max(100).allow('', null),
  country_id: Joi.number().integer().allow(null),
  street_address: Joi.string().min(5).max(255).allow('', null),
  city: Joi.string().min(2).max(100).allow('', null),
  state: Joi.string().min(2).max(100).allow('', null),
  zip_code: Joi.string().min(3).max(20).allow('', null),
});

// Developer Onboarding Step 2: Representative Details
const developerOnboardingStep2Schema = Joi.object({
  first_name: Joi.string().min(2).max(100).allow('', null),
  last_name: Joi.string().min(2).max(100).allow('', null),
  email: Joi.string().email().allow('', null),
  phone_number: Joi.string().max(20).allow('', null),
  country_code_id: Joi.number().integer().allow(null),
  role: Joi.string().min(2).max(100).allow('', null),
});

// Developer Onboarding Step 3: Security (Two-Factor Authentication)
const developerOnboardingStep3Schema = Joi.object({
  // Step 3 is only for Two-Factor Authentication setup
  // No fields needed - just checks if 2FA is enabled
});

// Developer Onboarding Step 4: Billing Details
const developerOnboardingStep4Schema = Joi.object({
  billing_email: Joi.string().email().allow('', null),
  billing_phone: Joi.string().max(20).allow('', null),
  billing_country_code_id: Joi.number().integer().allow(null),
  billing_address: Joi.string().min(5).max(255).allow('', null),
  billing_city: Joi.string().min(2).max(100).allow('', null),
  billing_state: Joi.string().min(2).max(100).allow('', null),
  billing_zip_code: Joi.string().min(3).max(20).allow('', null),
  billing_country_id: Joi.number().integer().allow(null),
  tax_id: Joi.string().max(100).allow('', null),
});

// Developer Onboarding Step 5: Agreements
const developerOnboardingStep5Schema = Joi.object({
  agreed_document_ids: Joi.array().items(Joi.number().integer()).min(1).required().messages({
    'array.min': 'At least one agreement must be accepted',
    'any.required': 'Agreed document IDs are required',
  }),
  signature_upload_id: Joi.number().integer().required().messages({
    'any.required': 'Signature upload is required',
  }),
});

// Developer Onboarding Step 6: Final Completion
const developerOnboardingStep6Schema = Joi.object({
  // Step 6 is only for final submission
  // No fields needed - just confirms and completes onboarding
});

const refreshTokenSchema = Joi.object({
  refreshToken: Joi.string().required().messages({
    'any.required': 'Refresh token is required',
  }),
});

// Onboarding Step 1: Contact Info
const onboardingStep1Schema = Joi.object({
  // Step 1 is only for Two-Factor Authentication setup
  // No phone, timezone, or language fields
});

// Onboarding Step 2: Professional Details
const onboardingStep2Schema = Joi.object({
  first_name: Joi.string().min(2).max(100).required(),
  last_name: Joi.string().min(2).max(100).required(),
  phone_number: Joi.string().allow('', null),
  country_code_id: Joi.number().integer().allow(null),
  timezone_id: Joi.number().integer().allow(null),
  professional_title: Joi.string().valid('MD', 'DO').required(),
  career_start_year: Joi.number().integer().min(1900).max(new Date().getFullYear()).required(),
  primary_department_id: Joi.number().integer().allow(null),
  category_ids: Joi.array().items(Joi.number().integer()).allow(null),
  sub_sub_category_ids: Joi.array().items(Joi.number().integer()).allow(null),
  practice_setting_ids: Joi.array().items(Joi.number().integer()).allow(null),
  imaging_modalities: Joi.array().items(
    Joi.object({
      imaging_modality_id: Joi.number().integer().allow(null),
      other_modality: Joi.string().allow('', null),
    }).or('imaging_modality_id', 'other_modality')
  ).allow(null),
  ai_annotation_experience_id: Joi.number().integer().allow(null),
  profile_photo_upload_id: Joi.number().integer().allow(null),
});

// Onboarding Step 3: Medical Credentials Verification
const onboardingStep3Schema = Joi.object({
  npi_number: Joi.string().length(10).required(),
  medical_licenses: Joi.array().items(
    Joi.object({
      license_number: Joi.string().required().min(5).max(100),
      state: Joi.string().min(2).max(100).allow(null),
      state_id: Joi.number().integer().allow(null),
      expiry_date: Joi.date().iso().required(),
    }).or('state', 'state_id')
  ).min(1).required(),
  medical_license_upload_ids: Joi.array().items(Joi.number().integer()).min(1).required(),
  board_certification_upload_ids: Joi.array().items(Joi.number().integer()).min(1).required(),
});

// Onboarding Step 4: Identity Verification
const onboardingStep4Schema = Joi.object({
  identity_document_upload_ids: Joi.array().items(Joi.number().integer()).min(1).required(),
  selfie_upload_id: Joi.number().integer().required(),
});

// Onboarding Step 5: Compliance
const onboardingStep5Schema = Joi.object({
  agreed_document_ids: Joi.array().items(
    Joi.number().integer().valid(8, 9, 10, 11)
  ).min(4).required().messages({
    'array.min': 'You must agree to all compliance documents',
    'any.only': 'Invalid document type ID'
  }),
  conflict_of_interest: Joi.boolean().required(),
  conflict_of_interest_details: Joi.string().max(500).allow(null, '').when('conflict_of_interest', {
    is: true,
    then: Joi.required(),
    otherwise: Joi.allow(null, '')
  }),
  signature_upload_id: Joi.number().integer().required(),
});

// Onboarding Step 6: Final Completion
const onboardingStep6Schema = Joi.object({});

const validate = (schema) => {
  return (req, res, next) => {
    const { error, value } = schema.validate(req.body, { abortEarly: false });

    if (error) {
      const errors = error.details.map((detail) => ({
        field: detail.path.join('.'),
        message: detail.message,
      }));

      return res.status(400).json({
        success: false,
        message: 'Validation error',
        errors,
      });
    }

    req.body = value;
    next();
  };
};

// Form Template Validators
const formTemplateCreateSchema = Joi.object({
  title: Joi.string().min(3).max(255).required(),
  description: Joi.string().allow('', null),
  version: Joi.string().allow('', null),
  specialty: Joi.string().allow('', null),
  instructions: Joi.string().allow('', null),
  estimated_completion_time: Joi.number().integer().min(1).required().messages({
    'any.required': 'Estimated completion time (minutes) is required',
    'number.min': 'Estimated completion time must be at least 1 minute',
  }),
  department_id: Joi.number().integer().allow(null),
});

const formTemplateUpdateSchema = Joi.object({
  title: Joi.string().min(3).max(255),
  description: Joi.string().allow('', null),
  specialty: Joi.string().allow('', null),
  instructions: Joi.string().allow('', null),
  estimated_completion_time: Joi.number().integer().min(1).messages({
    'number.min': 'Estimated completion time must be at least 1 minute',
  }),
  department_id: Joi.number().integer().allow(null),
  change_summary: Joi.string().allow('', null),
});

const formFieldCreateSchema = Joi.object({
  field_label: Joi.string().min(2).max(255).required(),
  field_name: Joi.string().min(2).max(100).required(),
  field_type: Joi.string().valid('text', 'textarea', 'number', 'email', 'file', 'dropdown', 'radio', 'checkbox', 'date', 'phone').required(),
  placeholder: Joi.string().allow('', null),
  sort_order: Joi.number().integer().min(0),
  is_required: Joi.boolean(),
  width: Joi.number().integer().min(1).max(12).default(12),
  min_length: Joi.number().integer().allow(null),
  max_length: Joi.number().integer().allow(null),
  min_value: Joi.number().allow(null),
  max_value: Joi.number().allow(null),
  pattern: Joi.string().allow('', null),
  validation_message: Joi.string().allow('', null),
  allowed_file_types: Joi.string().allow('', null),
  max_file_size_mb: Joi.number().integer().allow(null),
  default_value: Joi.string().allow('', null),
  options: Joi.array().items(
    Joi.object({
      option_label: Joi.string().required(),
      option_value: Joi.string().required(),
      sort_order: Joi.number().integer().min(0),
      is_default: Joi.boolean(),
    })
  ),
});

const formFieldUpdateSchema = Joi.object({
  field_label: Joi.string().min(2).max(255),
  field_name: Joi.string().min(2).max(100),
  placeholder: Joi.string().allow('', null),
  sort_order: Joi.number().integer().min(0),
  is_required: Joi.boolean(),
  width: Joi.number().integer().min(1).max(12),
  min_length: Joi.number().integer().allow(null),
  max_length: Joi.number().integer().allow(null),
  min_value: Joi.number().allow(null),
  max_value: Joi.number().allow(null),
  pattern: Joi.string().allow('', null),
  validation_message: Joi.string().allow('', null),
  allowed_file_types: Joi.string().allow('', null),
  max_file_size_mb: Joi.number().integer().allow(null),
  default_value: Joi.string().allow('', null),
  field_type: Joi.string().valid('text', 'textarea', 'number', 'email', 'file', 'dropdown', 'radio', 'checkbox', 'date', 'phone'),
  options: Joi.array().items(
    Joi.object({
      option_label: Joi.string().required(),
      option_value: Joi.string().required(),
      sort_order: Joi.number().integer().min(0),
      is_default: Joi.boolean(),
    })
  ),
});

const formFieldReorderSchema = Joi.object({
  field_ids: Joi.array().items(Joi.number().integer()).required(),
});

const formAssignCategoriesSchema = Joi.object({
  category_ids: Joi.array().items(Joi.number().integer()).required(),
});

const formRemoveCategorySchema = Joi.object({
  category_id: Joi.number().integer().required(),
});

const formApprovalSchema = Joi.object({
  rejection_reason: Joi.string().allow('', null),
});

const formRequestCorrectionSchema = Joi.object({
  review_notes: Joi.string().required(),
});

const kasmTestSessionSchema = Joi.object({
  image_id: Joi.string().required(),
  user_id: Joi.string().optional(),
});

// Doc Type validation schemas
const docTypeCreateSchema = Joi.object({
  name: Joi.string().min(2).max(100).required().messages({
    'string.min': 'Name must be at least 2 characters',
    'string.max': 'Name must not exceed 100 characters',
    'any.required': 'Name is required',
  }),
  description: Joi.string().allow('', null),
  category: Joi.string().valid('identity', 'medical', 'profile', 'compliance').required().messages({
    'any.required': 'Category is required',
    'any.only': 'Category must be one of: identity, medical, profile, compliance',
  }),
  who_used: Joi.number().integer().valid(1, 2, 3).default(3).messages({
    'any.only': 'who_used must be 1 (physician), 2 (developer), or 3 (both)',
  }),
  is_active: Joi.boolean().default(true),
});

const docTypeUpdateSchema = Joi.object({
  name: Joi.string().min(2).max(100).messages({
    'string.min': 'Name must be at least 2 characters',
    'string.max': 'Name must not exceed 100 characters',
  }),
  description: Joi.string().allow('', null),
  category: Joi.string().valid('identity', 'medical', 'profile', 'compliance').messages({
    'any.only': 'Category must be one of: identity, medical, profile, compliance',
  }),
  who_used: Joi.number().integer().valid(1, 2, 3).messages({
    'any.only': 'who_used must be 1 (physician), 2 (developer), or 3 (both)',
  }),
  is_active: Joi.boolean(),
});

// Agreement Template validation schemas
const agreementTemplateCreateSchema = Joi.object({
  doc_type_id: Joi.number().integer().required().messages({
    'any.required': 'Document type ID is required',
  }),
  title: Joi.string().min(2).max(255).required().messages({
    'string.min': 'Title must be at least 2 characters',
    'string.max': 'Title must not exceed 255 characters',
    'any.required': 'Title is required',
  }),
  content: Joi.string().required().messages({
    'any.required': 'Content is required',
  }),
  version: Joi.string().max(20).allow(null).messages({
    'string.max': 'Version must not exceed 20 characters',
  }),
  effective_date: Joi.date().iso().required().messages({
    'any.required': 'Effective date is required',
  }),
});

const agreementTemplateUpdateSchema = Joi.object({
  title: Joi.string().min(2).max(255).messages({
    'string.min': 'Title must be at least 2 characters',
    'string.max': 'Title must not exceed 255 characters',
  }),
  content: Joi.string(),
  version: Joi.string().max(20).allow(null),
  effective_date: Joi.date().iso(),
  is_current: Joi.boolean(),
});

export {
  registerSchema,
  loginSchema,
  staffRegisterSchema,
  updateProfileSchema,
  staffUpdateProfileSchema,
  developerUpdateProfileSchema,
  changePasswordSchema,
  simpleChangePasswordSchema,
  twoFactorSetupSchema,
  twoFactorVerifySchema,
  resendVerificationEmailSchema,
  developerOnboardingStep1Schema,
  developerOnboardingStep2Schema,
  developerOnboardingStep3Schema,
  developerOnboardingStep4Schema,
  developerOnboardingStep5Schema,
  developerOnboardingStep6Schema,
  refreshTokenSchema,
  onboardingStep1Schema,
  onboardingStep2Schema,
  onboardingStep3Schema,
  onboardingStep4Schema,
  onboardingStep5Schema,
  onboardingStep6Schema,
  formTemplateCreateSchema,
  formTemplateUpdateSchema,
  formFieldCreateSchema,
  formFieldUpdateSchema,
  formFieldReorderSchema,
  formAssignCategoriesSchema,
  formRemoveCategorySchema,
  formApprovalSchema,
  formRequestCorrectionSchema,
  kasmTestSessionSchema,
  docTypeCreateSchema,
  docTypeUpdateSchema,
  agreementTemplateCreateSchema,
  agreementTemplateUpdateSchema,
  validate,
};
