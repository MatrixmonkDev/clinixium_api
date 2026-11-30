import Physician from '../models/Physician.js';
import AuthService from '../../../services/authService.js';
import LoginActivityService from '../../../services/loginActivityService.js';
import pool from '../../../config/database.js';

class PhysicianController {
  static async getProfile(req, res, next) {
    try {
      const physicianId = req.user.id;
      const connection = await pool.getConnection();

      try {
        // Get basic physician profile
        const physician = await Physician.getPublicProfile(physicianId);

        if (!physician) {
          return res.status(404).json({
            success: false,
            message: 'Physician not found',
          });
        }

        // Get onboarding data (all 6 steps)
        // Step 1: Two-Factor Authentication
        const [step1Data] = await connection.execute(
          'SELECT two_factor_enabled, two_factor_method, two_factor_confirmed_at FROM physicians WHERE id = ?',
          [physicianId]
        );

        // Step 2: Clinical Profile
        const [step2Physician] = await connection.execute(
          `SELECT
            p.first_name, p.last_name, p.phone_number, p.country_code_id, p.timezone_id,
            p.professional_title, p.career_start_year, p.profile_photo_path,
            cc.code as country_code, cc.name as country_name,
            tz.name as timezone_name, tz.utc_offset as timezone_offset
          FROM physicians p
          LEFT JOIN country_codes cc ON p.country_code_id = cc.id
          LEFT JOIN timezones tz ON p.timezone_id = tz.id
          WHERE p.id = ?`,
          [physicianId]
        );

        const [step2Departments] = await connection.execute(
          `SELECT pd.id, pd.is_primary, md.id as department_id, md.name as department_name
          FROM physician_departments pd
          JOIN medical_departments md ON pd.medical_department_id = md.id
          WHERE pd.physician_id = ? AND pd.status = 1`,
          [physicianId]
        );

        const [step2Categories] = await connection.execute(
          `SELECT pc.id, mc.id as category_id, mc.name as category_name, mc.parent_id
          FROM physician_categories pc
          JOIN medical_categories mc ON pc.medical_category_id = mc.id
          WHERE pc.physician_id = ? AND pc.status = 1`,
          [physicianId]
        );

        const [step2PracticeSettings] = await connection.execute(
          `SELECT pps.id, ps.id as practice_setting_id, ps.name as practice_setting_name, pps.other_value
          FROM physician_practice_settings pps
          JOIN practice_settings ps ON pps.practice_setting_id = ps.id
          WHERE pps.physician_id = ? AND pps.status = 1`,
          [physicianId]
        );

        const [step2ImagingModalities] = await connection.execute(
          `SELECT pim.id, pim.imaging_modality_id, pim.other_modality, im.name as modality_name
          FROM physician_imaging_modalities pim
          LEFT JOIN imaging_modalities im ON pim.imaging_modality_id = im.id
          WHERE pim.physician_id = ? AND pim.status = 1`,
          [physicianId]
        );

        const [step2AIExperience] = await connection.execute(
          `SELECT paie.id, aie.id as ai_experience_id, aie.name as ai_experience_name
          FROM physician_ai_experiences paie
          JOIN ai_annotation_experiences aie ON paie.ai_annotation_experience_id = aie.id
          WHERE paie.physician_id = ? AND paie.status = 1`,
          [physicianId]
        );

        // Step 3: Medical Credentials
        const [step3Physician] = await connection.execute(
          'SELECT npi_number FROM physicians WHERE id = ?',
          [physicianId]
        );

        const [step3Licenses] = await connection.execute(
          'SELECT * FROM physician_medical_licenses WHERE physician_id = ? AND status = 1',
          [physicianId]
        );

        const [step3LicenseDocs] = await connection.execute(
          `SELECT id, url, file_name, file_size, mime_type, created_at
          FROM user_uploads
          WHERE user_id = ? AND user_type = 'P' AND doc_type_id = 3 AND status = 1 AND is_verified = 1`,
          [physicianId]
        );

        const [step3BoardDocs] = await connection.execute(
          `SELECT id, url, file_name, file_size, mime_type, created_at
          FROM user_uploads
          WHERE user_id = ? AND user_type = 'P' AND doc_type_id = 5 AND status = 1 AND is_verified = 1`,
          [physicianId]
        );

        // Step 4: Identity Verification
        const [step4Physician] = await connection.execute(
          'SELECT identity_status, identity_provider, identity_session_id, identity_verified_at FROM physicians WHERE id = ?',
          [physicianId]
        );

        const [step4IdentityDocs] = await connection.execute(
          `SELECT id, url, file_name, file_size, mime_type, created_at
          FROM user_uploads
          WHERE user_id = ? AND user_type = 'P' AND doc_type_id = 1 AND status = 1 AND is_verified = 1`,
          [physicianId]
        );

        const [step4Selfie] = await connection.execute(
          `SELECT id, url, file_name, file_size, mime_type, created_at
          FROM user_uploads
          WHERE user_id = ? AND user_type = 'P' AND doc_type_id = 2 AND status = 1 AND is_verified = 1`,
          [physicianId]
        );

        // Step 5: Compliance
        const [step5Physician] = await connection.execute(
          'SELECT compliance_completed_at, conflict_of_interest, conflict_of_interest_details FROM physicians WHERE id = ?',
          [physicianId]
        );

        const [step5ComplianceDocs] = await connection.execute(
          `SELECT pcd.*, dt.name as document_name, dt.description as document_description, u.url as signature_url
          FROM physician_compliance_documents pcd
          LEFT JOIN doc_types dt ON pcd.doc_type_id = dt.id
          LEFT JOIN user_uploads u ON pcd.signature_upload_id = u.id AND u.status = 1 AND u.is_verified = 1
          WHERE pcd.physician_id = ? AND pcd.status = 1`,
          [physicianId]
        );

        // Step 6: Final Completion
        const [step6Physician] = await connection.execute(
          'SELECT onboarding_completed_at, is_onboard_complete, is_approved FROM physicians WHERE id = ?',
          [physicianId]
        );

        // Build response with full URLs
        const baseUrl = process.env.BASE_URL || 'http://localhost:3000';

        const step2Data = step2Physician[0] || {};
        if (step2Data.profile_photo_path) {
          step2Data.profile_photo = `${baseUrl}${step2Data.profile_photo_path}`;
        }

        const step3LicenseDocsWithUrl = step3LicenseDocs.map(doc => ({
          ...doc,
          url: `${baseUrl}${doc.url}`
        }));

        const step3BoardDocsWithUrl = step3BoardDocs.map(doc => ({
          ...doc,
          url: `${baseUrl}${doc.url}`
        }));

        const step4IdentityDocsWithUrl = step4IdentityDocs.map(doc => ({
          ...doc,
          url: `${baseUrl}${doc.url}`
        }));

        const step4SelfieWithUrl = step4Selfie.length > 0 ? {
          ...step4Selfie[0],
          url: `${baseUrl}${step4Selfie[0].url}`
        } : null;

        const step5ComplianceDocsWithUrl = step5ComplianceDocs.map(doc => ({
          ...doc,
          signature_url: doc.signature_url ? `${baseUrl}${doc.signature_url}` : null
        }));

        res.status(200).json({
          success: true,
          data: {
            ...physician,
            onboarding: {
              step1: step1Data[0] || {},
              step2: {
                ...step2Data,
                departments: step2Departments,
                categories: step2Categories,
                practice_settings: step2PracticeSettings,
                imaging_modalities: step2ImagingModalities,
                ai_experience: step2AIExperience[0] || null
              },
              step3: {
                npi_number: step3Physician[0]?.npi_number,
                medical_licenses: step3Licenses,
                medical_license_documents: step3LicenseDocsWithUrl,
                board_certification_documents: step3BoardDocsWithUrl
              },
              step4: {
                ...step4Physician[0] || {},
                identity_documents: step4IdentityDocsWithUrl,
                selfie_document: step4SelfieWithUrl
              },
              step5: {
                ...step5Physician[0] || {},
                compliance_documents: step5ComplianceDocsWithUrl
              },
              step6: step6Physician[0] || {}
            }
          }
        });
      } finally {
        connection.release();
      }
    } catch (error) {
      next(error);
    }
  }

