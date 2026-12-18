# Kasm Proxy Token System - Implementation Summary

## Overview
Implemented a secure proxy token system for Kasm workspace access with IP and user-agent binding to prevent URL sharing.

## Files Created/Modified

### New Files Created:
1. **services/physicians/services/KasmProxyService.js**
   - Token generation (32-character random token)
   - Session token storage in Redis with TTL
   - Token validation with IP + user-agent binding
   - Token revocation (single token or all physician tokens)
   - Uses existing Redis connection (no new setup needed)

2. **services/shared/controllers/KasmProxyController.js**
   - Public proxy endpoint (`GET /api/proxy/kasm?token=...`)
   - Validates token, IP, user-agent
   - Re-validates physician/project authorization on every request
   - Logs access/denial to WorkspaceAccessLog
   - Redirects to Kasm URL with HTTP 302

3. **services/shared/routes/kasmProxyRoutes.js**
   - Proxy route configuration

### Files Modified:
1. **services/physicians/controllers/physicianController.js**
   - Added `generateWorkspaceToken` method
   - Validates physician approval and project access
   - Generates session token with expiry at `physician_access_expiry`
   - Returns token and proxy URL

2. **services/physicians/routes/physicianRoutes.js**
   - Added `POST /api/physicians/projects/:project_id/workspace-token` route

3. **server.js**
   - Imported and mounted `kasmProxyRoutes`
   - Mounted at `/api` prefix for `GET /api/proxy/kasm`

4. **API_ENDPOINTS_POSTMAN.md**
   - Updated summary (20 total new endpoints)
   - Added workspace token endpoint documentation
   - Added proxy endpoint documentation

5. **MODULES_COMPLETED.txt**
   - Added workspace token generation to Physician section
   - Added Kasm proxy endpoint to Shared section

## Architecture

### Flow:
1. **Physician requests token:**
   ```
   POST /api/physicians/projects/:project_id/workspace-token
   → Returns: { token, proxy_url, expires_at }
   ```

2. **Frontend loads iframe:**
   ```javascript
   iframe.src = proxy_url; // https://api.clinixium.ai/api/proxy/kasm?token=abc123xyz
   ```

3. **Browser loads proxy URL:**
   ```
   GET /api/proxy/kasm?token=abc123xyz
   ```

4. **Proxy validates:**
   - Token exists in Redis
   - IP matches stored IP
   - User-agent matches stored user-agent
   - Token not expired
   - Physician still approved for project
   - Physician account still active
   - Project still published
   - Date/time windows valid

5. **Proxy redirects:**
   ```
   HTTP 302 → Location: https://lokasm.huepixel.com/#/cast/gs53jnn6nfa
   ```

6. **Browser follows redirect:**
   - Kasm workspace loads in iframe
   - User sees actual Kasm workspace

## Security Features

### IP Binding:
- Token generated with physician's IP address
- Proxy validates IP on every request
- Prevents sharing to different networks

### User-Agent Binding:
- Token generated with physician's browser user-agent
- Proxy validates user-agent on every request
- Prevents sharing to different browsers

### Long-Lived Session:
- Token expiry matches `physician_access_expiry` (project duration)
- Token not deleted after first use
- Can reuse same token for entire project period

### Revocable:
- All tokens for a physician can be revoked in one operation
- Token becomes invalid if physician is revoked
- Token becomes invalid if project status changes

### Per-Request Validation:
- Authorization rechecked on every proxy request
- Physician status, project status, date windows validated each time
- Access logged to WorkspaceAccessLog

## Redis Storage

### Token Key:
```
kasm_token:{token}
```

### Token Data:
```json
{
  "physicianId": 32,
  "projectId": 16,
  "ip": "192.168.1.1",
  "userAgent": "Mozilla/5.0...",
  "createdAt": "2026-12-01T10:00:00.000Z",
  "expiresAt": "2026-12-25T23:59:59.000Z"
}
```

### Physician Tokens Key:
```
physician_tokens:{physicianId}:{projectId}
```
- Redis SET containing all tokens for physician on project
- Used for bulk revocation

### TTL:
- Calculated as seconds from now to `physician_access_expiry`
- Both token key and physician tokens key have same TTL

## Testing Requirements

### 1. Token Generation:
```bash
POST /api/physicians/projects/16/workspace-token
Authorization: Bearer <physician_jwt>
```

**Expected:**
- Returns token, proxy_url, expires_at
- Token stored in Redis
- TTL matches physician_access_expiry

### 2. Proxy Access (Valid):
```bash
GET /api/proxy/kasm?token=<token>
```

**Expected:**
- HTTP 302 redirect to Kasm URL
- Access logged to WorkspaceAccessLog
- Kasm workspace loads in iframe

### 3. Proxy Access (Invalid Token):
```bash
GET /api/proxy/kasm?token=invalid
```

**Expected:**
- 403 "Invalid or expired token"
- No redirect

### 4. IP Binding Test:
- Generate token from IP 192.168.1.1
- Try to access from IP 192.168.1.2
- Expected: 403 "Invalid or expired token"

### 5. User-Agent Binding Test:
- Generate token from Chrome
- Try to access from Firefox
- Expected: 403 "Invalid or expired token"

### 6. Physician Revocation Test:
- Generate token
- Revoke physician from project
- Try to access with token
- Expected: 403 "Access denied"

### 7. Project Status Change Test:
- Generate token
- Archive or unpublish project
- Try to access with token
- Expected: 403 "Project is not published"

### 8. Date Window Test:
- Generate token
- Wait until after workspace_available_until
- Try to access with token
- Expected: 403 "Workspace is not available at this time"

### 9. Token Reuse Test:
- Generate token
- Access proxy multiple times (same IP, same browser)
- Expected: All requests succeed (token not deleted)

### 10. Kasm Iframe Test:
- Load proxy URL in iframe
- Verify Kasm workspace loads
- Check browser console for X-Frame-Options errors
- Note: Kasm must allow framing from your domain

## Deployment Steps

1. **Apply migrations (if any):**
   - No new migrations required for this feature

2. **Restart PM2:**
   ```bash
   pm2 restart clinixium-api
   pm2 restart verification-worker
   ```

3. **Verify Redis is running:**
   - Uses existing Redis connection
   - No new setup required

4. **Test endpoints:**
   - Follow testing requirements above
   - Verify proxy URL uses correct BASE_URL

## Important Notes

### Limitations:
- **Redirect does not hide final Kasm URL** - browser sees the actual Kasm URL after redirect
- **Does not proxy subsequent Kasm traffic** - only the initial request goes through proxy
- **Iframe dependent on Kasm headers** - Kasm must allow framing (X-Frame-Options/CSP)
- **IP binding can cause issues** - mobile networks/proxies may change IP frequently

### Alternative: Full Reverse Proxy
If you need to:
- Hide Kasm URL completely
- Proxy all Kasm traffic
- Enforce authorization on every Kasm request

Then you need a full reverse proxy implementation (not just redirect).

### Production Considerations:
- Ensure `BASE_URL` is set correctly in production
- Ensure Redis is accessible from production server
- Monitor Redis memory usage (tokens stored for project duration)
- Consider implementing token refresh logic for IP changes

## Configuration

### Environment Variables:
- `BASE_URL` - Used for proxy URL generation (already exists)
- `REDIS_HOST` - Redis host (already exists)
- `REDIS_PORT` - Redis port (already exists)
- `REDIS_PASSWORD` - Redis password (already exists)

No new environment variables required.
