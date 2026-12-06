import axios from 'axios';
import https from 'https';
import crypto from 'crypto';

class KasmUserService {
  static client = null;

  static init() {
    const baseUrl = process.env.KASM_URL.replace(/\/$/, '');

    console.log('Kasm User Service initializing with URL:', baseUrl);

    this.client = axios.create({
      baseURL: baseUrl,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
      },
      httpsAgent: process.env.NODE_ENV === 'development' ? new https.Agent({
        rejectUnauthorized: false
      }) : undefined,
    });
  }

  static getAuthData() {
    const authData = {
      api_key: process.env.KASM_API_KEY,
      api_key_secret: process.env.KASM_API_KEY_SECRET,
    };

    console.log('Kasm Auth Data:', {
      api_key: authData.api_key ? '***SET***' : 'NOT SET',
      api_key_secret: authData.api_key_secret ? '***SET***' : 'NOT SET',
    });

    return authData;
  }

  static async callKasmApi(endpoint, payload = {}) {
    if (!this.client) {
      this.init();
    }

    try {
      const fullPayload = {
        ...this.getAuthData(),
        ...payload,
      };

      console.log(`Calling Kasm API: POST /api/public/${endpoint}`);
      console.log('Payload:', JSON.stringify(fullPayload, null, 2));

      const response = await this.client.post(`/api/public/${endpoint}`, fullPayload);

      console.log('Kasm API Response:', response.data);

      const data = response.data;
      if (response.data.error_message) {
        throw new Error(data.error_message || `Kasm API error on ${endpoint}`);
      }
      return data;
    } catch (error) {
      console.error('Kasm API Error:', error.response?.data || error.message);
      console.error('Full error details:', {
        status: error.response?.status,
        statusText: error.response?.statusText,
        data: error.response?.data,
        message: error.message
      });
      throw new Error(
        error.response?.data?.error_message ||
          error.response?.data?.message ||
          `Failed to call Kasm API ${endpoint}: ${error.message}`
      );
    }
  }

  /**
   * Generate a strong random password for Kasm user
   */
  static generateKasmPassword() {
    const password = crypto.randomBytes(12).toString('hex') + 'A1!';
    return password;
  }

  /**
   * 1. CREATE USER IN KASM
   */
  static async createKasmUser({ username, firstName, lastName, password }) {
    const data = await this.callKasmApi('create_user', {
      target_user: {
        username,
        first_name: firstName,
        last_name: lastName,
        password,
        locked: false,
        disabled: false,
      },
    });
    // Returns { user: { user_id: "uuid-here", username: "..." } }
    return data.user;
  }

  /**
   * 2. GET ALL KASM USERS (For sync check)
   */
  static async getKasmUsers() {
    const data = await this.callKasmApi('get_users');
    return data.users;
  }

  /**
   * 3. GET SINGLE KASM USER BY USER ID
   */
  static async getKasmUser(kasmUserId) {
    const data = await this.callKasmApi('get_user', {
      target_user: { user_id: kasmUserId },
    });
    return data.user;
  }

  /**
   * 4. UPDATE USER IN KASM (Lock/Disable or update name/password)
   */
  static async updateKasmUser({ kasmUserId, username, firstName, lastName, disabled, password }) {
    const targetUser = { user_id: kasmUserId };
    if (username !== undefined) targetUser.username = username;
    if (firstName !== undefined) targetUser.first_name = firstName;
    if (lastName !== undefined) targetUser.last_name = lastName;
    if (disabled !== undefined) targetUser.disabled = disabled;
    if (password !== undefined) targetUser.password = password;

    const data = await this.callKasmApi('update_user', { target_user: targetUser });
    return data.user;
  }

  /**
   * 5. DELETE USER FROM KASM
   */
  static async deleteKasmUser(kasmUserId) {
    return await this.callKasmApi('delete_user', {
      target_user: { user_id: kasmUserId },
    });
  }

  /**
   * 6. CHECK IF KASM USER EXISTS BY USERNAME
   */
  static async findKasmUserByUsername(username) {
    try {
      // Try to get user directly by username
      const data = await this.callKasmApi('get_user', {
        target_user: { username: username },
      });
      return data.user;
    } catch (error) {
      // If user not found, return null
      if (error.message.includes('not found') || error.message.includes('Invalid')) {
        return null;
      }
      console.error('Error finding Kasm user by username:', error.message);
      return null;
    }
  }
}

export default KasmUserService;