  static async updateProfile(req, res, next) {
    try {
      const physicianId = req.user.id;
      const body = req.body;
      
      const {
        // Step 2: Main profile fields
        first_name,
        last_name,
        phone_number,
        country_code_id,
        timezone_id,
        professional_title,
        career_start_year,
        about_me,
        // Step 2: Departments, Categories, Practice Settings, Imaging Modalities, AI Experience
        primary_department_id,
        category_ids,
        sub_sub_category_ids,
        practice_setting_ids,
        imaging_modalities,
        ai_annotation_experience_id,
        // Step 2: Profile photo
        profile_photo_upload_id,
        // Step 3: NPI, Medical Licenses, Upload IDs
        npi_number,
        medical_licenses,
        medical_license_upload_ids,
        board_certification_upload_ids,
        // Step 4: Identity documents
        identity_document_upload_ids,
        selfie_upload_id,
      } = body;

      // Import ProfileChangeAuditLog
      const ProfileChangeAuditLog = (await import('../../shared/models/ProfileChangeAuditLog.js')).default;

      // Check if user already has pending updates
      const pendingRequests = await ProfileChangeAuditLog.getUserPendingRequests('P', physicianId);
      if (pendingRequests.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'You already have a pending profile update request. Please wait for admin approval.',
        });
      }

