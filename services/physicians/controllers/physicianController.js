import Physician from '../models/Physician.js';
import AuthService from '../../../services/authService.js';
import LoginActivityService from '../../../services/loginActivityService.js';
import pool from '../../../config/database.js';
import ProjectPhysician from '../../admin/models/ProjectPhysician.js';
import WorkspaceAccessLog from '../../admin/models/WorkspaceAccessLog.js';
import PhysicianDeclinedProject from '../../shared/models/PhysicianDeclinedProject.js';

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
          WHERE user_id = ? AND user_type = 'P' AND doc_type_id = 3 AND status = 1`,
          [physicianId]
        );

        const [step3BoardDocs] = await connection.execute(
          `SELECT id, url, file_name, file_size, mime_type, created_at
          FROM user_uploads
          WHERE user_id = ? AND user_type = 'P' AND doc_type_id = 5 AND status = 1`,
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
          WHERE user_id = ? AND user_type = 'P' AND doc_type_id = 1 AND status = 1`,
          [physicianId]
        );

        const [step4Selfie] = await connection.execute(
          `SELECT id, url, file_name, file_size, mime_type, created_at
          FROM user_uploads
          WHERE user_id = ? AND user_type = 'P' AND doc_type_id = 2 AND status = 1`,
          [physicianId]
        );

        // Step 5: Compliance
        const [step5Physician] = await connection.execute(
          'SELECT compliance_completed_at, conflict_of_interest, conflict_of_interest_details FROM physicians WHERE id = ?',
          [physicianId]
        );

        const [step5ComplianceDocs] = await connection.execute(
          `SELECT pcd.*, dt.name as document_name, dt.description as document_description, u.url as signature_url,
           at.id as agreement_template_id, at.title as agreement_title, at.content as agreement_content,
           at.version as agreement_version, at.effective_date as agreement_effective_date
          FROM physician_compliance_documents pcd
          LEFT JOIN doc_types dt ON pcd.doc_type_id = dt.id
          LEFT JOIN agreement_templates at ON dt.id = at.doc_type_id AND at.is_current = 1 AND at.status = 1
          LEFT JOIN user_uploads u ON pcd.signature_upload_id = u.id AND u.status = 1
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
        WHERE user_id = ? AND user_type = 'P' AND doc_type_id = 3 AND status = 1`,
        [physicianId]
      );

      const [step3BoardDocs] = await connection.execute(
        `SELECT id, url, file_name, file_size, mime_type, created_at
        FROM user_uploads
        WHERE user_id = ? AND user_type = 'P' AND doc_type_id = 5 AND status = 1`,
        [physicianId]
      );

      const [step4Physician] = await connection.execute(
        'SELECT identity_status, identity_provider, identity_session_id, identity_verified_at FROM physicians WHERE id = ?',
        [physicianId]
      );

      const [step4IdentityDocs] = await connection.execute(
        `SELECT id, url, file_name, file_size, mime_type, created_at
        FROM user_uploads
        WHERE user_id = ? AND user_type = 'P' AND doc_type_id = 1 AND status = 1`,
        [physicianId]
      );

      const [step4Selfie] = await connection.execute(
        `SELECT id, url, file_name, file_size, mime_type, created_at
        FROM user_uploads
        WHERE user_id = ? AND user_type = 'P' AND doc_type_id = 2 AND status = 1`,
        [physicianId]
      );

      const [step5Physician] = await connection.execute(
        'SELECT compliance_completed_at, conflict_of_interest, conflict_of_interest_details FROM physicians WHERE id = ?',
        [physicianId]
      );

      const [step5ComplianceDocs] = await connection.execute(
        `SELECT pcd.*, dt.name as document_name, dt.description as document_description, u.url as signature_url,
         at.id as agreement_template_id, at.title as agreement_title, at.content as agreement_content,
         at.version as agreement_version, at.effective_date as agreement_effective_date
        FROM physician_compliance_documents pcd
        LEFT JOIN doc_types dt ON pcd.doc_type_id = dt.id
        LEFT JOIN agreement_templates at ON dt.id = at.doc_type_id AND at.is_current = 1 AND at.status = 1
        LEFT JOIN user_uploads u ON pcd.signature_upload_id = u.id AND u.status = 1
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

  // ============================================
  // REQUEST ACCESS TO A PROJECT
  // ============================================
  static async requestProjectAccess(req, res, next) {
    try {
      const physicianId = req.user.id;
      const { project_id } = req.params;

      // Verify physician is approved
      const [physician] = await pool.execute(
        'SELECT id, is_approved, status FROM physicians WHERE id = ?',
        [physicianId]
      );

      if (!physician.length) {
        return res.status(404).json({
          success: false,
          message: 'Physician not found'
        });
      }

      if (!physician[0].is_approved || physician[0].status !== 1) {
        return res.status(403).json({
          success: false,
          message: 'Physician account must be approved to request project access'
        });
      }

      // Check if account is locked
      if (physician[0].locked_until && new Date(physician[0].locked_until) > new Date()) {
        return res.status(403).json({
          success: false,
          message: 'Account is temporarily locked'
        });
      }

      // Verify project is published
      const [project] = await pool.execute(
        'SELECT id, status FROM validation_projects WHERE id = ?',
        [project_id]
      );

      if (!project.length) {
        return res.status(404).json({
          success: false,
          message: 'Project not found'
        });
      }

      if (project[0].status !== 'published') {
        return res.status(400).json({
          success: false,
          message: 'Project must be published to request access'
        });
      }

      // Request access
      const result = await ProjectPhysician.requestAccess(project_id, physicianId);

      if (result.error === 'medical_department_mismatch') {
        return res.status(403).json({
          success: false,
          message: 'You cannot request access to this project. Your medical department does not match the project\'s medical department.'
        });
      }

      if (result.error) {
        return res.status(409).json({
          success: false,
          message: `Cannot request access: current status is ${result.status}`
        });
      }

      res.status(200).json({
        success: true,
        message: result.existing
          ? `Access request already ${result.status}`
          : 'Access request submitted successfully',
        data: {
          project_id,
          status: result.status,
          id: result.id
        }
      });
    } catch (error) {
      next(error);
    }
  }

  // ============================================
  // DECLINE PROJECT
  // ============================================
  static async declineProject(req, res, next) {
    try {
      const physicianId = req.user.id;
      const { project_id } = req.params;
      const { decline_reason } = req.body || {};

      // Check if project exists and physician's department matches
      const [project] = await pool.execute(
        `SELECT vp.id, vp.medical_department_id
         FROM validation_projects vp
         JOIN physician_departments pd ON pd.physician_id = ? AND pd.status = 1
         WHERE vp.id = ? AND vp.medical_department_id = pd.medical_department_id AND vp.status = 'published'`,
        [physicianId, project_id]
      );

      if (project.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'Project not found or not available to your department',
        });
      }

      // Check if already declined
      const existingDecline = await PhysicianDeclinedProject.findByPhysicianAndProject(physicianId, project_id);
      if (existingDecline) {
        return res.status(400).json({
          success: false,
          message: 'Project already declined',
        });
      }

      // Create decline record
      const declineId = await PhysicianDeclinedProject.create({
        physician_id: physicianId,
        project_id: project_id,
        decline_reason: decline_reason,
      });

      res.status(201).json({
        success: true,
        message: 'Project declined successfully',
        data: {
          decline_id: declineId,
          project_id: project_id,
        },
      });
    } catch (error) {
      // Handle duplicate entry error (already declined)
      if (error.code === 'ER_DUP_ENTRY') {
        return res.status(400).json({
          success: false,
          message: 'Project already declined',
        });
      }
      next(error);
    }
  }

  // ============================================
  // REVOKE DECLINE
  // ============================================
  static async revokeDecline(req, res, next) {
    try {
      const physicianId = req.user.id;
      const { project_id } = req.params;

      const revoked = await PhysicianDeclinedProject.revoke(physicianId, project_id);

      if (!revoked) {
        return res.status(404).json({
          success: false,
          message: 'Decline record not found',
        });
      }

      res.status(200).json({
        success: true,
        message: 'Decline revoked successfully. You can now request access to this project.',
        data: {
          project_id: project_id,
        },
      });
    } catch (error) {
      console.error('Error revoking decline:', error);
      // Handle database errors gracefully
      if (error.code === 'ER_DUP_ENTRY') {
        return res.status(400).json({
          success: false,
          message: 'Unable to revoke decline. Please try again.',
        });
      }
      next(error);
    }
  }

  // ============================================
  // GET DECLINED PROJECTS
  // ============================================
  static async getDeclinedProjects(req, res, next) {
    try {
      const physicianId = req.user.id;

      const declinedProjects = await PhysicianDeclinedProject.findByPhysician(physicianId);

      res.status(200).json({
        success: true,
        data: declinedProjects,
      });
    } catch (error) {
      next(error);
    }
  }

  // ============================================
  // GET PROJECTS AVAILABLE TO PHYSICIAN
  // ============================================
  static async listProjects(req, res, next) {
    try {
      const physicianId = req.user.id;
      const { status } = req.query;

      // Get declined project IDs to exclude from list
      const declinedProjectIds = await PhysicianDeclinedProject.getDeclinedProjectIds(physicianId);

      // Show all projects in physician's department, with optional status filter
      // status options: 'approved' (assigned), 'requested', 'rejected', 'revoked', or null (all)
      const projects = await ProjectPhysician.listByPhysician(physicianId, status);

      // Filter out declined projects
      const availableProjects = projects.filter(project => !declinedProjectIds.includes(project.project_id));

      // Calculate physician rate for each project and clean up raw rate fields
      const projectsWithRate = availableProjects.map(project => {
        const physicianRate = project.physician_base_hourly_rate || null;

        const { physician_base_hourly_rate, developer_department_rate, physician_compensation, ...projectData } = project;

        return {
          ...projectData,
          physician_hourly_rate: physicianRate
        };
      });

      res.status(200).json({
        success: true,
        data: projectsWithRate
      });
    } catch (error) {
      next(error);
    }
  }

  // ============================================
  // GET PROJECT DETAILS (Sanitized based on assignment status)
  // ============================================
  static async getProjectDetails(req, res, next) {
    try {
      const physicianId = req.user.id;
      const { project_id } = req.params;

      // Verify physician's medical department matches project's medical department
      const [deptCheck] = await pool.execute(
        `SELECT vp.id, vp.status as project_status
         FROM validation_projects vp
         JOIN physician_departments pd ON pd.physician_id = ? AND pd.status = 1
         WHERE vp.id = ? AND vp.medical_department_id = pd.medical_department_id
         LIMIT 1`,
        [physicianId, project_id]
      );

      if (!deptCheck.length) {
        return res.status(404).json({
          success: false,
          message: 'Project not found or not in your medical department'
        });
      }

      // Check if project is published
      if (deptCheck[0].project_status !== 'published') {
        return res.status(404).json({
          success: false,
          message: 'Project not found'
        });
      }

      // Check if physician is approved for this project
      const [physicianAccess] = await pool.execute(
        `SELECT pp.*, p.first_name, p.last_name
         FROM project_physicians pp
         JOIN physicians p ON pp.physician_id = p.id
         WHERE pp.project_id = ? AND pp.physician_id = ? AND pp.record_status = 1`,
        [project_id, physicianId]
      );

      const isApproved = physicianAccess.length > 0 && physicianAccess[0].status === 'approved';

      // Get project details (sanitized - no sensitive data like Kasm URL for non-approved)
      const [project] = await pool.execute(
        `SELECT vp.id, vp.project_code, vp.project_title, vp.description, vp.thumbnail,
                vp.validation_objective, vp.internal_reference,
                vp.workspace_available_from, vp.workspace_available_until,
                vp.physician_access_expiry, vp.workspace_usage_guidelines,
                vp.physician_login_instructions, vp.technical_support_email,
                vp.use_kasm, vp.status as project_status,
                vp.start_date, vp.deadline, vp.priority,
                vp.physician_count, vp.reserved_hours,
                vp.physician_compensation,
                vp.total_estimated_cost,
                vp.kasm_workspace_url,
                vp.kasm_host_id, vp.kasm_link_updated_at,
                md.physician_base_hourly_rate, md.base_hourly_rate as developer_department_rate,
                dm.user_name as developer_name, dm.user_email as developer_email,
                md.name as medical_department_name
         FROM validation_projects vp
         JOIN developer_mst dm ON vp.developer_id = dm.id
         LEFT JOIN medical_departments md ON vp.medical_department_id = md.id
         WHERE vp.id = ?`,
        [project_id]
      );

      if (!project.length) {
        return res.status(404).json({
          success: false,
          message: 'Project not found'
        });
      }

      // Get specializations
      const [specializations] = await pool.execute(
        `SELECT ps.*, mc.name as category_name
         FROM project_specializations ps
         LEFT JOIN medical_categories mc ON ps.medical_category_id = mc.id
         WHERE ps.project_id = ?`,
        [project_id]
      );

      // Get volume settings
      const [volumeSettings] = await pool.execute(
        'SELECT * FROM project_volume_settings WHERE project_id = ?',
        [project_id]
      );

      // Calculate physician hourly rate
      const physicianRate = project[0].physician_base_hourly_rate || null;

      // Remove sensitive fields from response
      const {
        physician_base_hourly_rate,
        developer_department_rate,
        kasm_workspace_url,
        kasm_link_updated_at,
        kasm_host_id,
        workspace_available_from,
        workspace_available_until,
        physician_access_expiry,
        workspace_usage_guidelines,
        ...projectData
      } = project[0];

      // Build response based on approval status
      if (isApproved) {
        // Approved physicians get full data including cases and Kasm info
        const [cases] = await pool.execute(
          `SELECT COUNT(*) as total_cases FROM project_cases WHERE project_id = ?`,
          [project_id]
        );

        res.status(200).json({
          success: true,
          data: {
            ...projectData,
            workspace_available_from,
            workspace_available_until,
            physician_access_expiry,
            workspace_usage_guidelines,
            kasm_workspace_url,
            kasm_link_updated_at,
            kasm_host_id,
            physician_hourly_rate: physicianRate,
            physician_compensation: project[0].physician_compensation,
            total_cases: cases[0].total_cases,
            specializations,
            volume_settings: volumeSettings[0] || null,
            access_status: physicianAccess[0].status,
            requested_at: physicianAccess[0].requested_at,
            approved_at: physicianAccess[0].reviewed_at
          }
        });
      } else {
        // Non-approved physicians get basic data only (no Kasm, no cases, no sensitive info)
        res.status(200).json({
          success: true,
          data: {
            ...projectData,
            physician_hourly_rate: physicianRate,
            physician_compensation: project[0].physician_compensation,
            specializations,
            volume_settings: volumeSettings[0] || null,
            access_status: physicianAccess[0]?.status || null,
            requested_at: physicianAccess[0]?.requested_at || null,
            approved_at: physicianAccess[0]?.reviewed_at || null
          }
        });
      }
    } catch (error) {
      next(error);
    }
  }

  // ============================================
  // GET PROJECT DETAILS BY URL SLUG (Sanitized based on assignment status)
  // ============================================
  static async getProjectBySlug(req, res, next) {
    try {
      const physicianId = req.user.id;
      const { url_slug } = req.params;

      // Verify physician's medical department matches project's medical department
      const [deptCheck] = await pool.execute(
        `SELECT vp.id, vp.status as project_status
         FROM validation_projects vp
         JOIN physician_departments pd ON pd.physician_id = ? AND pd.status = 1
         WHERE vp.url_slug = ? AND vp.medical_department_id = pd.medical_department_id
         LIMIT 1`,
        [physicianId, url_slug]
      );

      if (!deptCheck.length) {
        return res.status(404).json({
          success: false,
          message: 'Project not found or not in your medical department'
        });
      }

      const projectId = deptCheck[0].id;

      // Check if project is published
      if (deptCheck[0].project_status !== 'published') {
        return res.status(404).json({
          success: false,
          message: 'Project not found'
        });
      }

      // Check if physician is approved for this project
      const [physicianAccess] = await pool.execute(
        `SELECT pp.*, p.first_name, p.last_name
         FROM project_physicians pp
         JOIN physicians p ON pp.physician_id = p.id
         WHERE pp.project_id = ? AND pp.physician_id = ? AND pp.record_status = 1`,
        [projectId, physicianId]
      );

      const isApproved = physicianAccess.length > 0 && physicianAccess[0].status === 'approved';

      // Get project details (sanitized - no sensitive data like Kasm URL for non-approved)
      const [project] = await pool.execute(
        `SELECT vp.id, vp.project_code, vp.project_title, vp.description, vp.thumbnail,
                vp.validation_objective, vp.internal_reference,
                vp.workspace_available_from, vp.workspace_available_until,
                vp.physician_access_expiry, vp.workspace_usage_guidelines,
                vp.physician_login_instructions, vp.technical_support_email,
                vp.use_kasm, vp.status as project_status,
                vp.start_date, vp.deadline, vp.priority,
                vp.physician_count, vp.reserved_hours,
                vp.physician_compensation,
                vp.total_estimated_cost,
                vp.kasm_workspace_url,
                vp.kasm_host_id, vp.kasm_link_updated_at,
                md.physician_base_hourly_rate, md.base_hourly_rate as developer_department_rate,
                dm.user_name as developer_name, dm.user_email as developer_email,
                md.name as medical_department_name
         FROM validation_projects vp
         JOIN developer_mst dm ON vp.developer_id = dm.id
         LEFT JOIN medical_departments md ON vp.medical_department_id = md.id
         WHERE vp.id = ?`,
        [projectId]
      );

      if (!project.length) {
        return res.status(404).json({
          success: false,
          message: 'Project not found'
        });
      }

      // Get specializations
      const [specializations] = await pool.execute(
        `SELECT ps.*, mc.name as category_name
         FROM project_specializations ps
         LEFT JOIN medical_categories mc ON ps.medical_category_id = mc.id
         WHERE ps.project_id = ?`,
        [projectId]
      );

      // Get volume settings
      const [volumeSettings] = await pool.execute(
        'SELECT * FROM project_volume_settings WHERE project_id = ?',
        [projectId]
      );

      // Calculate physician hourly rate
      const physicianRate = project[0].physician_base_hourly_rate || null;

      // Remove sensitive fields from response
      const {
        physician_base_hourly_rate,
        developer_department_rate,
        kasm_workspace_url,
        kasm_link_updated_at,
        kasm_host_id,
        workspace_available_from,
        workspace_available_until,
        physician_access_expiry,
        workspace_usage_guidelines,
        ...projectData
      } = project[0];

      // Build response based on approval status
      if (isApproved) {
        // Approved physicians get full data including cases and Kasm info
        const [cases] = await pool.execute(
          `SELECT COUNT(*) as total_cases FROM project_cases WHERE project_id = ?`,
          [projectId]
        );

        res.status(200).json({
          success: true,
          data: {
            ...projectData,
            workspace_available_from,
            workspace_available_until,
            physician_access_expiry,
            workspace_usage_guidelines,
            kasm_workspace_url,
            kasm_link_updated_at,
            kasm_host_id,
            physician_hourly_rate: physicianRate,
            physician_compensation: project[0].physician_compensation,
            total_cases: cases[0].total_cases,
            specializations,
            volume_settings: volumeSettings[0] || null,
            access_status: physicianAccess[0].status,
            requested_at: physicianAccess[0].requested_at,
            approved_at: physicianAccess[0].reviewed_at
          }
        });
      } else {
        // Non-approved physicians get basic data only (no Kasm, no cases, no sensitive info)
        res.status(200).json({
          success: true,
          data: {
            ...projectData,
            physician_hourly_rate: physicianRate,
            physician_compensation: project[0].physician_compensation,
            specializations,
            volume_settings: volumeSettings[0] || null,
            access_status: physicianAccess[0]?.status || null,
            requested_at: physicianAccess[0]?.requested_at || null,
            approved_at: physicianAccess[0]?.reviewed_at || null
          }
        });
      }
    } catch (error) {
      next(error);
    }
  }

  // ============================================
  // GET PROJECT CASES AND FORMS (For assigned/approved physicians only)
  // ============================================
  static async getProjectCases(req, res, next) {
    try {
      const physicianId = req.user.id;
      const { project_id } = req.params;

      // Verify physician is approved for this project
      const [access] = await pool.execute(
        `SELECT pp.status FROM project_physicians pp
         WHERE pp.project_id = ? AND pp.physician_id = ? AND pp.record_status = 1`,
        [project_id, physicianId]
      );

      if (!access.length) {
        return res.status(404).json({
          success: false,
          message: 'Project not found or no access'
        });
      }

      if (access[0].status !== 'approved') {
        return res.status(403).json({
          success: false,
          message: 'Access not approved. You can only view cases after being approved for this project.'
        });
      }

      // Get project cases with Kasm workspace info
      const [cases] = await pool.execute(
        `SELECT pc.id, pc.case_code, pc.case_number, pc.total_assigned_count, pc.total_completed_count,
                vp.kasm_workspace_url, vp.kasm_link_updated_at
         FROM project_cases pc
         JOIN validation_projects vp ON pc.project_id = vp.id
         WHERE pc.project_id = ?
         ORDER BY pc.case_number`,
        [project_id]
      );

      // Get case form mappings with form template details
      const [caseFormMappings] = await pool.execute(
        `SELECT pcfm.case_id, pcfm.form_template_id, pcfm.form_order, pcfm.is_required,
                ft.title as form_title, ft.description as form_description,
                ft.estimated_completion_time
         FROM project_case_form_mapping pcfm
         LEFT JOIN form_templates ft ON pcfm.form_template_id = ft.id
         WHERE pcfm.project_id = ?
         ORDER BY pcfm.case_id, pcfm.form_order`,
        [project_id]
      );

      // Get form fields for all form templates in this project
      const formTemplateIds = [...new Set(caseFormMappings.map(m => m.form_template_id))];
      let formFieldsMap = {};

      if (formTemplateIds.length > 0) {
        const placeholders = formTemplateIds.map(() => '?').join(',');
        const [formFields] = await pool.execute(
          `SELECT ff.form_template_id, ff.id as field_id, ff.field_label, ff.field_name,
                  ff.field_type, ff.placeholder, ff.sort_order, ff.is_required,
                  ff.min_length, ff.max_length, ff.min_value, ff.max_value,
                  ff.width, ff.default_value
           FROM form_fields ff
           WHERE ff.form_template_id IN (${placeholders}) AND ff.status = 1
           ORDER BY ff.form_template_id, ff.sort_order`,
          formTemplateIds
        );

        // Get field options for select, checkbox, radio fields
        const [fieldOptions] = await pool.execute(
          `SELECT ffo.form_field_id, ffo.option_value, ffo.option_label, ffo.sort_order, ffo.is_default
           FROM form_field_options ffo
           JOIN form_fields ff ON ffo.form_field_id = ff.id
           WHERE ff.form_template_id IN (${placeholders}) AND ffo.status = 1
           ORDER BY ffo.form_field_id, ffo.sort_order`,
          formTemplateIds
        );

        // Group options by form_field_id
        const fieldOptionsMap = fieldOptions.reduce((acc, option) => {
          if (!acc[option.form_field_id]) {
            acc[option.form_field_id] = [];
          }
          acc[option.form_field_id].push({
            option_value: option.option_value,
            option_label: option.option_label,
            sort_order: option.sort_order,
            is_default: option.is_default === 1
          });
          return acc;
        }, {});

        // Group fields by form_template_id
        formFieldsMap = formFields.reduce((acc, field) => {
          if (!acc[field.form_template_id]) {
            acc[field.form_template_id] = [];
          }
          acc[field.form_template_id].push({
            field_id: field.field_id,
            field_label: field.field_label,
            field_name: field.field_name,
            field_type: field.field_type,
            placeholder: field.placeholder,
            sort_order: field.sort_order,
            is_required: field.is_required === 1,
            min_length: field.min_length,
            max_length: field.max_length,
            min_value: field.min_value,
            max_value: field.max_value,
            width: field.width,
            default_value: field.default_value,
            options: fieldOptionsMap[field.field_id] || []
          });
          return acc;
        }, {});
      }

      // Group forms by case
      const casesWithForms = cases.map(caseItem => {
        const caseForms = caseFormMappings
          .filter(mapping => mapping.case_id === caseItem.id)
          .map(mapping => ({
            form_template_id: mapping.form_template_id,
            form_title: mapping.form_title,
            form_description: mapping.form_description,
            form_order: mapping.form_order,
            is_required: mapping.is_required === 1,
            estimated_completion_time: mapping.estimated_completion_time,
            fields: formFieldsMap[mapping.form_template_id] || []
          }));

        return {
          id: caseItem.id,
          case_code: caseItem.case_code,
          case_number: caseItem.case_number,
          status: caseItem.status,
          kasm_link_updated_at: caseItem.kasm_link_updated_at,
          kasm_workspace_url: caseItem.kasm_workspace_url,
          forms: caseForms
        };
      });

      res.status(200).json({
        success: true,
        data: {
          project_id,
          total_cases: cases.length,
          cases: casesWithForms
        }
      });
    } catch (error) {
      next(error);
    }
  }

  // ============================================
  // GET CASE DETAILS WITH KASM WORKSPACE INFO
  // ============================================
  static async getCaseDetails(req, res, next) {
    try {
      const physicianId = req.user.id;
      const { project_id, case_id } = req.params;

      // Verify physician is approved for this project
      const [access] = await pool.execute(
        `SELECT pp.status FROM project_physicians pp
         WHERE pp.project_id = ? AND pp.physician_id = ? AND pp.record_status = 1`,
        [project_id, physicianId]
      );

      if (!access.length) {
        return res.status(404).json({
          success: false,
          message: 'Project not found or no access'
        });
      }

      if (access[0].status !== 'approved') {
        return res.status(403).json({
          success: false,
          message: 'Access not approved'
        });
      }

      // Get case details with Kasm workspace info
      const [caseData] = await pool.execute(
        `SELECT pc.*, vp.kasm_workspace_url, vp.kasm_link_updated_at
         FROM project_cases pc
         JOIN validation_projects vp ON pc.project_id = vp.id
         WHERE pc.id = ? AND pc.project_id = ?`,
        [case_id, project_id]
      );

      if (!caseData.length) {
        return res.status(404).json({
          success: false,
          message: 'Case not found'
        });
      }

      // Get case form mappings with form template details
      const [caseFormMappings] = await pool.execute(
        `SELECT pcfm.form_template_id, pcfm.form_order, pcfm.is_required,
                ft.title as form_title, ft.description as form_description,
                ft.estimated_completion_time
         FROM project_case_form_mapping pcfm
         LEFT JOIN form_templates ft ON pcfm.form_template_id = ft.id
         WHERE pcfm.case_id = ? AND pcfm.project_id = ?
         ORDER BY pcfm.form_order`,
        [case_id, project_id]
      );

      // Get form fields for all form templates in this case
      const formTemplateIds = [...new Set(caseFormMappings.map(m => m.form_template_id))];
      let formFieldsMap = {};

      if (formTemplateIds.length > 0) {
        const placeholders = formTemplateIds.map(() => '?').join(',');
        const [formFields] = await pool.execute(
          `SELECT ff.form_template_id, ff.id as field_id, ff.field_label, ff.field_name,
                  ff.field_type, ff.placeholder, ff.sort_order, ff.is_required,
                  ff.min_length, ff.max_length, ff.min_value, ff.max_value,
                  ff.width, ff.default_value
           FROM form_fields ff
           WHERE ff.form_template_id IN (${placeholders}) AND ff.status = 1
           ORDER BY ff.form_template_id, ff.sort_order`,
          formTemplateIds
        );

        // Get field options for select, checkbox, radio fields
        const [fieldOptions] = await pool.execute(
          `SELECT ffo.form_field_id, ffo.option_value, ffo.option_label, ffo.sort_order, ffo.is_default
           FROM form_field_options ffo
           JOIN form_fields ff ON ffo.form_field_id = ff.id
           WHERE ff.form_template_id IN (${placeholders}) AND ffo.status = 1
           ORDER BY ffo.form_field_id, ffo.sort_order`,
          formTemplateIds
        );

        // Group options by form_field_id
        const fieldOptionsMap = fieldOptions.reduce((acc, option) => {
          if (!acc[option.form_field_id]) {
            acc[option.form_field_id] = [];
          }
          acc[option.form_field_id].push({
            option_value: option.option_value,
            option_label: option.option_label,
            sort_order: option.sort_order,
            is_default: option.is_default === 1
          });
          return acc;
        }, {});

        // Group fields by form_template_id
        formFieldsMap = formFields.reduce((acc, field) => {
          if (!acc[field.form_template_id]) {
            acc[field.form_template_id] = [];
          }
          acc[field.form_template_id].push({
            field_id: field.field_id,
            field_label: field.field_label,
            field_name: field.field_name,
            field_type: field.field_type,
            placeholder: field.placeholder,
            sort_order: field.sort_order,
            is_required: field.is_required === 1,
            min_length: field.min_length,
            max_length: field.max_length,
            min_value: field.min_value,
            max_value: field.max_value,
            width: field.width,
            default_value: field.default_value,
            options: fieldOptionsMap[field.field_id] || []
          });
          return acc;
        }, {});
      }

      // Build forms array
      const forms = caseFormMappings.map(mapping => ({
        form_template_id: mapping.form_template_id,
        form_title: mapping.form_title,
        form_description: mapping.form_description,
        form_order: mapping.form_order,
        is_required: mapping.is_required === 1,
        estimated_completion_time: mapping.estimated_completion_time,
        fields: formFieldsMap[mapping.form_template_id] || []
      }));

      res.status(200).json({
        success: true,
        data: {
          case: caseData[0],
          forms
        }
      });
    } catch (error) {
      next(error);
    }
  }

  // ============================================
  // GET WORKSPACE LINK (THE CRITICAL SECURITY GATE)
  // ============================================
  static async getWorkspaceLink(req, res, next) {
    try {
      const physicianId = req.user.id;
      const { project_id } = req.params;

      // Verify physician is approved and not locked
      const [physician] = await pool.execute(
        `SELECT id, is_approved, status, locked_until
         FROM physicians
         WHERE id = ?`,
        [physicianId]
      );

      if (!physician.length) {
        return res.status(404).json({
          success: false,
          message: 'Physician not found'
        });
      }

      if (!physician[0].is_approved || physician[0].status !== 1) {
        await WorkspaceAccessLog.log(project_id, 'physician', physicianId, 'link_denied', req.ip, req.get('user-agent'));
        return res.status(403).json({
          success: false,
          message: 'Access denied'
        });
      }

      if (physician[0].locked_until && new Date(physician[0].locked_until) > new Date()) {
        await WorkspaceAccessLog.log(project_id, 'physician', physicianId, 'link_denied', req.ip, req.get('user-agent'));
        return res.status(403).json({
          success: false,
          message: 'Access denied'
        });
      }

      // Single query that checks ALL rules - no early leak of which rule failed
      const [result] = await pool.execute(
        `SELECT p.kasm_workspace_url, p.workspace_usage_guidelines, p.physician_login_instructions
         FROM validation_projects p
         JOIN kasm_hosts h
           ON h.id = p.kasm_host_id AND h.status = 'approved' AND h.record_status = 1
         JOIN project_physicians pp
           ON pp.project_id = p.id
           AND pp.physician_id = ?
           AND pp.status = 'approved'
           AND pp.record_status = 1
         JOIN physicians ph
           ON ph.id = pp.physician_id
           AND ph.is_approved = 1
           AND ph.status = 1
           AND (ph.locked_until IS NULL OR ph.locked_until < NOW())
         WHERE p.id = ?
           AND p.status = 'published'
           AND p.kasm_workspace_url IS NOT NULL
           AND UTC_DATE() BETWEEN p.workspace_available_from
                              AND p.workspace_available_until
           AND UTC_DATE() <= p.physician_access_expiry
         LIMIT 1`,
        [physicianId, project_id]
      );

      if (!result.length) {
        // Log denial without revealing which rule failed
        await WorkspaceAccessLog.log(project_id, 'physician', physicianId, 'link_denied', req.ip, req.get('user-agent'));
        return res.status(403).json({
          success: false,
          message: 'Access denied'
        });
      }

      // Log successful link issuance
      await WorkspaceAccessLog.log(project_id, 'physician', physicianId, 'link_issued', req.ip, req.get('user-agent'));

      // Return link with no-store cache control
      res.set('Cache-Control', 'no-store');
      res.status(200).json({
        success: true,
        message: 'OK',
        data: {
          url: result[0].kasm_workspace_url,
          guidelines: result[0].workspace_usage_guidelines,
          instructions: result[0].physician_login_instructions
        }
      });
    } catch (error) {
      next(error);
    }
  }

  // ============================================
  // GENERATE WORKSPACE TOKEN (Proxy Token System)
  // ============================================
  static async generateWorkspaceToken(req, res, next) {
    try {
      const physicianId = req.user.id;
      const { project_id } = req.params;
      const ip = req.ip;
      const userAgent = req.get('user-agent');

      // Verify physician is approved and not locked
      const [physician] = await pool.execute(
        `SELECT id, is_approved, status, locked_until
         FROM physicians
         WHERE id = ?`,
        [physicianId]
      );

      if (!physician.length) {
        return res.status(404).json({
          success: false,
          message: 'Physician not found'
        });
      }

      if (!physician[0].is_approved || physician[0].status !== 1) {
        return res.status(403).json({
          success: false,
          message: 'Physician account not approved'
        });
      }

      if (physician[0].locked_until && new Date(physician[0].locked_until) > new Date()) {
        return res.status(403).json({
          success: false,
          message: 'Physician account is locked'
        });
      }

      // Verify physician is approved for this project
      const [access] = await pool.execute(
        `SELECT * FROM project_physicians
         WHERE project_id = ? AND physician_id = ? 
         AND status = 'approved' AND record_status = 1`,
        [project_id, physicianId]
      );

      if (!access.length) {
        return res.status(403).json({
          success: false,
          message: 'You are not approved for this project'
        });
      }

      // Get project details to check workspace availability
      const [project] = await pool.execute(
        `SELECT vp.kasm_workspace_url, vp.workspace_available_from, vp.workspace_available_until, 
                vp.physician_access_expiry, vp.status as project_status
         FROM validation_projects vp
         WHERE vp.id = ?`,
        [project_id]
      );

      if (!project.length) {
        return res.status(404).json({
          success: false,
          message: 'Project not found'
        });
      }

      if (project[0].project_status !== 'published') {
        return res.status(403).json({
          success: false,
          message: 'Project is not published'
        });
      }

      if (!project[0].kasm_workspace_url) {
        return res.status(403).json({
          success: false,
          message: 'Project does not have a workspace URL'
        });
      }

      // Check date/time windows
      const now = new Date();
      const nowDate = new Date(now.toISOString().split('T')[0]); // Get date part only
      const workspaceFrom = new Date(project[0].workspace_available_from);
      const workspaceUntil = new Date(project[0].workspace_available_until);
      const accessExpiry = new Date(project[0].physician_access_expiry);

      if (nowDate < workspaceFrom || nowDate > workspaceUntil) {
        return res.status(403).json({
          success: false,
          message: 'Workspace is not available at this time'
        });
      }

      if (nowDate > accessExpiry) {
        return res.status(403).json({
          success: false,
          message: 'Your access to this project has expired'
        });
      }

      // Generate session token with expiry at physician_access_expiry
      const expiresAt = accessExpiry;

      const KasmProxyService = (await import('../services/KasmProxyService.js')).default;
      const tokenData = await KasmProxyService.generateSessionToken(
        physicianId,
        project_id,
        ip,
        userAgent,
        expiresAt
      );

      res.status(200).json({
        success: true,
        message: 'Workspace token generated successfully',
        data: {
          token: tokenData.token,
          proxy_url: tokenData.proxyUrl,
          expires_at: tokenData.expiresAt
        }
      });
    } catch (error) {
      next(error);
    }
  }
}

export default PhysicianController;
