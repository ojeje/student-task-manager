# Frontend & Backend Connection Diagnosis (`index.html`, CORS, and API URLs)

## 1. Summary of Review

All core files in **Student Task Manager** were inspected (`server.js`, `db.js`, `public/index.html`, `public/dashboard.html`, `public/style.css`, `public/auth.js`, and `public/dashboard.js`):

- **Syntax & File Paths:** All JavaScript files pass `node -c`. Relative links (`style.css`, `auth.js`, `dashboard.js`) and page redirects (`dashboard.html`, `index.html`) match the `public/` folder structure.
- **DOM IDs & API Contracts:** Every HTML element ID matches its `document.getElementById(...)` selector, and every `fetch()` route, HTTP method, and JSON payload matches `server.js`.
- **Root Causes Identified:** Three connection/hosting issues prevented `index.html` from loading or maintaining login sessions smoothly.

---

## 2. Root Causes Identified

### Root Cause A — Hostname Mismatch Blocked Session Cookies (`127.0.0.1` vs `localhost`)
- **Affected Files:** `public/auth.js` (line 1), `public/dashboard.js` (line 1), and `server.js` (lines 12 and 31–35).
- **What Happened:**
  - VS Code Live Server opens `http://127.0.0.1:5500/public/index.html` by default.
  - Although `server.js` allowed both `http://127.0.0.1:5500` and `http://localhost:5500` in CORS (`FRONTEND_ORIGIN`), both frontend scripts hardcoded `API_BASE_URL = 'http://localhost:3000'`.
  - Modern browsers treat `127.0.0.1` and `localhost` as **cross-site**. Because `express-session` uses `cookie: { httpOnly: true, sameSite: 'lax', secure: false }`, browsers withhold the `connect.sid` cookie on cross-site `fetch()` requests from `127.0.0.1` to `localhost`.
  - As a result, `POST /api/login` succeeded and redirected to `dashboard.html`, where `GET /api/me` arrived without the session cookie, returned `401 Unauthorized`, and bounced the user back to `index.html`.

### Root Cause B — Express Does Not Serve Static Files (`public/`)
- **Affected File:** `server.js`.
- **What Happened:** `server.js` only defines `/api/...` routes and has no `express.static(...)` middleware. Opening `http://localhost:3000` or `http://localhost:3000/index.html` directly returns `Cannot GET /`. The frontend must be opened through **VS Code Live Server** (e.g., `http://127.0.0.1:5500/public/index.html` or `http://localhost:5500/public/index.html`), not via port `3000` or `file://`.

### Root Cause C — Live Server Port Mismatch (When Not on Port `5500`)
- **Affected File:** `server.js` (line 12).
- **What Happened:** `FRONTEND_ORIGIN` explicitly allows port `5500` (`["http://127.0.0.1:5500", "http://localhost:5500"]`). If Live Server opens on another port (such as `5501` or `5502`), CORS blocks requests until that exact origin is added to `FRONTEND_ORIGIN`.

---

## 3. Implemented Fix (Fix 1)

Updated line 1 of both **`public/auth.js`** and **`public/dashboard.js`** from:

```js
const API_BASE_URL = 'http://localhost:3000';
```

to:

```js
const API_BASE_URL = `http://${window.location.hostname || 'localhost'}:3000`;
```

### Why This Solves the Session & API Connection Problem
- When opened via Live Server at `http://127.0.0.1:5500/public/index.html`, `API_BASE_URL` resolves to **`http://127.0.0.1:3000`** (same-site with `127.0.0.1:5500`).
- When opened at `http://localhost:5500/public/index.html`, `API_BASE_URL` resolves to **`http://localhost:3000`** (same-site with `localhost:5500`).
- Because both frontend and backend always share the same hostname, browsers treat API requests as **same-site** and reliably send the `HttpOnly`, `SameSite=Lax` session cookie (`connect.sid`).

---

## 4. Automated Verification Test & Results

Created and executed **`test-fix1.js`**, which verifies:
1. Dynamic `API_BASE_URL` resolution in both `public/auth.js` and `public/dashboard.js` for `127.0.0.1`, `localhost`, and empty-hostname fallback.
2. Live HTTP end-to-end flow against `server.js` (running on temporary port `3123`) for **both** Live Server origins (`http://127.0.0.1:5500` -> `http://127.0.0.1:3123` and `http://localhost:5500` -> `http://localhost:3123`):
   - `GET /api/health` (`200`) + `Access-Control-Allow-Origin` and `Access-Control-Allow-Credentials: true`
   - `POST /api/register` (`201`, no password hash exposed)
   - `POST /api/login` (`200`, sets `connect.sid` with `HttpOnly` and `SameSite=Lax`)
   - `GET /api/me` (`200`, authenticated with the session cookie)
   - `POST /api/tasks` (`201`), `GET /api/tasks` (`200`), `PUT /api/tasks/:id` (`200`), `DELETE /api/tasks/:id` (`200`)
   - `POST /api/logout` (`200`) followed by `GET /api/me` (`401`)
3. Automatic cleanup of temporary test users from `student_tasks.db`.

### Command Executed

```bash
node test-fix1.js
```

### Actual Test Output

```text
Connected to the SQLite database: /Users/olusolajeje/AI_Vibe_Coding_Course_Class/Full-Stack_Development/project/student-task-manager/student_tasks.db
Database tables (Users and Tasks) are ready.
1. Testing dynamic API_BASE_URL resolution in public/auth.js and public/dashboard.js...
   PASS: auth.js matches 127.0.0.1, localhost, and fallback
   PASS: dashboard.js matches 127.0.0.1, localhost, and fallback
2. Starting temporary server.js on port 3123 for end-to-end verification...
3. Testing Live Server origin http://127.0.0.1:5500 -> http://127.0.0.1:3123...
   PASS: 127.0.0.1 same-site CORS, session cookie, and full task CRUD succeeded
4. Testing Live Server origin http://localhost:5500 -> http://localhost:3123...
   PASS: localhost same-site CORS, session cookie, and full task CRUD succeeded

ALL TESTS PASSED!
```

---

## 5. How to Run the App Now

1. Start the backend server from the project root:
   ```bash
   node server.js
   ```
2. Right-click `public/index.html` in VS Code and choose **Open with Live Server**.
3. Confirm the browser URL starts with `http://127.0.0.1:5500` or `http://localhost:5500`. *(If Live Server assigns a different port such as `5501`, add that exact origin to `FRONTEND_ORIGIN` in `server.js` and restart `node server.js`.)*