      const submittedRequests = [];
      let hasChanges = false;

      // 1. Handle profile photo (instant update, no approval)
      if (profile_photo_upload_id) {
        const updatePhotoQuery = `
          UPDATE physicians
          SET profile_photo_path = (SELECT url FROM user_uploads WHERE id = ? AND user_id = ? AND user_type = 'P')
          WHERE id = ?
        `;
        await pool.execute(updatePhotoQuery, [profile_photo_upload_id, physicianId, physicianId]);
      }

      // 2. Main profile fields (physicians table)
      const mainProfileFields = {};
      if (first_name !== undefined) mainProfileFields.first_name = first_name;
      if (last_name !== undefined) mainProfileFields.last_name = last_name;
      if (phone_number !== undefined) mainProfileFields.phone_number = phone_number;
      if (country_code_id !== undefined) mainProfileFields.country_code_id = country_code_id;
      if (timezone_id !== undefined) mainProfileFields.timezone_id = timezone_id;
      if (professional_title !== undefined) mainProfileFields.professional_title = professional_title;
      if (career_start_year !== undefined) mainProfileFields.career_start_year = career_start_year;
      if (about_me !== undefined) mainProfileFields.about_me = about_me;
      if (npi_number !== undefined) mainProfileFields.npi_number = npi_number;

      if (Object.keys(mainProfileFields).length > 0) {
        hasChanges = true;
        const [currentPhysician] = await pool.execute('SELECT * FROM physicians WHERE id = ?', [physicianId]);
        const oldData = currentPhysician[0] || {};

        // Filter old_data to only include fields being changed
        const filteredOldData = {};
        for (const key of Object.keys(mainProfileFields)) {
          filteredOldData[key] = oldData[key];
        }

        const logEntry = await ProfileChangeAuditLog.create({
          user_type: 'P',
          user_id: physicianId,
          table_name: 'physicians',
          old_data: filteredOldData,
          new_data: mainProfileFields,
          changed_fields: PhysicianController._getChangedFieldsForUpdate(oldData, mainProfileFields),
          changed_by_user_type: 'P',
          changed_by_user_id: physicianId,
          ip_address: req.ip || req.connection.remoteAddress,
          user_agent: req.get('user-agent'),
        });

        submittedRequests.push({
          table_name: 'physicians',
          request_id: logEntry.id,
          log_uuid: logEntry.log_uuid,
        });

        await ProfileChangeAuditLog.updateHasPendingFlag('P', physicianId, true);
      }

      // 3. Departments (only primary_department_id)
      if (primary_department_id !== undefined) {
        hasChanges = true;
        const departments = [{
          medical_department_id: primary_department_id,
          is_primary: 1
        }];

        const [currentDepartments] = await pool.execute(
          'SELECT * FROM physician_departments WHERE physician_id = ? AND status = 1',
          [physicianId]
        );
        const oldData = currentDepartments || [];

        const logEntry = await ProfileChangeAuditLog.create({
          user_type: 'P',
          user_id: physicianId,
          table_name: 'physician_departments',
          old_data: oldData,
          new_data: departments,
          changed_fields: { array_data: { old: oldData, new: departments } },
          changed_by_user_type: 'P',
          changed_by_user_id: physicianId,
          ip_address: req.ip || req.connection.remoteAddress,
          user_agent: req.get('user-agent'),
        });

        submittedRequests.push({
          table_name: 'physician_departments',
          request_id: logEntry.id,
          log_uuid: logEntry.log_uuid,
        });

        await ProfileChangeAuditLog.updateHasPendingFlag('P', physicianId, true);
      }

