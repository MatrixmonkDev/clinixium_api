import ProfileChangeAuditLog from '../models/ProfileChangeAuditLog.js';
import pool from '../../../config/database.js';

class ProfileUpdateController {
  /**
   * Helper function to enrich audit data with names and URLs
   */
  static async enrichAuditData(data, table_name) {
    if (!data) return data;

    const baseUrl = process.env.BASE_URL || 'http://localhost:3000';

    // Helper to enrich array data
    const enrichArray = async (items) => {
      if (!Array.isArray(items)) return items;
      
      const enriched = [];
      for (const item of items) {
        const enrichedItem = { ...item };

        // If this is a user_uploads record (has url field), add full URL
        if (item.url) {
          enrichedItem.upload_url = `${baseUrl}${item.url}`;
        }

        // If this has upload_id, fetch the upload record and add URL
        if (item.upload_id) {
          const [upload] = await pool.execute(
            'SELECT url FROM user_uploads WHERE id = ?',
            [item.upload_id]
          );
          if (upload[0]) {
            enrichedItem.upload_url = `${baseUrl}${upload[0].url}`;
          }
        }

        // Department ID -> add department name
        if (item.medical_department_id) {
          const [dept] = await pool.execute(
            'SELECT name FROM medical_departments WHERE id = ?',
            [item.medical_department_id]
          );
          if (dept[0]) {
            enrichedItem.department_name = dept[0].name;
          }
        }

        // Category ID -> add category name
        if (item.medical_category_id) {
          const [cat] = await pool.execute(
            'SELECT name FROM medical_categories WHERE id = ?',
            [item.medical_category_id]
          );
          if (cat[0]) {
            enrichedItem.category_name = cat[0].name;
          }
        }

        // Practice Setting ID -> add practice setting name
        if (item.practice_setting_id) {
          const [ps] = await pool.execute(
            'SELECT name FROM practice_settings WHERE id = ?',
            [item.practice_setting_id]
          );
          if (ps[0]) {
            enrichedItem.practice_setting_name = ps[0].name;
          }
        }

        // Imaging Modality ID -> add modality name
        if (item.imaging_modality_id) {
          const [mod] = await pool.execute(
            'SELECT name FROM imaging_modalities WHERE id = ?',
            [item.imaging_modality_id]
          );
          if (mod[0]) {
            enrichedItem.imaging_modality_name = mod[0].name;
          }
        }

        // AI Experience ID -> add experience name
        if (item.ai_annotation_experience_id) {
          const [ai] = await pool.execute(
            'SELECT name FROM ai_annotation_experiences WHERE id = ?',
            [item.ai_annotation_experience_id]
          );
          if (ai[0]) {
            enrichedItem.ai_annotation_experience_name = ai[0].name;
          }
        }

        enriched.push(enrichedItem);
      }
      return enriched;
    };

    // Helper to enrich single object
    const enrichObject = async (obj) => {
      if (!obj || typeof obj !== 'object') return obj;

      const enriched = { ...obj };

      // If this is a user_uploads record (has url field), add full URL
      if (obj.url) {
        enriched.upload_url = `${baseUrl}${obj.url}`;
      }

      // Upload IDs -> add full URL
      if (obj.upload_id) {
        const [upload] = await pool.execute(
          'SELECT url FROM user_uploads WHERE id = ?',
          [obj.upload_id]
        );
        if (upload[0]) {
          enriched.upload_url = `${baseUrl}${upload[0].url}`;
        }
      }

      // Country ID -> add country name
      if (obj.country_id) {
        const [country] = await pool.execute(
          'SELECT name FROM country_codes WHERE id = ?',
          [obj.country_id]
        );
        if (country[0]) {
          enriched.country_name = country[0].name;
        }
      }

      // Billing Country ID -> add country name
      if (obj.billing_country_id) {
        const [country] = await pool.execute(
          'SELECT name FROM country_codes WHERE id = ?',
          [obj.billing_country_id]
        );
        if (country[0]) {
          enriched.billing_country_name = country[0].name;
        }
      }

      // Country Code ID -> add country code and name
      if (obj.country_code_id) {
        const [country] = await pool.execute(
          'SELECT code, name FROM country_codes WHERE id = ?',
          [obj.country_code_id]
        );
        if (country[0]) {
          enriched.country_code = country[0].code;
          enriched.country_code_name = country[0].name;
        }
      }

      // Timezone ID -> add timezone name
      if (obj.timezone_id) {
        const [timezone] = await pool.execute(
          'SELECT name FROM timezones WHERE id = ?',
          [obj.timezone_id]
        );
        if (timezone[0]) {
          enriched.timezone_name = timezone[0].name;
        }
      }

      return enriched;
    };

    // Handle array data (for physician associations)
    if (Array.isArray(data)) {
      return await enrichArray(data);
    }

    // Handle single object
    return await enrichObject(data);
  }

  /**
   * Helper function to compare old and new data and extract changed fields
   */
  static getChangedFields(oldData, newData, excludedFields = ['email', 'id', 'uuid', 'created_on', 'updated_on']) {
    const changedFields = {};
    
    for (const key in newData) {
      if (excludedFields.includes(key)) continue;
      
      const oldValue = oldData[key];
      const newValue = newData[key];
      
      // Check if value has changed
      if (JSON.stringify(oldValue) !== JSON.stringify(newValue)) {
        changedFields[key] = {
          old: oldValue,
          new: newValue,
        };
      }
    }
    
    return changedFields;
  }

