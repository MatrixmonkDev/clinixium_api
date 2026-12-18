import Developer from '../models/Developer.js';
import AuthService from '../../../services/authService.js';
import LoginActivityService from '../../../services/loginActivityService.js';
import pool from '../../../config/database.js';

class DeveloperController {
  static async getProfile(req, res, next) {
    try {
      const developerId = req.user.id;
      const connection = await pool.getConnection();

      try {
        // Get basic developer profile
        const developer = await Developer.getPublicProfile(developerId);

        if (!developer) {
          return res.status(404).json({
            success: false,
            message: 'Developer not found',
          });
        }

        // Get onboarding data (all 6 steps)
        // Step 1: Organization Details
        const [step1Organization] = await connection.execute(
          `SELECT do.*, cc.name as country_name
          FROM developer_organizations do
          LEFT JOIN country_codes cc ON do.country_id = cc.id
          WHERE do.developer_id = ? AND do.status = 1`,
          [developerId]
        );

        // Step 2: Representative Details
        const [step2Representative] = await connection.execute(
          `SELECT dr.*, cc.code as country_code, cc.name as country_name
          FROM developer_representatives dr
          LEFT JOIN country_codes cc ON dr.country_code_id = cc.id
          WHERE dr.developer_id = ? AND dr.status = 1`,
          [developerId]
        );

        // Step 3: Security (Two-Factor Authentication)
        const [step3Data] = await connection.execute(
          'SELECT two_factor_enabled, two_factor_method, two_factor_confirmed_at FROM developer_mst WHERE id = ?',
          [developerId]
        );

        // Step 4: Billing Details
        const [step4Billing] = await connection.execute(
          `SELECT db.*, 
           cc.name as country_name,
           db.billing_country_code_id,
           ccc.code as phone_country_code,
           ccc.name as phone_country_name,
           ccc.dial_code as phone_dial_code
          FROM developer_billing db
          LEFT JOIN country_codes cc ON db.billing_country_id = cc.id
          LEFT JOIN country_codes ccc ON db.billing_country_code_id = ccc.id
          WHERE db.developer_id = ? AND db.status = 1`,
          [developerId]
        );

        // Step 5: Agreements
        const [step5Agreements] = await connection.execute(
          `SELECT da.*, dt.name as document_name, dt.description as document_description, u.url as signature_url,
           at.id as agreement_template_id, at.title as agreement_title, at.content as agreement_content,
           at.version as agreement_version, at.effective_date as agreement_effective_date
          FROM developer_agreements da
          LEFT JOIN doc_types dt ON da.doc_type_id = dt.id
          LEFT JOIN agreement_templates at ON dt.id = at.doc_type_id AND at.is_current = 1 AND at.status = 1
          LEFT JOIN user_uploads u ON da.signature_upload_id = u.id AND u.status = 1 AND u.is_verified = 1
          WHERE da.developer_id = ? AND da.status = 1`,
          [developerId]
        );

        // Step 6: Final Completion
        const [step6Data] = await connection.execute(
          'SELECT onboarding_completed_at, is_onboard_complete, is_approved FROM developer_mst WHERE id = ?',
          [developerId]
        );

        // Build response with full URLs
        const baseUrl = process.env.BASE_URL || 'http://localhost:3000';

        const step5AgreementsWithUrl = step5Agreements.map(doc => ({
          ...doc,
          signature_url: doc.signature_url ? `${baseUrl}${doc.signature_url}` : null
        }));

        res.status(200).json({
          success: true,
          data: {
            ...developer,
            onboarding: {
              step1: step1Organization[0] || null,
              step2: step2Representative[0] || null,
              step3: step3Data[0] || {},
              step4: step4Billing[0] || null,
              step5: {
                agreements: step5AgreementsWithUrl
              },
              step6: step6Data[0] || {}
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
      const developerId = req.user.id;
      const {
        // Main Account Name
        user_name,
        user_mname,
        user_lname,
        // Step 1: Organization Details
        legal_organization_name,
        organization_type,
        organization_website,
        business_registration_number,
        country_id,
        street_address,
        city,
        state,
        zip_code,
        // Step 2: Representative Details
        first_name,
        last_name,
        email,
        phone_number,
        country_code_id,
        role,
        // Step 4: Billing Details
        billing_email,
        billing_phone,
        billing_country_code_id,
        billing_address,
        billing_city,
        billing_state,
        billing_zip_code,
        billing_country_id,
        tax_id,
        // Thumbnail
        thumbnail_upload_id,
      } = req.body;

      // Import ProfileChangeAuditLog
      const ProfileChangeAuditLog = (await import('../../shared/models/ProfileChangeAuditLog.js')).default;

      // Check if user already has pending updates
      const pendingRequests = await ProfileChangeAuditLog.getUserPendingRequests('D', developerId);
      if (pendingRequests.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'You already have a pending profile update request. Please wait for admin approval.',
        });
      }

      const submittedRequests = [];
      let hasChanges = false;

      // Handle thumbnail update (instant update, no approval)
      if (thumbnail_upload_id) {
        const updatePhotoQuery = `
          UPDATE developer_mst
          SET thumbnail = (SELECT url FROM user_uploads WHERE id = ? AND user_id = ? AND user_type = 'D')
          WHERE id = ?
        `;
        await pool.execute(updatePhotoQuery, [thumbnail_upload_id, developerId, developerId]);
      }

      // Main Account Name (developer_mst table) - requires approval
      const accountNameData = {};
      if (user_name !== undefined) accountNameData.user_name = user_name;
      if (user_mname !== undefined) accountNameData.user_mname = user_mname;
      if (user_lname !== undefined) accountNameData.user_lname = user_lname;

      if (Object.keys(accountNameData).length > 0) {
        hasChanges = true;
        const [currentDeveloper] = await pool.execute(
          'SELECT * FROM developer_mst WHERE id = ?',
          [developerId]
        );
        const oldData = currentDeveloper[0] || {};

        // Filter old_data to only include fields being changed
        const filteredOldData = {};
        for (const key of Object.keys(accountNameData)) {
          filteredOldData[key] = oldData[key];
        }

        const logEntry = await ProfileChangeAuditLog.create({
          user_type: 'D',
          user_id: developerId,
          table_name: 'developer_mst',
          old_data: filteredOldData,
          new_data: accountNameData,
          changed_fields: DeveloperController._getChangedFieldsForUpdate(oldData, accountNameData),
          changed_by_user_type: 'D',
          changed_by_user_id: developerId,
          ip_address: req.ip || req.connection.remoteAddress,
          user_agent: req.get('user-agent'),
        });

        submittedRequests.push({
          table_name: 'developer_mst',
          request_id: logEntry.id,
          log_uuid: logEntry.log_uuid,
        });

        await ProfileChangeAuditLog.updateHasPendingFlag('D', developerId, true);
      }

      // Step 1: Organization Details
      const organizationData = {};
      if (legal_organization_name !== undefined) organizationData.legal_organization_name = legal_organization_name;
      if (organization_type !== undefined) organizationData.organization_type = organization_type;
      if (organization_website !== undefined) organizationData.organization_website = organization_website;
      if (business_registration_number !== undefined) organizationData.business_registration_number = business_registration_number;
      if (country_id !== undefined) organizationData.country_id = country_id;
      if (street_address !== undefined) organizationData.street_address = street_address;
      if (city !== undefined) organizationData.city = city;
      if (state !== undefined) organizationData.state = state;
      if (zip_code !== undefined) organizationData.zip_code = zip_code;

      if (Object.keys(organizationData).length > 0) {
        hasChanges = true;
        const [currentOrganization] = await pool.execute(
          'SELECT * FROM developer_organizations WHERE developer_id = ? AND status = 1',
          [developerId]
        );
        const oldData = currentOrganization[0] || {};

        // Filter old_data to only include fields being changed
        const filteredOldData = {};
        for (const key of Object.keys(organizationData)) {
          filteredOldData[key] = oldData[key];
        }

        const logEntry = await ProfileChangeAuditLog.create({
          user_type: 'D',
          user_id: developerId,
          table_name: 'developer_organizations',
          old_data: filteredOldData,
          new_data: organizationData,
          changed_fields: DeveloperController._getChangedFieldsForUpdate(oldData, organizationData),
          changed_by_user_type: 'D',
          changed_by_user_id: developerId,
          ip_address: req.ip || req.connection.remoteAddress,
          user_agent: req.get('user-agent'),
        });

        submittedRequests.push({
          table_name: 'developer_organizations',
          request_id: logEntry.id,
          log_uuid: logEntry.log_uuid,
        });

        await ProfileChangeAuditLog.updateHasPendingFlag('D', developerId, true);
      }

      // Step 2: Representative Details
      const representativeData = {};
      if (first_name !== undefined) representativeData.first_name = first_name;
      if (last_name !== undefined) representativeData.last_name = last_name;
      if (email !== undefined) representativeData.email = email;
      if (phone_number !== undefined) representativeData.phone_number = phone_number;
      if (country_code_id !== undefined) representativeData.country_code_id = country_code_id;
      if (role !== undefined) representativeData.role = role;

      if (Object.keys(representativeData).length > 0) {
        hasChanges = true;
        const [currentRepresentative] = await pool.execute(
          'SELECT * FROM developer_representatives WHERE developer_id = ? AND status = 1',
          [developerId]
        );
        const oldData = currentRepresentative[0] || {};

        // Filter old_data to only include fields being changed
        const filteredOldData = {};
        for (const key of Object.keys(representativeData)) {
          filteredOldData[key] = oldData[key];
        }

        const logEntry = await ProfileChangeAuditLog.create({
          user_type: 'D',
          user_id: developerId,
          table_name: 'developer_representatives',
          old_data: filteredOldData,
          new_data: representativeData,
          changed_fields: DeveloperController._getChangedFieldsForUpdate(oldData, representativeData),
          changed_by_user_type: 'D',
          changed_by_user_id: developerId,
          ip_address: req.ip || req.connection.remoteAddress,
          user_agent: req.get('user-agent'),
        });

        submittedRequests.push({
          table_name: 'developer_representatives',
          request_id: logEntry.id,
          log_uuid: logEntry.log_uuid,
        });

        await ProfileChangeAuditLog.updateHasPendingFlag('D', developerId, true);
      }

      // Step 4: Billing Details
      const billingData = {};
      if (billing_email !== undefined) billingData.billing_email = billing_email;
      if (billing_phone !== undefined) billingData.billing_phone = billing_phone;
      if (billing_country_code_id !== undefined) billingData.billing_country_code_id = billing_country_code_id;
      if (billing_address !== undefined) billingData.billing_address = billing_address;
      if (billing_city !== undefined) billingData.billing_city = billing_city;
      if (billing_state !== undefined) billingData.billing_state = billing_state;
      if (billing_zip_code !== undefined) billingData.billing_zip_code = billing_zip_code;
      if (billing_country_id !== undefined) billingData.billing_country_id = billing_country_id;
      if (tax_id !== undefined) billingData.tax_id = tax_id;

      if (Object.keys(billingData).length > 0) {
        hasChanges = true;
        const [currentBilling] = await pool.execute(
          'SELECT * FROM developer_billing WHERE developer_id = ? AND status = 1',
          [developerId]
        );
        const oldData = currentBilling[0] || {};

        // Filter old_data to only include fields being changed
        const filteredOldData = {};
        for (const key of Object.keys(billingData)) {
          filteredOldData[key] = oldData[key];
        }

        const logEntry = await ProfileChangeAuditLog.create({
          user_type: 'D',
          user_id: developerId,
          table_name: 'developer_billing',
          old_data: filteredOldData,
          new_data: billingData,
          changed_fields: DeveloperController._getChangedFieldsForUpdate(oldData, billingData),
          changed_by_user_type: 'D',
          changed_by_user_id: developerId,
          ip_address: req.ip || req.connection.remoteAddress,
          user_agent: req.get('user-agent'),
        });

        submittedRequests.push({
          table_name: 'developer_billing',
          request_id: logEntry.id,
          log_uuid: logEntry.log_uuid,
        });

        await ProfileChangeAuditLog.updateHasPendingFlag('D', developerId, true);
      }

      // If no changes (only thumbnail was updated), return full profile
      if (!hasChanges) {
        return DeveloperController._returnFullProfile(req, res, next, developerId);
      }

      res.status(201).json({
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
  static async _returnFullProfile(req, res, next, developerId) {
    const connection = await pool.getConnection();

    try {
      const developer = await Developer.getPublicProfile(developerId);

      if (!developer) {
        return res.status(404).json({
          success: false,
          message: 'Developer not found',
        });
      }

      // Get onboarding data (all 6 steps)
      // Step 1: Organization Details
      const [step1Organization] = await connection.execute(
        `SELECT do.*, cc.name as country_name
        FROM developer_organizations do
        LEFT JOIN country_codes cc ON do.country_id = cc.id
        WHERE do.developer_id = ? AND do.status = 1`,
        [developerId]
      );

      // Step 2: Representative Details
      const [step2Representative] = await connection.execute(
        `SELECT dr.*, cc.code as country_code, cc.name as country_name
        FROM developer_representatives dr
        LEFT JOIN country_codes cc ON dr.country_code_id = cc.id
        WHERE dr.developer_id = ? AND dr.status = 1`,
        [developerId]
      );

      // Step 3: Security (Two-Factor Authentication)
      const [step3Data] = await connection.execute(
        'SELECT two_factor_enabled, two_factor_method, two_factor_confirmed_at FROM developer_mst WHERE id = ?',
        [developerId]
      );

      // Step 4: Billing Details
      const [step4Billing] = await connection.execute(
        `SELECT db.*, 
         cc.name as country_name,
         db.billing_country_code_id,
         ccc.code as phone_country_code,
         ccc.name as phone_country_name,
         ccc.dial_code as phone_dial_code
        FROM developer_billing db
        LEFT JOIN country_codes cc ON db.billing_country_id = cc.id
        LEFT JOIN country_codes ccc ON db.billing_country_code_id = ccc.id
        WHERE db.developer_id = ? AND db.status = 1`,
        [developerId]
      );

      // Step 5: Agreements
      const [step5Agreements] = await connection.execute(
        `SELECT da.*, dt.name as document_name, dt.description as document_description, u.url as signature_url,
         at.id as agreement_template_id, at.title as agreement_title, at.content as agreement_content,
         at.version as agreement_version, at.effective_date as agreement_effective_date
        FROM developer_agreements da
        LEFT JOIN doc_types dt ON da.doc_type_id = dt.id
        LEFT JOIN agreement_templates at ON dt.id = at.doc_type_id AND at.is_current = 1 AND at.status = 1
        LEFT JOIN user_uploads u ON da.signature_upload_id = u.id AND u.status = 1 AND u.is_verified = 1
        WHERE da.developer_id = ? AND da.status = 1`,
        [developerId]
      );

      // Step 6: Final Completion
      const [step6Data] = await connection.execute(
        'SELECT onboarding_completed_at, is_onboard_complete, is_approved FROM developer_mst WHERE id = ?',
        [developerId]
      );

      // Build response with full URLs
      const baseUrl = process.env.BASE_URL || 'http://localhost:3000';

      const step5AgreementsWithUrl = step5Agreements.map(doc => ({
        ...doc,
        signature_url: doc.signature_url ? `${baseUrl}${doc.signature_url}` : null
      }));

      res.status(200).json({
        success: true,
        message: 'Profile thumbnail updated successfully',
        data: {
          ...developer,
          onboarding: {
            step1: step1Organization[0] || null,
            step2: step2Representative[0] || null,
            step3: step3Data[0] || {},
            step4: step4Billing[0] || null,
            step5: {
              agreements: step5AgreementsWithUrl
            },
            step6: step6Data[0] || {}
          }
        }
      });
    } finally {
      connection.release();
    }
  }

  static async changePassword(req, res, next) {
    try {
      const developerId = req.user.id;
      const { current_password, new_password } = req.body;

      const developer = await Developer.findById(developerId);
      if (!developer) {
        return res.status(404).json({
          success: false,
          message: 'Developer not found',
        });
      }

      const isValid = await AuthService.comparePassword(current_password, developer.user_password);
      if (!isValid) {
        return res.status(401).json({
          success: false,
          message: 'Current password is incorrect',
        });
      }

      const user_password = await AuthService.hashPassword(new_password);
      await Developer.update(developerId, { user_password });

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
      const developerId = req.user.id;
      const limit = parseInt(req.query.limit) || 20;

      const history = await LoginActivityService.getUserLoginHistory('D', developerId, limit);

      res.status(200).json({
        success: true,
        data: history,
      });
    } catch (error) {
      next(error);
    }
  }
}

export default DeveloperController;