      // 4. Categories (category_ids and sub_sub_category_ids)
      if ((category_ids && category_ids.length > 0) || (sub_sub_category_ids && sub_sub_category_ids.length > 0)) {
        hasChanges = true;
        const categories = [];
        
        if (category_ids && category_ids.length > 0) {
          category_ids.forEach(id => {
            categories.push({ medical_category_id: id });
          });
        }
        
        if (sub_sub_category_ids && sub_sub_category_ids.length > 0) {
          sub_sub_category_ids.forEach(id => {
            categories.push({ medical_category_id: id });
          });
        }

        const [currentCategories] = await pool.execute(
          'SELECT * FROM physician_categories WHERE physician_id = ? AND status = 1',
          [physicianId]
        );
        const oldData = currentCategories || [];

        const logEntry = await ProfileChangeAuditLog.create({
          user_type: 'P',
          user_id: physicianId,
          table_name: 'physician_categories',
          old_data: oldData,
          new_data: categories,
          changed_fields: { array_data: { old: oldData, new: categories } },
          changed_by_user_type: 'P',
          changed_by_user_id: physicianId,
          ip_address: req.ip || req.connection.remoteAddress,
          user_agent: req.get('user-agent'),
        });

        submittedRequests.push({
          table_name: 'physician_categories',
          request_id: logEntry.id,
          log_uuid: logEntry.log_uuid,
        });

        await ProfileChangeAuditLog.updateHasPendingFlag('P', physicianId, true);
      }

      // 5. Practice Settings
      if (practice_setting_ids && practice_setting_ids.length > 0) {
        hasChanges = true;
        const practiceSettings = practice_setting_ids.map(id => ({
          practice_setting_id: id
        }));

        const [currentPracticeSettings] = await pool.execute(
          'SELECT * FROM physician_practice_settings WHERE physician_id = ? AND status = 1',
          [physicianId]
        );
        const oldData = currentPracticeSettings || [];

        const logEntry = await ProfileChangeAuditLog.create({
          user_type: 'P',
          user_id: physicianId,
          table_name: 'physician_practice_settings',
          old_data: oldData,
          new_data: practiceSettings,
          changed_fields: { array_data: { old: oldData, new: practiceSettings } },
          changed_by_user_type: 'P',
          changed_by_user_id: physicianId,
          ip_address: req.ip || req.connection.remoteAddress,
          user_agent: req.get('user-agent'),
        });

        submittedRequests.push({
          table_name: 'physician_practice_settings',
          request_id: logEntry.id,
          log_uuid: logEntry.log_uuid,
        });

        await ProfileChangeAuditLog.updateHasPendingFlag('P', physicianId, true);
      }

      // 6. Imaging Modalities
      if (imaging_modalities && imaging_modalities.length > 0) {
        hasChanges = true;
        const imagingModalitiesData = imaging_modalities.map(mod => ({
          imaging_modality_id: mod.imaging_modality_id || null,
          other_modality: mod.other_modality || null
        }));

        const [currentImagingModalities] = await pool.execute(
          'SELECT * FROM physician_imaging_modalities WHERE physician_id = ? AND status = 1',
          [physicianId]
        );
        const oldData = currentImagingModalities || [];

        const logEntry = await ProfileChangeAuditLog.create({
          user_type: 'P',
          user_id: physicianId,
          table_name: 'physician_imaging_modalities',
          old_data: oldData,
          new_data: imagingModalitiesData,
          changed_fields: { array_data: { old: oldData, new: imagingModalitiesData } },
          changed_by_user_type: 'P',
          changed_by_user_id: physicianId,
          ip_address: req.ip || req.connection.remoteAddress,
          user_agent: req.get('user-agent'),
        });

        submittedRequests.push({
          table_name: 'physician_imaging_modalities',
          request_id: logEntry.id,
          log_uuid: logEntry.log_uuid,
        });

        await ProfileChangeAuditLog.updateHasPendingFlag('P', physicianId, true);
      }