  /**
   * Submit a profile update request for approval
   */
  static async submitUpdateRequest(req, res, next) {
    try {
      const { userType, id } = req.user;
      const user_type = userType === 'physician' ? 'P' : userType === 'developer' ? 'D' : userType; // Map userType to user_type
      const user_id = id; // Map id to user_id
      const { table_name, operation_type = 'update', record_id = null, ...updateData } = req.body;
      
      // If table_name is not provided, use default main table
      const tableName = table_name || (user_type === 'P' ? 'physicians' : 'developer_mst');
      
      // Check if user already has pending updates for this specific table
      const pendingRequests = await ProfileChangeAuditLog.getUserPendingRequests(user_type, user_id);
      if (pendingRequests.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'You already have a pending profile update request. Please wait for admin approval.',
        });
      }

      let oldData = {};
      let changedFields = {};

      // Handle different table types
      if (tableName === 'physicians' || tableName === 'developer_mst') {
        // Main profile tables - get current data
        const [currentData] = await pool.execute(
          `SELECT * FROM ${tableName} WHERE id = ?`,
          [user_id]
        );

        if (!currentData || currentData.length === 0) {
          return res.status(404).json({
            success: false,
            message: 'User not found',
          });
        }

        oldData = currentData[0];
        
        // Get changed fields (exclude email and other system fields)
        const excludedFields = ['email', 'user_email', 'id', 'uuid', 'user_id', 'password_hash', 'user_password', 'rand_key', 'insert_date', 'created_on', 'updated_on', 'last_login', 'two_factor_secret', 'two_factor_recovery_codes'];
        changedFields = this.getChangedFields(oldData, updateData, excludedFields);
      } else if (tableName === 'physician_departments' || tableName === 'physician_categories' || 
                 tableName === 'physician_practice_settings' || tableName === 'physician_imaging_modalities' ||
                 tableName === 'physician_ai_experiences') {
        // Physician onboarding related tables
        if (tableName === 'physician_ai_experiences') {
          // Single record
          const [currentData] = await pool.execute(
            `SELECT * FROM ${tableName} WHERE physician_id = ?`,
            [user_id]
          );
          oldData = currentData[0] || {};
          changedFields = this.getChangedFields(oldData, updateData, ['id', 'physician_id', 'created_at', 'updated_at']);
        } else {
          // Array-based tables - fetch current array
          let query = '';
          if (tableName === 'physician_departments') {
            query = `SELECT * FROM ${tableName} WHERE physician_id = ? AND status = 1`;
          } else if (tableName === 'physician_categories') {
            query = `SELECT * FROM ${tableName} WHERE physician_id = ? AND status = 1`;
          } else if (tableName === 'physician_practice_settings') {
            query = `SELECT * FROM ${tableName} WHERE physician_id = ? AND status = 1`;
          } else if (tableName === 'physician_imaging_modalities') {
            query = `SELECT * FROM ${tableName} WHERE physician_id = ? AND status = 1`;
          }
          
          const [currentData] = await pool.execute(query, [user_id]);
          oldData = currentData || [];
          
          // For arrays, we mark the entire array as changed
          changedFields = {
            array_data: {
              old: oldData,
              new: updateData
            }
          };
        }
      } else {
        // Document tables (INSERT or UPDATE operation)
        if (operation_type === 'update' && record_id) {
          // UPDATE: Get existing record
          const [currentData] = await pool.execute(
            `SELECT * FROM ${tableName} WHERE id = ?`,
            [record_id]
          );

          if (!currentData || currentData.length === 0) {
            return res.status(404).json({
              success: false,
              message: 'Record not found',
            });
          }

          oldData = currentData[0];
          changedFields = this.getChangedFields(oldData, updateData, ['id', 'created_at', 'updated_at']);
        } else {
          // INSERT: No old data, all fields are new
          oldData = {};
          changedFields = {};
          for (const key in updateData) {
            changedFields[key] = { old: null, new: updateData[key] };
          }
        }
      }

      if (Object.keys(changedFields).length === 0) {
        return res.status(400).json({
          success: false,
          message: 'No changes detected',
        });
      }

      // Create audit log entry
      const logEntry = await ProfileChangeAuditLog.create({
        user_type,
        user_id,
        table_name: tableName,
        old_data: oldData,
        new_data: updateData,
        changed_fields,
        changed_by_user_type: user_type,
        changed_by_user_id: user_id,
        ip_address: req.ip || req.connection.remoteAddress,
        user_agent: req.get('user-agent'),
      });

      // Update has_pending_updates flag only for main profile tables
      if (tableName === 'physicians' || tableName === 'developer_mst') {
        await ProfileChangeAuditLog.updateHasPendingFlag(user_type, user_id, true);
      }

