const assert = require('assert');
const fs = require('fs');
const http = require('http');
const path = require('path');
const vm = require('vm');
const { spawn } = require('child_process');
const db = require('./db');

const TEST_PORT = 3123;

// Helper: send an HTTP request and return status, headers, and parsed JSON body
function sendRequest({ host, port, method, reqPath, origin, cookie, body }) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const headers = {};

    if (origin) {
      headers.Origin = origin;
    }
    if (cookie) {
      headers.Cookie = cookie;
    }
    if (payload) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload);
    }

    const req = http.request(
      {
        hostname: host,
        port,
        path: reqPath,
        method,
        headers,
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          let json = null;
          try {
            json = raw ? JSON.parse(raw) : null;
          } catch {
            json = raw;
          }
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: json,
          });
        });
      }
    );

    req.on('error', reject);
    if (payload) {
      req.write(payload);
    }
    req.end();
  });
}

// Helper: evaluate the API_BASE_URL line from a frontend script using a mock hostname
function evaluateApiBaseUrl(filePath, mockHostname) {
  const source = fs.readFileSync(filePath, 'utf8');
  const firstLine = source.split('\n')[0];
  const sandbox = {
    window: { location: { hostname: mockHostname } },
    result: null,
  };
  vm.runInNewContext(`${firstLine}\nresult = API_BASE_URL;`, sandbox);
  return sandbox.result;
}