      // 7. AI Experience
      if (ai_annotation_experience_id !== undefined) {
        hasChanges = true;
        const aiExperience = { ai_annotation_experience_id: ai_annotation_experience_id };

        const [currentAIExperience] = await pool.execute(
          'SELECT * FROM physician_ai_experiences WHERE physician_id = ?',
          [physicianId]
        );
        const oldData = currentAIExperience[0] || {};

        // Filter old_data to only include fields being changed
        const filteredOldData = {};
        for (const key of Object.keys(aiExperience)) {
          filteredOldData[key] = oldData[key];
        }

        const logEntry = await ProfileChangeAuditLog.create({
          user_type: 'P',
          user_id: physicianId,
          table_name: 'physician_ai_experiences',
          old_data: filteredOldData,
          new_data: aiExperience,
          changed_fields: PhysicianController._getChangedFieldsForUpdate(oldData, aiExperience),
          changed_by_user_type: 'P',
          changed_by_user_id: physicianId,
          ip_address: req.ip || req.connection.remoteAddress,
          user_agent: req.get('user-agent'),
        });

        submittedRequests.push({
          table_name: 'physician_ai_experiences',
          request_id: logEntry.id,
          log_uuid: logEntry.log_uuid,
        });

        await ProfileChangeAuditLog.updateHasPendingFlag('P', physicianId, true);
      }

      // 8. Medical Licenses
      if (medical_licenses && medical_licenses.length > 0) {
        hasChanges = true;
        const [currentLicenses] = await pool.execute(
          'SELECT * FROM physician_medical_licenses WHERE physician_id = ? AND status = 1',
          [physicianId]
        );
        const oldData = currentLicenses || [];

        const logEntry = await ProfileChangeAuditLog.create({
          user_type: 'P',
          user_id: physicianId,
          table_name: 'physician_medical_licenses',
          old_data: oldData,
          new_data: medical_licenses,
          changed_fields: { array_data: { old: oldData, new: medical_licenses } },
          changed_by_user_type: 'P',
          changed_by_user_id: physicianId,
          ip_address: req.ip || req.connection.remoteAddress,
          user_agent: req.get('user-agent'),
        });

        submittedRequests.push({
          table_name: 'physician_medical_licenses',
          request_id: logEntry.id,
          log_uuid: logEntry.log_uuid,
        });

        await ProfileChangeAuditLog.updateHasPendingFlag('P', physicianId, true);
      }

      // 9. Medical License Upload IDs (for tracking document updates)
      if (medical_license_upload_ids && medical_license_upload_ids.length > 0) {
        hasChanges = true;
        const licenseUploads = medical_license_upload_ids.map(id => ({ upload_id: id, doc_type: 'medical_license' }));

        // Get current medical license uploads for this physician
        const [currentLicenseUploads] = await pool.execute(
          `SELECT * FROM user_uploads WHERE user_id = ? AND user_type = 'P' AND doc_type_id = (SELECT id FROM doc_types WHERE name = 'Medical License') AND status = 1`,
          [physicianId]
        );
        const oldData = currentLicenseUploads || [];

        const logEntry = await ProfileChangeAuditLog.create({
          user_type: 'P',
          user_id: physicianId,
          table_name: 'user_uploads_medical_license',
          old_data: oldData,
          new_data: licenseUploads,
          changed_fields: { array_data: { old: oldData, new: licenseUploads } },
          changed_by_user_type: 'P',
          changed_by_user_id: physicianId,
          ip_address: req.ip || req.connection.remoteAddress,
          user_agent: req.get('user-agent'),
        });

        submittedRequests.push({
          table_name: 'user_uploads_medical_license',
          request_id: logEntry.id,
          log_uuid: logEntry.log_uuid,
        });

        await ProfileChangeAuditLog.updateHasPendingFlag('P', physicianId, true);
      }