      res.status(201).json({
        success: true,
        message: 'Profile update request submitted for approval',
        data: {
          request_id: logEntry.id,
          log_uuid: logEntry.log_uuid,
          changed_fields,
          table_name: tableName,
          operation_type: operation_type || 'update',
        },
      });
    } catch (error) {
      next(error);
    }
  }


  /**
   * Get user's pending update requests
   */
  static async getPendingRequests(req, res, next) {
    try {
      const { userType, id } = req.user;
      // Convert userType to database enum value
      const user_type = userType === 'physician' ? 'P' : userType === 'developer' ? 'D' : userType;
      const user_id = id;

      const pendingRequests = await ProfileChangeAuditLog.getUserPendingRequests(user_type, user_id);

      // Enrich data with names and URLs
      const enrichedRequests = [];
      for (const request of pendingRequests) {
        const enrichedRequest = { ...request };

        // Parse JSON fields if they are strings
        const oldData = typeof request.old_data === 'string' ? JSON.parse(request.old_data) : request.old_data;
        const newData = typeof request.new_data === 'string' ? JSON.parse(request.new_data) : request.new_data;
        const changedFields = typeof request.changed_fields === 'string' ? JSON.parse(request.changed_fields) : request.changed_fields;

        enrichedRequest.old_data = await ProfileUpdateController.enrichAuditData(oldData, request.table_name);
        enrichedRequest.new_data = await ProfileUpdateController.enrichAuditData(newData, request.table_name);

        // Enrich changed_fields array_data for upload tables
        if (changedFields && changedFields.array_data) {
          const baseUrl = process.env.BASE_URL || 'http://localhost:3000';

          // Enrich old array data
          if (changedFields.array_data.old && Array.isArray(changedFields.array_data.old)) {
            const enrichedOldArray = [];
            for (const item of changedFields.array_data.old) {
              const enrichedItem = { ...item };
              if (item.url) {
                enrichedItem.upload_url = `${baseUrl}${item.url}`;
              }
              enrichedOldArray.push(enrichedItem);
            }
            changedFields.array_data.old = enrichedOldArray;
          }

          // Enrich new array data (for upload tables with upload_id)
          if (changedFields.array_data.new && Array.isArray(changedFields.array_data.new)) {
            const enrichedNewArray = [];
            for (const item of changedFields.array_data.new) {
              const enrichedItem = { ...item };
              if (item.upload_id) {
                const [upload] = await pool.execute(
                  'SELECT url FROM user_uploads WHERE id = ?',
                  [item.upload_id]
                );
                if (upload[0]) {
                  enrichedItem.upload_url = `${baseUrl}${upload[0].url}`;
                }
              }
              enrichedNewArray.push(enrichedItem);
            }
            changedFields.array_data.new = enrichedNewArray;
          }

          enrichedRequest.changed_fields = changedFields;
        }

        enrichedRequests.push(enrichedRequest);
      }

      res.status(200).json({
        success: true,
        data: enrichedRequests,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get user's change history
   */
  static async getChangeHistory(req, res, next) {
    try {
      const { userType, id } = req.user;
      // Convert userType to database enum value
      const user_type = userType === 'physician' ? 'P' : userType === 'developer' ? 'D' : userType;
      const user_id = id;
      const limit = parseInt(req.query.limit) || 20;

      const history = await ProfileChangeAuditLog.getUserHistory(user_type, user_id, limit);

      // Enrich data with names and URLs
      const enrichedHistory = [];
      for (const request of history) {
        const enrichedRequest = { ...request };

        // Parse JSON fields if they are strings
        const oldData = typeof request.old_data === 'string' ? JSON.parse(request.old_data) : request.old_data;
        const newData = typeof request.new_data === 'string' ? JSON.parse(request.new_data) : request.new_data;
        const changedFields = typeof request.changed_fields === 'string' ? JSON.parse(request.changed_fields) : request.changed_fields;

        enrichedRequest.old_data = await ProfileUpdateController.enrichAuditData(oldData, request.table_name);
        enrichedRequest.new_data = await ProfileUpdateController.enrichAuditData(newData, request.table_name);

        // Enrich changed_fields array_data for upload tables
        if (changedFields && changedFields.array_data) {
          const baseUrl = process.env.BASE_URL || 'http://localhost:3000';

          // Enrich old array data
          if (changedFields.array_data.old && Array.isArray(changedFields.array_data.old)) {
            const enrichedOldArray = [];
            for (const item of changedFields.array_data.old) {
              const enrichedItem = { ...item };
              if (item.url) {
                enrichedItem.upload_url = `${baseUrl}${item.url}`;
              }
              enrichedOldArray.push(enrichedItem);
            }
            changedFields.array_data.old = enrichedOldArray;
          }

          // Enrich new array data (for upload tables with upload_id)
          if (changedFields.array_data.new && Array.isArray(changedFields.array_data.new)) {
            const enrichedNewArray = [];
            for (const item of changedFields.array_data.new) {
              const enrichedItem = { ...item };
              if (item.upload_id) {
                const [upload] = await pool.execute(
                  'SELECT url FROM user_uploads WHERE id = ?',
                  [item.upload_id]
                );
                if (upload[0]) {
                  enrichedItem.upload_url = `${baseUrl}${upload[0].url}`;
                }
              }
              enrichedNewArray.push(enrichedItem);
            }
            changedFields.array_data.new = enrichedNewArray;
          }

          enrichedRequest.changed_fields = changedFields;
        }

        enrichedHistory.push(enrichedRequest);
      }

      res.status(200).json({
        success: true,
        data: enrichedHistory,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Test endpoint to verify the route is working
   */
  static async getTestResponse(req, res, next) {
    try {
      res.status(200).json({
        success: true,
        message: 'Test endpoint is working',
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Cancel a pending update request
   */
  static async cancelRequest(req, res, next) {
    try {
      const { userType, id } = req.user;
      const user_type = userType === 'physician' ? 'P' : userType === 'developer' ? 'D' : userType;
      const user_id = id;
      const { id: requestId } = req.params;

      // Get the request before cancelling to check table_name
      const request = await ProfileChangeAuditLog.findById(requestId);

      if (!request) {
        return res.status(404).json({
          success: false,
          message: 'Request not found',
        });
      }

      const cancelled = await ProfileChangeAuditLog.cancelRequest(requestId, user_type, user_id);

      if (!cancelled) {
        return res.status(404).json({
          success: false,
          message: 'Request not found or cannot be cancelled',
        });
      }

      // For document upload requests, ensure old uploads remain active
      if (request.table_name.startsWith('user_uploads_')) {
        const oldData = typeof request.old_data === 'string' ? JSON.parse(request.old_data) : request.old_data;
        
        // Set old uploads status back to 1 (keep them active)
        if (Array.isArray(oldData) && oldData.length > 0) {
          for (const oldUpload of oldData) {
            if (oldUpload.id) {
              await pool.execute(
                'UPDATE user_uploads SET status = 1 WHERE id = ?',
                [oldUpload.id]
              );
            }
          }
        } else if (oldData && oldData.id) {
          await pool.execute(
            'UPDATE user_uploads SET status = 1 WHERE id = ?',
            [oldData.id]
          );
        }
      }

      // Update has_pending_updates flag - check if any pending requests remain
      const remainingPending = await ProfileChangeAuditLog.getUserPendingRequests(user_type, user_id);
      if (remainingPending.length === 0) {
        await ProfileChangeAuditLog.updateHasPendingFlag(user_type, user_id, false);
      }

      res.status(200).json({
        success: true,
        message: 'Request cancelled successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Apply approved changes to the actual table
   */
  static async applyApprovedChanges(logEntry) {
    const { table_name, user_id, new_data, old_data } = logEntry;
    
    // Check if this is a main profile table or a document table
    if (table_name === 'physicians' || table_name === 'developer_mst') {
      // Main profile tables - UPDATE operation
      const fields = [];
      const values = [];

      for (const [key, value] of Object.entries(new_data)) {
        // Skip fields that shouldn't be updated
        if (['id', 'uuid', 'user_id', 'email', 'user_email', 'password_hash', 'user_password', 'rand_key', 'insert_date', 'created_on', 'updated_on', 'last_login', 'two_factor_secret', 'two_factor_recovery_codes'].includes(key)) {
          continue;
        }
        
        fields.push(`${key} = ?`);
        values.push(value);
      }

      if (fields.length === 0) return;

      values.push(user_id);
      const query = `UPDATE ${table_name} SET ${fields.join(', ')} WHERE id = ?`;
      await pool.execute(query, values);
    } else if (table_name === 'physician_departments' || table_name === 'physician_categories' || 
               table_name === 'physician_practice_settings' || table_name === 'physician_imaging_modalities' ||
               table_name === 'physician_ai_experiences' || table_name === 'physician_medical_licenses' ||
               table_name === 'developer_organizations' || table_name === 'developer_representatives' || table_name === 'developer_billing') {
      // Physician and Developer onboarding related tables - Handle array data
      if (table_name === 'physician_ai_experiences') {
        // Single record update/insert for AI experience
        const excludedFields = ['id', 'created_at', 'updated_at'];

        // Check if a record exists in the database for this physician
        const [existingRecord] = await pool.execute(
          `SELECT * FROM ${table_name} WHERE physician_id = ?`,
          [user_id]
        );

        if (existingRecord && existingRecord.length > 0) {
          // UPDATE existing AI experience
          const fields = [];
          const values = [];

          for (const [key, value] of Object.entries(new_data)) {
            if (excludedFields.includes(key)) continue;
            fields.push(`${key} = ?`);
            values.push(value);
          }

          if (fields.length === 0) return;

          values.push(existingRecord[0].id);
          const query = `UPDATE ${table_name} SET ${fields.join(', ')} WHERE id = ?`;
          await pool.execute(query, values);
        } else {
          // INSERT new AI experience
          const fields = [];
          const values = [];
          const placeholders = [];
          const { getCurrentTimestampString } = (await import('../../../utils/timestamp.js'));
          const now = getCurrentTimestampString();

          new_data.physician_id = user_id;
          new_data.created_at = now;

          for (const [key, value] of Object.entries(new_data)) {
            if (excludedFields.includes(key)) continue;
            fields.push(key);
            values.push(value);
            placeholders.push('?');
          }

          if (fields.length === 0) return;

          const query = `INSERT INTO ${table_name} (${fields.join(', ')}) VALUES (${placeholders.join(', ')})`;
          await pool.execute(query, values);
        }
      } else if (table_name === 'developer_organizations' || table_name === 'developer_representatives' || table_name === 'developer_billing') {
        // Developer tables - UPDATE single record per developer
        const excludedFields = ['id', 'created_at', 'updated_at', 'developer_id'];
        
        const [currentData] = await pool.execute(
          `SELECT * FROM ${table_name} WHERE developer_id = ?`,
          [user_id]
        );
        const oldData = currentData[0] || {};

        const fields = [];
        const values = [];
        const { getCurrentTimestampString } = (await import('../../../utils/timestamp.js'));
        const now = getCurrentTimestampString();

        for (const [key, value] of Object.entries(new_data)) {
          if (excludedFields.includes(key)) continue;
          fields.push(`${key} = ?`);
          values.push(value);
        }

        if (fields.length === 0) return;

        values.push(now); // updated_at
        values.push(user_id);

        const query = `UPDATE ${table_name} SET ${fields.join(', ')}, updated_at = ? WHERE developer_id = ?`;
        await pool.execute(query, values);
      } else {
        // Array-based tables (departments, categories, practice_settings, imaging_modalities, medical_licenses)
        // Delete existing records and insert new ones
        const physician_id = user_id;
        
        // Delete existing records
        let deleteQuery = '';
        if (table_name === 'physician_departments') {
          deleteQuery = 'DELETE FROM physician_departments WHERE physician_id = ?';
        } else if (table_name === 'physician_categories') {
          deleteQuery = 'DELETE FROM physician_categories WHERE physician_id = ?';
        } else if (table_name === 'physician_practice_settings') {
          deleteQuery = 'DELETE FROM physician_practice_settings WHERE physician_id = ?';
        } else if (table_name === 'physician_imaging_modalities') {
          deleteQuery = 'DELETE FROM physician_imaging_modalities WHERE physician_id = ?';
        } else if (table_name === 'physician_medical_licenses') {
          deleteQuery = 'DELETE FROM physician_medical_licenses WHERE physician_id = ?';
        }
        
        await pool.execute(deleteQuery, [physician_id]);

        // Insert new records from array
        if (Array.isArray(new_data) && new_data.length > 0) {
          const { getCurrentTimestampString } = (await import('../../../utils/timestamp.js'));
          const now = getCurrentTimestampString();
          
          for (const item of new_data) {
            const fields = [];
            const values = [];
            const placeholders = [];

            // Add physician_id
            fields.push('physician_id');
            values.push(physician_id);
            placeholders.push('?');

            // Add created_at
            fields.push('created_at');
            values.push(now);
            placeholders.push('?');

            for (const [key, value] of Object.entries(item)) {
              if (['id', 'created_at', 'updated_at'].includes(key)) continue;
              fields.push(key);
              values.push(value);
              placeholders.push('?');
            }

            if (fields.length > 2) { // More than just physician_id and created_at
              const query = `INSERT INTO ${table_name} (${fields.join(', ')}) VALUES (${placeholders.join(', ')})`;
              await pool.execute(query, values);
            }
          }
        }
      }
    } else if (table_name.startsWith('user_uploads_')) {
      // Upload document updates - Handle document verification
      const { getCurrentTimestampString } = (await import('../../../utils/timestamp.js'));
      const now = getCurrentTimestampString();
      const adminId = logEntry.reviewed_by || 0;

      // Parse old_data if it's a string
      const parsedOldData = typeof old_data === 'string' ? JSON.parse(old_data) : old_data;
      const parsedNewData = typeof new_data === 'string' ? JSON.parse(new_data) : new_data;

      // LOGGING: Log old and new data IDs
      console.log('=== UPLOAD APPROVAL LOGGING ===');
      console.log('Table:', table_name);
      console.log('User ID:', user_id);
      console.log('Admin ID:', adminId);

      // Extract old upload IDs for logging
      const oldUploadIds = [];
      if (Array.isArray(parsedOldData)) {
        for (const oldUpload of parsedOldData) {
          if (oldUpload.id) {
            oldUploadIds.push(oldUpload.id);
          }
        }
      } else if (parsedOldData && parsedOldData.id) {
        oldUploadIds.push(parsedOldData.id);
      }
      console.log('OLD Upload IDs (from DB):', oldUploadIds);

      // Extract new upload IDs
      const newUploadIds = new Set();
      if (Array.isArray(parsedNewData)) {
        for (const newUpload of parsedNewData) {
          if (newUpload.upload_id) {
            newUploadIds.add(newUpload.upload_id);
          }
        }
      } else if (parsedNewData && parsedNewData.upload_id) {
        newUploadIds.add(parsedNewData.upload_id);
      }
      console.log('NEW Upload IDs (from request):', Array.from(newUploadIds));

      // Set old uploads status to 0 (but skip uploads that are in new_data)
      const deactivatedIds = [];
      if (Array.isArray(parsedOldData) && parsedOldData.length > 0) {
        for (const oldUpload of parsedOldData) {
          if (oldUpload.id && !newUploadIds.has(oldUpload.id)) {
            console.log(`Deactivating old upload ID: ${oldUpload.id}`);
            await pool.execute(
              'UPDATE user_uploads SET status = 0 WHERE id = ?',
              [oldUpload.id]
            );
            deactivatedIds.push(oldUpload.id);
          }
        }
      } else if (parsedOldData && parsedOldData.id && !newUploadIds.has(parsedOldData.id)) {
        console.log(`Deactivating old upload ID: ${parsedOldData.id}`);
        await pool.execute(
          'UPDATE user_uploads SET status = 0 WHERE id = ?',
          [parsedOldData.id]
        );
        deactivatedIds.push(parsedOldData.id);
      }
      console.log('Deactivated Upload IDs:', deactivatedIds);

      // Set new uploads is_verified = 1, verified_at, verified_by
      const verifiedIds = [];
      if (Array.isArray(parsedNewData) && parsedNewData.length > 0) {
        for (const newUpload of parsedNewData) {
          if (newUpload.upload_id) {
            console.log(`Verifying new upload ID: ${newUpload.upload_id}`);
            await pool.execute(
              `UPDATE user_uploads
               SET is_verified = 1, verified_at = ?, verified_by = ?, status = 1
               WHERE id = ?`,
              [now, adminId, newUpload.upload_id]
            );
            verifiedIds.push(newUpload.upload_id);
          }
        }
      } else if (parsedNewData && parsedNewData.upload_id) {
        console.log(`Verifying new upload ID: ${parsedNewData.upload_id}`);
        await pool.execute(
          `UPDATE user_uploads
           SET is_verified = 1, verified_at = ?, verified_by = ?, status = 1
           WHERE id = ?`,
          [now, adminId, parsedNewData.upload_id]
        );
        verifiedIds.push(parsedNewData.upload_id);
      }
      console.log('Verified Upload IDs:', verifiedIds);
      console.log('=== END UPLOAD APPROVAL LOGGING ===');
      return;
    } else {
      // Document tables - Handle INSERT or UPDATE
      const excludedFields = ['id', 'created_at', 'updated_at'];
      
      // Check if old_data has an id (UPDATE operation)
      if (old_data && old_data.id) {
        // UPDATE operation
        const fields = [];
        const values = [];

        for (const [key, value] of Object.entries(new_data)) {
          if (excludedFields.includes(key)) continue;
          
          fields.push(`${key} = ?`);
          values.push(value);
        }

        if (fields.length === 0) return;

        values.push(old_data.id);
        const query = `UPDATE ${table_name} SET ${fields.join(', ')} WHERE id = ?`;
        await pool.execute(query, values);
      } else {
        // INSERT operation - ensure user_id is included
        const fields = [];
        const values = [];
        const placeholders = [];
        const { getCurrentTimestampString } = (await import('../../../utils/timestamp.js'));
        const now = getCurrentTimestampString();

        // Add user_id/physician_id/developer_id based on table
        if (table_name.includes('physician')) {
          if (!new_data.physician_id) {
            new_data.physician_id = user_id;
          }
        } else if (table_name.includes('developer')) {
          if (!new_data.developer_id) {
            new_data.developer_id = user_id;
          }
        }

        // Add created_at
        new_data.created_at = now;

        // Add updated_at only for tables that have it (check based on table name)
        if (table_name === 'developer_billing' || table_name === 'developer_agreements' || 
            table_name === 'developer_organizations' || table_name === 'developer_representatives') {
          new_data.updated_at = now;
        }

        for (const [key, value] of Object.entries(new_data)) {
          if (excludedFields.includes(key)) continue;
          
          fields.push(key);
          values.push(value);
          placeholders.push('?');
        }

        if (fields.length === 0) return;

        const query = `INSERT INTO ${table_name} (${fields.join(', ')}) VALUES (${placeholders.join(', ')})`;
        await pool.execute(query, values);
      }
    }
  }

  /**
   * Admin: Get all pending requests
   */
  static async adminGetPendingRequests(req, res, next) {
    try {
      const limit = parseInt(req.query.limit) || 50;
      const offset = parseInt(req.query.offset) || 0;

      const pendingRequests = await ProfileChangeAuditLog.getPendingRequests(limit, offset);

      // Enrich data with names and URLs
      const enrichedRequests = [];
      for (const request of pendingRequests) {
        const enrichedRequest = { ...request };

        // Parse JSON fields if they are strings
        const oldData = typeof request.old_data === 'string' ? JSON.parse(request.old_data) : request.old_data;
        const newData = typeof request.new_data === 'string' ? JSON.parse(request.new_data) : request.new_data;
        const changedFields = typeof request.changed_fields === 'string' ? JSON.parse(request.changed_fields) : request.changed_fields;

        enrichedRequest.old_data = await ProfileUpdateController.enrichAuditData(oldData, request.table_name);
        enrichedRequest.new_data = await ProfileUpdateController.enrichAuditData(newData, request.table_name);

        // Enrich changed_fields array_data for upload tables
        if (changedFields && changedFields.array_data) {
          const baseUrl = process.env.BASE_URL || 'http://localhost:3000';

          // Enrich old array data
          if (changedFields.array_data.old && Array.isArray(changedFields.array_data.old)) {
            const enrichedOldArray = [];
            for (const item of changedFields.array_data.old) {
              const enrichedItem = { ...item };
              if (item.url) {
                enrichedItem.upload_url = `${baseUrl}${item.url}`;
              }
              enrichedOldArray.push(enrichedItem);
            }
            changedFields.array_data.old = enrichedOldArray;
          }

          // Enrich new array data (for upload tables with upload_id)
          if (changedFields.array_data.new && Array.isArray(changedFields.array_data.new)) {
            const enrichedNewArray = [];
            for (const item of changedFields.array_data.new) {
              const enrichedItem = { ...item };
              if (item.upload_id) {
                const [upload] = await pool.execute(
                  'SELECT url FROM user_uploads WHERE id = ?',
                  [item.upload_id]
                );
                if (upload[0]) {
                  enrichedItem.upload_url = `${baseUrl}${upload[0].url}`;
                }
              }
              enrichedNewArray.push(enrichedItem);
            }
            changedFields.array_data.new = enrichedNewArray;
          }

          enrichedRequest.changed_fields = changedFields;
        }

        enrichedRequests.push(enrichedRequest);
      }

      res.status(200).json({
        success: true,
        data: enrichedRequests,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Admin: Get request details
   */
  static async adminGetRequestDetails(req, res, next) {
    try {
      const { id } = req.params;

      const request = await ProfileChangeAuditLog.findById(id);

      if (!request) {
        return res.status(404).json({
          success: false,
          message: 'Request not found',
        });
      }

      // Parse JSON fields
      const oldData = typeof request.old_data === 'string' ? JSON.parse(request.old_data) : request.old_data;
      const newData = typeof request.new_data === 'string' ? JSON.parse(request.new_data) : request.new_data;
      const changedFields = typeof request.changed_fields === 'string' ? JSON.parse(request.changed_fields) : request.changed_fields;

      // Enrich data with names and URLs
      request.old_data = await ProfileUpdateController.enrichAuditData(oldData, request.table_name);
      request.new_data = await ProfileUpdateController.enrichAuditData(newData, request.table_name);

      // Enrich changed_fields array_data for upload tables
      if (changedFields && changedFields.array_data) {
        const baseUrl = process.env.BASE_URL || 'http://localhost:3000';

        // Enrich old array data
        if (changedFields.array_data.old && Array.isArray(changedFields.array_data.old)) {
          const enrichedOldArray = [];
          for (const item of changedFields.array_data.old) {
            const enrichedItem = { ...item };
            if (item.url) {
              enrichedItem.upload_url = `${baseUrl}${item.url}`;
            }
            enrichedOldArray.push(enrichedItem);
          }
          changedFields.array_data.old = enrichedOldArray;
        }

        // Enrich new array data (for upload tables with upload_id)
        if (changedFields.array_data.new && Array.isArray(changedFields.array_data.new)) {
          const enrichedNewArray = [];
          for (const item of changedFields.array_data.new) {
            const enrichedItem = { ...item };
            if (item.upload_id) {
              const [upload] = await pool.execute(
                'SELECT url FROM user_uploads WHERE id = ?',
                [item.upload_id]
              );
              if (upload[0]) {
                enrichedItem.upload_url = `${baseUrl}${upload[0].url}`;
              }
            }
            enrichedNewArray.push(enrichedItem);
          }
          changedFields.array_data.new = enrichedNewArray;
        }

        request.changed_fields = changedFields;
      }

      res.status(200).json({
        success: true,
        data: request,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Admin: Approve a request
   */
  static async adminApproveRequest(req, res, next) {
    try {
      const { id } = req.params;
      const { admin_notes } = req.body;
      const adminId = req.user.id;

      const request = await ProfileChangeAuditLog.findById(id);

      if (!request) {
        return res.status(404).json({
          success: false,
          message: 'Request not found',
        });
      }

      if (request.request_status !== 'pending') {
        return res.status(400).json({
          success: false,
          message: 'Request is not in pending status',
        });
      }

      // Parse JSON fields if they are strings
      request.old_data = typeof request.old_data === 'string' ? JSON.parse(request.old_data) : request.old_data;
      request.new_data = typeof request.new_data === 'string' ? JSON.parse(request.new_data) : request.new_data;
      request.changed_fields = typeof request.changed_fields === 'string' ? JSON.parse(request.changed_fields) : request.changed_fields;

      // Add adminId to request for document verification
      request.reviewed_by = adminId;

      // Apply the changes to the actual table
      await ProfileUpdateController.applyApprovedChanges(request);

      // Update the audit log
      await ProfileChangeAuditLog.updateStatus(id, {
        request_status: 'approved',
        reviewed_by: adminId,
        admin_notes,
      });

      // Update has_pending_updates flag - check if any pending requests remain
      const remainingPending = await ProfileChangeAuditLog.getUserPendingRequests(request.user_type, request.user_id);
      if (remainingPending.length === 0) {
        await ProfileChangeAuditLog.updateHasPendingFlag(request.user_type, request.user_id, false);
      }

      res.status(200).json({
        success: true,
        message: 'Request approved and changes applied successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Admin: Reject a request
   */
  static async adminRejectRequest(req, res, next) {
    try {
      const { id } = req.params;
      const { reason_for_rejection, admin_notes } = req.body;
      const adminId = req.user.id;

      const request = await ProfileChangeAuditLog.findById(id);

      if (!request) {
        return res.status(404).json({
          success: false,
          message: 'Request not found',
        });
      }

      if (request.request_status !== 'pending') {
        return res.status(400).json({
          success: false,
          message: 'Request is not in pending status',
        });
      }

      // For document upload requests, ensure old uploads remain active
      if (request.table_name.startsWith('user_uploads_')) {
        const oldData = typeof request.old_data === 'string' ? JSON.parse(request.old_data) : request.old_data;
        
        // Set old uploads status back to 1 (keep them active)
        if (Array.isArray(oldData) && oldData.length > 0) {
          for (const oldUpload of oldData) {
            if (oldUpload.id) {
              await pool.execute(
                'UPDATE user_uploads SET status = 1 WHERE id = ?',
                [oldUpload.id]
              );
            }
          }
        } else if (oldData && oldData.id) {
          await pool.execute(
            'UPDATE user_uploads SET status = 1 WHERE id = ?',
            [oldData.id]
          );
        }
      }

      // Update the audit log
      await ProfileChangeAuditLog.updateStatus(id, {
        request_status: 'rejected',
        reviewed_by: adminId,
        admin_notes,
        reason_for_rejection,
      });

      // Update has_pending_updates flag - check if any pending requests remain
      const remainingPending = await ProfileChangeAuditLog.getUserPendingRequests(request.user_type, request.user_id);
      if (remainingPending.length === 0) {
        await ProfileChangeAuditLog.updateHasPendingFlag(request.user_type, request.user_id, false);
      }

      res.status(200).json({
        success: true,
        message: 'Request rejected successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Admin: Get statistics
   */
  static async adminGetStatistics(req, res, next) {
    try {
      const stats = await ProfileChangeAuditLog.getStatistics();

      res.status(200).json({
        success: true,
        data: stats,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Admin: Get user-specific statistics (pending, approved, rejected counts)
   */
  static async adminGetUserStatistics(req, res, next) {
    try {
      const { userType, userId } = req.params;

      // Convert userType to database enum value
      const user_type = userType === 'physician' ? 'P' : userType === 'developer' ? 'D' : userType;

      const stats = await ProfileChangeAuditLog.getUserStatistics(user_type, userId);

      // Also get user's requests with details
      const userRequests = await ProfileChangeAuditLog.getUserHistory(user_type, userId, 100);

      // Enrich data with names and URLs
      const enrichedRequests = [];
      for (const request of userRequests) {
        const enrichedRequest = { ...request };

        // Parse JSON fields if they are strings
        const oldData = typeof request.old_data === 'string' ? JSON.parse(request.old_data) : request.old_data;
        const newData = typeof request.new_data === 'string' ? JSON.parse(request.new_data) : request.new_data;
        const changedFields = typeof request.changed_fields === 'string' ? JSON.parse(request.changed_fields) : request.changed_fields;

        enrichedRequest.old_data = await ProfileUpdateController.enrichAuditData(oldData, request.table_name);
        enrichedRequest.new_data = await ProfileUpdateController.enrichAuditData(newData, request.table_name);

        // Enrich changed_fields array_data for upload tables
        if (changedFields && changedFields.array_data) {
          const baseUrl = process.env.BASE_URL || 'http://localhost:3000';

          // Enrich old array data
          if (changedFields.array_data.old && Array.isArray(changedFields.array_data.old)) {
            const enrichedOldArray = [];
            for (const item of changedFields.array_data.old) {
              const enrichedItem = { ...item };
              if (item.url) {
                enrichedItem.upload_url = `${baseUrl}${item.url}`;
              }
              enrichedOldArray.push(enrichedItem);
            }
            changedFields.array_data.old = enrichedOldArray;
          }

          // Enrich new array data (for upload tables with upload_id)
          if (changedFields.array_data.new && Array.isArray(changedFields.array_data.new)) {
            const enrichedNewArray = [];
            for (const item of changedFields.array_data.new) {
              const enrichedItem = { ...item };
              if (item.upload_id) {
                const [upload] = await pool.execute(
                  'SELECT url FROM user_uploads WHERE id = ?',
                  [item.upload_id]
                );
                if (upload[0]) {
                  enrichedItem.upload_url = `${baseUrl}${upload[0].url}`;
                }
              }
              enrichedNewArray.push(enrichedItem);
            }
            changedFields.array_data.new = enrichedNewArray;
          }

          enrichedRequest.changed_fields = changedFields;
        }

        enrichedRequests.push(enrichedRequest);
      }

      res.status(200).json({
        success: true,
        data: {
          statistics: stats,
          requests: enrichedRequests,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Submit document update request (specifically for documents)
   */
  static async submitDocumentUpdateRequest(req, res, next) {
    try {
      const { userType, id } = req.user;
      const user_type = userType === 'physician' ? 'P' : userType === 'developer' ? 'D' : userType;
      const user_id = id;
      
      const { table_name, operation_type = 'update', record_id = null, data, ...documentData } = req.body;

      // Use data if provided, otherwise use documentData
      let new_data = data || documentData;

      // Validate table_name for documents and onboarding tables
      const allowedTables = user_type === 'P' 
        ? ['physician_medical_licenses', 'physician_compliance_documents', 'physician_departments', 
           'physician_categories', 'physician_practice_settings', 'physician_imaging_modalities', 'physician_ai_experiences',
           'user_uploads_medical_license', 'user_uploads_board_certification', 'user_uploads_identity_document', 'user_uploads_selfie']
        : ['developer_agreements', 'developer_organizations', 'developer_representatives', 'developer_billing'];

      if (!allowedTables.includes(table_name)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid table name for document update',
        });
      }

      // Check if user already has pending updates for this table
      const pendingRequests = await ProfileChangeAuditLog.getUserPendingRequests(user_type, user_id);
      if (pendingRequests.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'You already have a pending update request. Please wait for admin approval.',
        });
      }

      let oldData = {};
      let changedFields = {};

      // Handle array-based tables differently
      if (table_name === 'physician_departments' || table_name === 'physician_categories' || 
          table_name === 'physician_practice_settings' || table_name === 'physician_imaging_modalities' ||
          table_name === 'physician_medical_licenses') {
        // Array-based tables
        let query = '';
        if (table_name === 'physician_departments') {
          query = `SELECT * FROM ${table_name} WHERE physician_id = ? AND status = 1`;
        } else if (table_name === 'physician_categories') {
          query = `SELECT * FROM ${table_name} WHERE physician_id = ? AND status = 1`;
        } else if (table_name === 'physician_practice_settings') {
          query = `SELECT * FROM ${table_name} WHERE physician_id = ? AND status = 1`;
        } else if (table_name === 'physician_imaging_modalities') {
          query = `SELECT * FROM ${table_name} WHERE physician_id = ? AND status = 1`;
        } else if (table_name === 'physician_medical_licenses') {
          query = `SELECT * FROM ${table_name} WHERE physician_id = ? AND status = 1`;
        }
        
        const [currentData] = await pool.execute(query, [user_id]);
        oldData = currentData || [];
        
        // For arrays, we mark the entire array as changed
        changedFields = {
          array_data: {
            old: oldData,
            new: new_data
          }
        };
      } else if (table_name === 'physician_ai_experiences') {
        // Single record table
        const [currentData] = await pool.execute(
          `SELECT * FROM ${table_name} WHERE physician_id = ?`,
          [user_id]
        );
        oldData = currentData[0] || {};
        changedFields = this.getChangedFields(oldData, new_data, ['id', 'physician_id', 'created_at', 'updated_at']);
      } else if (table_name.startsWith('user_uploads_')) {
        // Upload tracking tables - no old data needed
        oldData = [];
        changedFields = {
          array_data: {
            old: [],
            new: new_data
          }
        };
      } else if (operation_type === 'update' && record_id) {
        // UPDATE: Get existing record
        const [currentData] = await pool.execute(
          `SELECT * FROM ${table_name} WHERE id = ?`,
          [record_id]
        );

        if (!currentData || currentData.length === 0) {
          return res.status(404).json({
            success: false,
            message: 'Document record not found',
          });
        }

        oldData = currentData[0];
        changedFields = this.getChangedFields(oldData, new_data, ['id', 'created_at', 'updated_at']);
      } else {
        // INSERT: No old data
        oldData = {};
        changedFields = {};
        for (const key in new_data) {
          changedFields[key] = { old: null, new: new_data[key] };
        }
      }

      if (Object.keys(changedFields).length === 0) {
        return res.status(400).json({
          success: false,
          message: 'No changes detected',
        });
      }

      // Create audit log entry
      const logEntry = await ProfileChangeAuditLog.create({
        user_type,
        user_id,
        table_name,
        old_data: oldData,
        new_data: new_data,
        changed_fields,
        changed_by_user_type: user_type,
        changed_by_user_id: user_id,
        ip_address: req.ip || req.connection.remoteAddress,
        user_agent: req.get('user-agent'),
      });

      res.status(201).json({
        success: true,
        message: 'Document update request submitted for approval',
        data: {
          request_id: logEntry.id,
          log_uuid: logEntry.log_uuid,
          changed_fields,
          table_name,
          operation_type,
        },
      });
    } catch (error) {
      next(error);
    }
  }
}

export default ProfileUpdateController;