// Helper: wait until the temporary test server responds to /api/health
async function waitForServer(port, retries = 25) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await sendRequest({
        host: '127.0.0.1',
        port,
        method: 'GET',
        reqPath: '/api/health',
      });
      if (res.status === 200) {
        return;
      }
    } catch {
      // Server not listening yet
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Test server did not start on port ${port}`);
}

// Helper: test CORS + session cookies + full auth & task CRUD for a given origin/host pair
async function testOriginFlow({ origin, apiHost, email }) {
  // 1. Health check + CORS headers
  const healthRes = await sendRequest({
    host: apiHost,
    port: TEST_PORT,
    method: 'GET',
    reqPath: '/api/health',
    origin,
  });
  assert.strictEqual(healthRes.status, 200, 'GET /api/health should return 200');
  assert.strictEqual(
    healthRes.headers['access-control-allow-origin'],
    origin,
    `CORS should allow ${origin}`
  );
  assert.strictEqual(
    healthRes.headers['access-control-allow-credentials'],
    'true',
    'CORS should allow credentials'
  );

  // 2. Register a temporary test user
  const regRes = await sendRequest({
    host: apiHost,
    port: TEST_PORT,
    method: 'POST',
    reqPath: '/api/register',
    origin,
    body: {
      name: 'Fix1 Test Student',
      email,
      password: 'Password123',
    },
  });
  assert.strictEqual(regRes.status, 201, 'POST /api/register should return 201');
  assert.strictEqual(regRes.body.user.password_hash, undefined);

  // 3. Login and verify SameSite=Lax HttpOnly session cookie
  const loginRes = await sendRequest({
    host: apiHost,
    port: TEST_PORT,
    method: 'POST',
    reqPath: '/api/login',
    origin,
    body: {
      email,
      password: 'Password123',
    },
  });
  assert.strictEqual(loginRes.status, 200, 'POST /api/login should return 200');
  const setCookieHeader = loginRes.headers['set-cookie'];
  assert.ok(
    Array.isArray(setCookieHeader) && setCookieHeader.length > 0,
    'Login should return a Set-Cookie header'
  );
  const rawCookie = setCookieHeader[0];
  assert.ok(rawCookie.includes('connect.sid='), 'Cookie should be connect.sid');
  assert.ok(rawCookie.includes('HttpOnly'), 'Cookie should be HttpOnly');
  assert.ok(rawCookie.includes('SameSite=Lax'), 'Cookie should be SameSite=Lax');

  const sessionCookie = rawCookie.split(';')[0];

  // 4. Verify session via GET /api/me using the same-site hostname
  const meRes = await sendRequest({
    host: apiHost,
    port: TEST_PORT,
    method: 'GET',
    reqPath: '/api/me',
    origin,
    cookie: sessionCookie,
  });
  assert.strictEqual(meRes.status, 200, 'GET /api/me should return 200');
  assert.strictEqual(meRes.body.user.email, email);

  // 5. Create task
  const createRes = await sendRequest({
    host: apiHost,
    port: TEST_PORT,
    method: 'POST',
    reqPath: '/api/tasks',
    origin,
    cookie: sessionCookie,
    body: {
      title: 'Verify Fix 1',
      description: `Tested from ${origin}`,
    },
  });
  assert.strictEqual(createRes.status, 201, 'POST /api/tasks should return 201');
  assert.strictEqual(createRes.body.task.status, 'Pending');
  const taskId = createRes.body.task.id;

  // 6. List tasks
  const listRes = await sendRequest({
    host: apiHost,
    port: TEST_PORT,
    method: 'GET',
    reqPath: '/api/tasks',
    origin,
    cookie: sessionCookie,
  });
  assert.strictEqual(listRes.status, 200, 'GET /api/tasks should return 200');
  assert.ok(
    Array.isArray(listRes.body) && listRes.body.some((t) => t.id === taskId),
    'GET /api/tasks should include the newly created task'
  );

  // 7. Update task
  const updateRes = await sendRequest({
    host: apiHost,
    port: TEST_PORT,
    method: 'PUT',
    reqPath: `/api/tasks/${taskId}`,
    origin,
    cookie: sessionCookie,
    body: {
      title: 'Verify Fix 1 (Updated)',
      description: 'Updated description',
      status: 'In Progress',
    },
  });
  assert.strictEqual(updateRes.status, 200, 'PUT /api/tasks/:id should return 200');
  assert.strictEqual(updateRes.body.task.status, 'In Progress');

  // 8. Delete task
  const deleteRes = await sendRequest({
    host: apiHost,
    port: TEST_PORT,
    method: 'DELETE',
    reqPath: `/api/tasks/${taskId}`,
    origin,
    cookie: sessionCookie,
  });
  assert.strictEqual(
    deleteRes.status,
    200,
    'DELETE /api/tasks/:id should return 200'
  );

  // 9. Logout and confirm session is destroyed
  const logoutRes = await sendRequest({
    host: apiHost,
    port: TEST_PORT,
    method: 'POST',
    reqPath: '/api/logout',
    origin,
    cookie: sessionCookie,
  });
  assert.strictEqual(logoutRes.status, 200, 'POST /api/logout should return 200');

  const meAfterLogoutRes = await sendRequest({
    host: apiHost,
    port: TEST_PORT,
    method: 'GET',
    reqPath: '/api/me',
    origin,
    cookie: sessionCookie,
  });
  assert.strictEqual(
    meAfterLogoutRes.status,
    401,
    'GET /api/me after logout should return 401'
  );
}

async function runTests() {
  console.log('1. Testing dynamic API_BASE_URL resolution in public/auth.js and public/dashboard.js...');
  const frontendFiles = [
    path.join(__dirname, 'public', 'auth.js'),
    path.join(__dirname, 'public', 'dashboard.js'),
  ];

  for (const filePath of frontendFiles) {
    const label = path.basename(filePath);
    assert.strictEqual(
      evaluateApiBaseUrl(filePath, '127.0.0.1'),
      'http://127.0.0.1:3000',
      `${label} should resolve 127.0.0.1 to http://127.0.0.1:3000`
    );
    assert.strictEqual(
      evaluateApiBaseUrl(filePath, 'localhost'),
      'http://localhost:3000',
      `${label} should resolve localhost to http://localhost:3000`
    );
    assert.strictEqual(
      evaluateApiBaseUrl(filePath, ''),
      'http://localhost:3000',
      `${label} should fall back to http://localhost:3000 when hostname is empty`
    );
    console.log(`   PASS: ${label} matches 127.0.0.1, localhost, and fallback`);
  }

  console.log(`2. Starting temporary server.js on port ${TEST_PORT} for end-to-end verification...`);
  const serverProcess = spawn(process.execPath, ['server.js'], {
    cwd: __dirname,
    env: { ...process.env, PORT: String(TEST_PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const testStamp = Date.now();
  const createdEmails = [
    `fix1_ip_${testStamp}@example.com`,
    `fix1_local_${testStamp}@example.com`,
  ];

  try {
    await waitForServer(TEST_PORT);

    console.log('3. Testing Live Server origin http://127.0.0.1:5500 -> http://127.0.0.1:3123...');
    await testOriginFlow({
      origin: 'http://127.0.0.1:5500',
      apiHost: '127.0.0.1',
      email: createdEmails[0],
    });
    console.log('   PASS: 127.0.0.1 same-site CORS, session cookie, and full task CRUD succeeded');

    console.log('4. Testing Live Server origin http://localhost:5500 -> http://localhost:3123...');
    await testOriginFlow({
      origin: 'http://localhost:5500',
      apiHost: 'localhost',
      email: createdEmails[1],
    });
    console.log('   PASS: localhost same-site CORS, session cookie, and full task CRUD succeeded');

    console.log('\nALL TESTS PASSED!');
  } finally {
    serverProcess.kill('SIGTERM');

    // Clean up temporary test users so student_tasks.db remains clean
    const deleteTasksByEmail = db.prepare(
      'DELETE FROM Tasks WHERE user_id IN (SELECT id FROM Users WHERE email = ?)'
    );
    const deleteUserByEmail = db.prepare('DELETE FROM Users WHERE email = ?');
    for (const email of createdEmails) {
      deleteTasksByEmail.run(email);
      deleteUserByEmail.run(email);
    }
  }
}

runTests().catch((error) => {
  console.error('\nTEST FAILED:', error);
  process.exit(1);
});
