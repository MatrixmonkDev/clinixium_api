# Frontend Integration Guide - Kasm Workspace Proxy

## Overview
This guide explains how to integrate the Kasm workspace proxy system into your frontend application.

## Important: Token Must Be Generated from Frontend

**CRITICAL:** The workspace token MUST be generated from the same browser where it will be used. This is because the token is bound to:
- IP address
- User-agent (browser)

If you generate the token in Postman and try to use it in a browser, it will fail.

---

## Integration Flow

### Step 1: Physician Requests Workspace Access

When a physician clicks "Open Workspace" on your frontend:

```javascript
async function openWorkspace(projectId) {
  try {
    // Step 1: Generate token from the browser
    const response = await fetch(`/api/physicians/projects/${projectId}/workspace-token`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${getPhysicianJwt()}`,
        'Content-Type': 'application/json'
      }
    });

    const result = await response.json();

    if (!result.success) {
      alert(result.message);
      return;
    }

    // Step 2: Get the proxy URL
    const { proxy_url, expires_at } = result.data;

    // Step 3: Set iframe src to proxy URL
    const iframe = document.getElementById('kasm-workspace-iframe');
    iframe.src = proxy_url;

    // Optional: Show expiry time to user
    console.log('Workspace access expires at:', expires_at);

  } catch (error) {
    console.error('Failed to open workspace:', error);
    alert('Failed to open workspace. Please try again.');
  }
}
```

---

## HTML Example

```html
<div class="workspace-container">
  <h2>Kasm Workspace</h2>

  <button onclick="openWorkspace(16)">
    Open Workspace
  </button>

  <iframe
    id="kasm-workspace-iframe"
    style="width: 100%; height: 100vh; border: none;"
    allow="fullscreen; clipboard-read; clipboard-write"
    sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
  ></iframe>
</div>
```

---

## React Example

```jsx
import React, { useState } from 'react';

function KasmWorkspace({ projectId }) {
  const [proxyUrl, setProxyUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const openWorkspace = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/physicians/projects/${projectId}/workspace-token`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${getPhysicianJwt()}`,
          'Content-Type': 'application/json'
        }
      });

      const result = await response.json();

      if (!result.success) {
        setError(result.message);
        return;
      }

      setProxyUrl(result.data.proxy_url);
    } catch (err) {
      setError('Failed to open workspace');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="workspace-container">
      <h2>Kasm Workspace</h2>

      {!proxyUrl && (
        <button onClick={openWorkspace} disabled={loading}>
          {loading ? 'Loading...' : 'Open Workspace'}
        </button>
      )}

      {error && <div className="error">{error}</div>}

      {proxyUrl && (
        <iframe
          src={proxyUrl}
          style={{ width: '100%', height: '100vh', border: 'none' }}
          allow="fullscreen; clipboard-read; clipboard-write"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
        />
      )}
    </div>
  );
}
```

---

## Vue.js Example

```vue
<template>
  <div class="workspace-container">
    <h2>Kasm Workspace</h2>

    <button @click="openWorkspace" :disabled="loading">
      {{ loading ? 'Loading...' : 'Open Workspace' }}
    </button>

    <div v-if="error" class="error">{{ error }}</div>

    <iframe
      v-if="proxyUrl"
      :src="proxyUrl"
      style="width: 100%; height: 100vh; border: none;"
      allow="fullscreen; clipboard-read; clipboard-write"
      sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
    />
  </div>
</template>