      // 10. Board Certification Upload IDs
      if (board_certification_upload_ids && board_certification_upload_ids.length > 0) {
        hasChanges = true;
        const boardUploads = board_certification_upload_ids.map(id => ({ upload_id: id, doc_type: 'board_certification' }));

        // Get current board certification uploads for this physician
        const [currentBoardUploads] = await pool.execute(
          `SELECT * FROM user_uploads WHERE user_id = ? AND user_type = 'P' AND doc_type_id = (SELECT id FROM doc_types WHERE name = 'Board Certification') AND status = 1`,
          [physicianId]
        );
        const oldData = currentBoardUploads || [];

        const logEntry = await ProfileChangeAuditLog.create({
          user_type: 'P',
          user_id: physicianId,
          table_name: 'user_uploads_board_certification',
          old_data: oldData,
          new_data: boardUploads,
          changed_fields: { array_data: { old: oldData, new: boardUploads } },
          changed_by_user_type: 'P',
          changed_by_user_id: physicianId,
          ip_address: req.ip || req.connection.remoteAddress,
          user_agent: req.get('user-agent'),
        });

        submittedRequests.push({
          table_name: 'user_uploads_board_certification',
          request_id: logEntry.id,
          log_uuid: logEntry.log_uuid,
        });

        await ProfileChangeAuditLog.updateHasPendingFlag('P', physicianId, true);
      }

      // 11. Identity Document Upload IDs
      if (identity_document_upload_ids && identity_document_upload_ids.length > 0) {
        hasChanges = true;
        const identityUploads = identity_document_upload_ids.map(id => ({ upload_id: id, doc_type: 'identity_document' }));

        // Get current identity document uploads for this physician
        const [currentIdentityUploads] = await pool.execute(
          `SELECT * FROM user_uploads WHERE user_id = ? AND user_type = 'P' AND doc_type_id = (SELECT id FROM doc_types WHERE name = 'Identity Document') AND status = 1`,
          [physicianId]
        );
        const oldData = currentIdentityUploads || [];

        const logEntry = await ProfileChangeAuditLog.create({
          user_type: 'P',
          user_id: physicianId,
          table_name: 'user_uploads_identity_document',
          old_data: oldData,
          new_data: identityUploads,
          changed_fields: { array_data: { old: oldData, new: identityUploads } },
          changed_by_user_type: 'P',
          changed_by_user_id: physicianId,
          ip_address: req.ip || req.connection.remoteAddress,
          user_agent: req.get('user-agent'),
        });

        submittedRequests.push({
          table_name: 'user_uploads_identity_document',
          request_id: logEntry.id,
          log_uuid: logEntry.log_uuid,
        });

        await ProfileChangeAuditLog.updateHasPendingFlag('P', physicianId, true);
      }

      // 12. Selfie Upload ID
      if (selfie_upload_id !== undefined) {
        hasChanges = true;
        const selfieUpload = { upload_id: selfie_upload_id, doc_type: 'selfie' };

        // Get current selfie upload for this physician
        const [currentSelfieUpload] = await pool.execute(
          `SELECT * FROM user_uploads WHERE user_id = ? AND user_type = 'P' AND doc_type_id = (SELECT id FROM doc_types WHERE name = 'Selfie') AND status = 1`,
          [physicianId]
        );
        const oldData = currentSelfieUpload[0] || {};

        const logEntry = await ProfileChangeAuditLog.create({
          user_type: 'P',
          user_id: physicianId,
          table_name: 'user_uploads_selfie',
          old_data: oldData,
          new_data: selfieUpload,
          changed_fields: selfieUpload,
          changed_by_user_type: 'P',
          changed_by_user_id: physicianId,
          ip_address: req.ip || req.connection.remoteAddress,
          user_agent: req.get('user-agent'),
        });

        submittedRequests.push({
          table_name: 'user_uploads_selfie',
          request_id: logEntry.id,
          log_uuid: logEntry.log_uuid,
        });

        await ProfileChangeAuditLog.updateHasPendingFlag('P', physicianId, true);
      }

      // If no changes (only photo was updated), return full profile
      if (!hasChanges) {
        return PhysicianController._returnFullProfile(req, res, next, physicianId);
      }