<script>
export default {
  props: ['projectId'],
  data() {
    return {
      proxyUrl: null,
      loading: false,
      error: null
    };
  },
  methods: {
    async openWorkspace() {
      this.loading = true;
      this.error = null;

      try {
        const response = await fetch(`/api/physicians/projects/${this.projectId}/workspace-token`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${this.getPhysicianJwt()}`,
            'Content-Type': 'application/json'
          }
        });

        const result = await response.json();

        if (!result.success) {
          this.error = result.message;
          return;
        }

        this.proxyUrl = result.data.proxy_url;
      } catch (err) {
        this.error = 'Failed to open workspace';
      } finally {
        this.loading = false;
      }
    },
    getPhysicianJwt() {
      // Your method to get the JWT from localStorage/cookies
      return localStorage.getItem('physician_jwt');
    }
  }
};
</script>
```

---

## Error Handling

### Common Errors:

| Error | Cause | Solution |
|-------|-------|----------|
| `You are not approved for this project` | Physician not approved for project | User must request access and wait for approval |
| `Physician account not approved` | Physician account not approved | User must complete onboarding and wait for approval |
| `Physician account is locked` | Physician account locked | Contact support |
| `Project is not published` | Project not published | Contact developer |
| `Project does not have a workspace URL` | No Kasm workspace configured | Contact developer |
| `Workspace is not available at this time` | Outside workspace date window | Check workspace availability dates |
| `Your access to this project has expired` | Past physician access expiry | Contact developer to extend access |
| `Invalid or expired token` | Token invalid or IP/user-agent mismatch | Generate new token from same browser |

---

## Security Notes

### Token Binding:
- Token is bound to the IP address of the browser that generated it
- Token is bound to the user-agent (browser) that generated it
- If user switches networks or browsers, they must generate a new token

### Token Expiry:
- Token expires at `physician_access_expiry` (project duration)
- Token is long-lived - can be reused multiple times during project period
- Token becomes invalid if physician is revoked or project status changes

### Recommendations:
1. Generate token immediately before opening workspace
2. Don't cache tokens across sessions
3. Handle token expiration gracefully
4. Show workspace availability dates to users
5. Provide clear error messages for access failures

---

## Iframe Security Attributes

Recommended iframe attributes for Kasm:

```html
<iframe
  src="{proxy_url}"
  style="width: 100%; height: 100vh; border: none;"
  allow="fullscreen; clipboard-read; clipboard-write"
  sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
  referrerpolicy="no-referrer"
></iframe>
```

### Attribute Explanations:
- `allow="fullscreen; clipboard-read; clipboard-write"` - Allows Kasm to use fullscreen and clipboard
- `sandbox="allow-scripts allow-same-origin allow-forms allow-popups"` - Restricts iframe permissions while allowing Kasm functionality
- `referrerpolicy="no-referrer"` - Prevents sending referrer information

---

## Kasm Frame Requirements

For the iframe to work, your Kasm server must allow framing from your domain:

### Option 1: X-Frame-Options Header
On your Kasm server, configure:
```
X-Frame-Options: ALLOW-FROM https://your-frontend-domain.com
```

### Option 2: Content-Security-Policy Header
On your Kasm server, configure:
```
Content-Security-Policy: frame-ancestors https://your-frontend-domain.com
```

If Kasm doesn't allow framing, the iframe will show a browser error like:
- "Refused to display... in a frame because it set 'X-Frame-Options' to 'sameorigin'"

---

## Testing Checklist

- [ ] Generate token from frontend (not Postman)
- [ ] Load proxy URL in iframe
- [ ] Verify Kasm workspace loads
- [ ] Test from different browser (should fail - user-agent binding)
- [ ] Test from different network (should fail - IP binding)
- [ ] Test token reuse (should work multiple times)
- [ ] Test after physician revocation (should fail)
- [ ] Test after project status change (should fail)
- [ ] Check browser console for X-Frame-Options errors

---

## API Endpoints Reference

### Generate Workspace Token
```
POST /api/physicians/projects/:project_id/workspace-token
Authorization: Bearer <physician_jwt>
```

**Response:**
```json
{
  "success": true,
  "message": "Workspace token generated successfully",
  "data": {
    "token": "abc123xyz789def456",
    "proxy_url": "https://api.clinixium.ai/api/proxy/kasm?token=abc123xyz789def456",
    "expires_at": "2027-01-05T00:00:00.000Z"
  }
}
```

### Proxy Endpoint (Public)
```
GET /api/proxy/kasm?token={token}
```

**Response:**
- HTTP 302 redirect to Kasm workspace URL
- Browser automatically follows redirect

---

## Support

If you encounter issues:
1. Check browser console for errors
2. Verify Redis is running
3. Verify BASE_URL is correct in .env
4. Check server logs for validation errors
5. Ensure Kasm allows framing from your domain