      return res.status(201).json({
        success: true,
        message: 'Profile update request(s) submitted for approval',
        data: {
          submitted_requests: submittedRequests,
          total_requests: submittedRequests.length,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  // Helper method to get changed fields for update
  static _getChangedFieldsForUpdate(oldData, newData) {
    const changedFields = {};
    for (const key in newData) {
      changedFields[key] = {
        old: oldData[key] || null,
        new: newData[key]
      };
    }
    return changedFields;
  }

  // Helper method to return full profile
  static async _returnFullProfile(req, res, next, physicianId) {
    const connection = await pool.getConnection();

    try {
      const physician = await Physician.getPublicProfile(physicianId);

      if (!physician) {
        return res.status(404).json({
          success: false,
          message: 'Physician not found',
        });
      }

      // Get onboarding data (all 6 steps)
      const [step1Data] = await connection.execute(
        'SELECT two_factor_enabled, two_factor_method, two_factor_confirmed_at FROM physicians WHERE id = ?',
        [physicianId]
      );

      const [step2Physician] = await connection.execute(
        `SELECT
          p.first_name, p.last_name, p.phone_number, p.country_code_id, p.timezone_id,
          p.professional_title, p.career_start_year, p.profile_photo_path,
          cc.code as country_code, cc.name as country_name,
          tz.name as timezone_name, tz.utc_offset as timezone_offset
        FROM physicians p
        LEFT JOIN country_codes cc ON p.country_code_id = cc.id
        LEFT JOIN timezones tz ON p.timezone_id = tz.id
        WHERE p.id = ?`,
        [physicianId]
      );

      const [step2Departments] = await connection.execute(
        `SELECT pd.id, pd.is_primary, md.id as department_id, md.name as department_name
        FROM physician_departments pd
        JOIN medical_departments md ON pd.medical_department_id = md.id
        WHERE pd.physician_id = ? AND pd.status = 1`,
        [physicianId]
      );

      const [step2Categories] = await connection.execute(
        `SELECT pc.id, mc.id as category_id, mc.name as category_name, mc.parent_id
        FROM physician_categories pc
        JOIN medical_categories mc ON pc.medical_category_id = mc.id
        WHERE pc.physician_id = ? AND pc.status = 1`,
        [physicianId]
      );

      const [step2PracticeSettings] = await connection.execute(
        `SELECT pps.id, ps.id as practice_setting_id, ps.name as practice_setting_name, pps.other_value
        FROM physician_practice_settings pps
        JOIN practice_settings ps ON pps.practice_setting_id = ps.id
        WHERE pps.physician_id = ? AND pps.status = 1`,
        [physicianId]
      );

      const [step2ImagingModalities] = await connection.execute(
        `SELECT pim.id, pim.imaging_modality_id, pim.other_modality, im.name as modality_name
        FROM physician_imaging_modalities pim
        LEFT JOIN imaging_modalities im ON pim.imaging_modality_id = im.id
        WHERE pim.physician_id = ? AND pim.status = 1`,
        [physicianId]
      );

      const [step2AIExperience] = await connection.execute(
        `SELECT paie.id, aie.id as ai_experience_id, aie.name as ai_experience_name
        FROM physician_ai_experiences paie
        JOIN ai_annotation_experiences aie ON paie.ai_annotation_experience_id = aie.id
        WHERE paie.physician_id = ? AND paie.status = 1`,
        [physicianId]
      );

      const [step3Physician] = await connection.execute(
        'SELECT npi_number FROM physicians WHERE id = ?',
        [physicianId]
      );

      const [step3Licenses] = await connection.execute(
        'SELECT * FROM physician_medical_licenses WHERE physician_id = ? AND status = 1',
        [physicianId]
      );

      const [step3LicenseDocs] = await connection.execute(
        `SELECT id, url, file_name, file_size, mime_type, created_at
        FROM user_uploads
        WHERE user_id = ? AND user_type = 'P' AND doc_type_id = 3 AND status = 1 AND is_verified = 1`,
        [physicianId]
      );

      const [step3BoardDocs] = await connection.execute(
        `SELECT id, url, file_name, file_size, mime_type, created_at
        FROM user_uploads
        WHERE user_id = ? AND user_type = 'P' AND doc_type_id = 5 AND status = 1 AND is_verified = 1`,
        [physicianId]
      );

      const [step4Physician] = await connection.execute(
        'SELECT identity_status, identity_provider, identity_session_id, identity_verified_at FROM physicians WHERE id = ?',
        [physicianId]
      );

      const [step4IdentityDocs] = await connection.execute(
        `SELECT id, url, file_name, file_size, mime_type, created_at
        FROM user_uploads
        WHERE user_id = ? AND user_type = 'P' AND doc_type_id = 1 AND status = 1 AND is_verified = 1`,
        [physicianId]
      );

      const [step4Selfie] = await connection.execute(
        `SELECT id, url, file_name, file_size, mime_type, created_at
        FROM user_uploads
        WHERE user_id = ? AND user_type = 'P' AND doc_type_id = 2 AND status = 1 AND is_verified = 1`,
        [physicianId]
      );

      const [step5Physician] = await connection.execute(
        'SELECT compliance_completed_at, conflict_of_interest, conflict_of_interest_details FROM physicians WHERE id = ?',
        [physicianId]
      );

      const [step5ComplianceDocs] = await connection.execute(
        `SELECT pcd.*, dt.name as document_name, dt.description as document_description, u.url as signature_url
        FROM physician_compliance_documents pcd
        LEFT JOIN doc_types dt ON pcd.doc_type_id = dt.id
        LEFT JOIN user_uploads u ON pcd.signature_upload_id = u.id AND u.status = 1 AND u.is_verified = 1
        WHERE pcd.physician_id = ? AND pcd.status = 1`,
        [physicianId]
      );

      const [step6Physician] = await connection.execute(
        'SELECT onboarding_completed_at, is_onboard_complete, is_approved FROM physicians WHERE id = ?',
        [physicianId]
      );

      const baseUrl = process.env.BASE_URL || 'http://localhost:3000';

      const step2Data = step2Physician[0] || {};
      if (step2Data.profile_photo_path) {
        step2Data.profile_photo = `${baseUrl}${step2Data.profile_photo_path}`;
      }

      const step3LicenseDocsWithUrl = step3LicenseDocs.map(doc => ({
        ...doc,
        url: `${baseUrl}${doc.url}` 
      }));

      const step3BoardDocsWithUrl = step3BoardDocs.map(doc => ({
        ...doc,
        url: `${baseUrl}${doc.url}` 
      }));

      const step4IdentityDocsWithUrl = step4IdentityDocs.map(doc => ({
        ...doc,
        url: `${baseUrl}${doc.url}` 
      }));

      const step4SelfieWithUrl = step4Selfie.length > 0 ? {
        ...step4Selfie[0],
        url: `${baseUrl}${step4Selfie[0].url}` 
      } : null;

      const step5ComplianceDocsWithUrl = step5ComplianceDocs.map(doc => ({
        ...doc,
        signature_url: doc.signature_url ? `${baseUrl}${doc.signature_url}` : null
      }));

      res.status(200).json({
        success: true,
        message: 'Profile photo updated successfully',
        data: {
          ...physician,
          onboarding: {
            step1: step1Data[0] || {},
            step2: {
              ...step2Data,
              departments: step2Departments,
              categories: step2Categories,
              practice_settings: step2PracticeSettings,
              imaging_modalities: step2ImagingModalities,
              ai_experience: step2AIExperience[0] || null
            },
            step3: {
              npi_number: step3Physician[0]?.npi_number,
              medical_licenses: step3Licenses,
              medical_license_documents: step3LicenseDocsWithUrl,
              board_certification_documents: step3BoardDocsWithUrl
            },
            step4: {
              ...step4Physician[0] || {},
              identity_documents: step4IdentityDocsWithUrl,
              selfie_document: step4SelfieWithUrl
            },
            step5: {
              ...step5Physician[0] || {},
              compliance_documents: step5ComplianceDocsWithUrl
            },
            step6: step6Physician[0] || {}
          }
        }
      });
    } finally {
      connection.release();
    }
  }

  static async changePassword(req, res, next) {
    try {
      const physicianId = req.user.id;
      const { current_password, new_password } = req.body;

      const physician = await Physician.findById(physicianId);
      if (!physician) {
        return res.status(404).json({
          success: false,
          message: 'Physician not found',
        });
      }

      const isValid = await AuthService.comparePassword(current_password, physician.password_hash);
      if (!isValid) {
        return res.status(401).json({
          success: false,
          message: 'Current password is incorrect',
        });
      }

      const password_hash = await AuthService.hashPassword(new_password);
      await Physician.update(physicianId, { password_hash });

      res.status(200).json({
        success: true,
        message: 'Password changed successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  static async getLoginHistory(req, res, next) {
    try {
      const physicianId = req.user.id;
      const limit = parseInt(req.query.limit) || 20;

      const history = await LoginActivityService.getUserLoginHistory('P', physicianId, limit);

      res.status(200).json({
        success: true,
        data: history,
      });
    } catch (error) {
      next(error);
    }
  }
}

export default PhysicianController;
