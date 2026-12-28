const API_BASE_URL = `http://${window.location.hostname || 'localhost'}:3000`;

// Grab existing elements from public/index.html
const showLoginTabBtn = document.getElementById('show-login-tab');
const showRegisterTabBtn = document.getElementById('show-register-tab');
const switchToRegisterBtn = document.getElementById('switch-to-register');
const switchToLoginBtn = document.getElementById('switch-to-login');

const authMessage = document.getElementById('auth-message');

const loginForm = document.getElementById('login-form');
const loginEmailInput = document.getElementById('login-email');
const loginPasswordInput = document.getElementById('login-password');
const loginSubmitBtn = document.getElementById('login-submit-btn');

const registerForm = document.getElementById('register-form');
const registerNameInput = document.getElementById('register-name');
const registerEmailInput = document.getElementById('register-email');
const registerPasswordInput = document.getElementById('register-password');
const registerSubmitBtn = document.getElementById('register-submit-btn');

// Show a success or error message inside #auth-message
function showMessage(text, type) {
  authMessage.textContent = text;
  authMessage.className = 'message';

  if (type === 'success') {
    authMessage.classList.add('message-success');
  } else {
    authMessage.classList.add('message-error');
  }
}

// Hide and clear #auth-message
function clearMessage() {
  authMessage.textContent = '';
  authMessage.className = 'message hidden';
}

// Switch UI to the Login tab and form
function showLoginTab(keepMessage = false) {
  loginForm.classList.remove('hidden');
  registerForm.classList.add('hidden');

  showLoginTabBtn.classList.add('active');
  showLoginTabBtn.setAttribute('aria-selected', 'true');

  showRegisterTabBtn.classList.remove('active');
  showRegisterTabBtn.setAttribute('aria-selected', 'false');

  if (!keepMessage) {
    clearMessage();
  }
}

// Switch UI to the Register tab and form
function showRegisterTab(keepMessage = false) {
  registerForm.classList.remove('hidden');
  loginForm.classList.add('hidden');

  showRegisterTabBtn.classList.add('active');
  showRegisterTabBtn.setAttribute('aria-selected', 'true');

  showLoginTabBtn.classList.remove('active');
  showLoginTabBtn.setAttribute('aria-selected', 'false');

  if (!keepMessage) {
    clearMessage();
  }
}

// Handle user registration via POST /api/register
async function handleRegister(event) {
  event.preventDefault();
  clearMessage();

  const name = registerNameInput.value.trim();
  const email = registerEmailInput.value.trim();
  const password = registerPasswordInput.value;

  if (!name || !email || !password) {
    showMessage('Please fill in your name, email, and password.', 'error');
    return;
  }

  registerSubmitBtn.disabled = true;

  try {
    const response = await fetch(`${API_BASE_URL}/api/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify({ name, email, password }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      showMessage(
        data.message || 'Registration failed. Please check your details.',
        'error'
      );
      return;
    }

    // Clear the registration form and switch to the login form
    registerForm.reset();
    loginEmailInput.value = email;
    loginPasswordInput.value = '';

    showMessage(
      data.message
        ? `${data.message} Please log in with your new account.`
        : 'Registration successful! Please log in.',
      'success'
    );
    showLoginTab(true);
  } catch (error) {
    console.error('Registration network error:', error);
    showMessage(
      'Unable to reach the server. Make sure the backend is running.',
      'error'
    );
  } finally {
    registerSubmitBtn.disabled = false;
  }
}

// Handle user login via POST /api/login
async function handleLogin(event) {
  event.preventDefault();
  clearMessage();

  const email = loginEmailInput.value.trim();
  const password = loginPasswordInput.value;

  if (!email || !password) {
    showMessage('Please enter both your email and password.', 'error');
    return;
  }

  loginSubmitBtn.disabled = true;

  try {
    const response = await fetch(`${API_BASE_URL}/api/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify({ email, password }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      showMessage(
        data.message || 'Login failed. Please check your email and password.',
        'error'
      );
      return;
    }

    // Redirect to the protected dashboard after successful login
    window.location.href = 'dashboard.html';
  } catch (error) {
    console.error('Login network error:', error);
    showMessage(
      'Unable to reach the server. Make sure the backend is running.',
      'error'
    );
  } finally {
    loginSubmitBtn.disabled = false;
  }
}

// Attach event listeners
showLoginTabBtn.addEventListener('click', () => showLoginTab());
showRegisterTabBtn.addEventListener('click', () => showRegisterTab());
switchToRegisterBtn.addEventListener('click', () => showRegisterTab());
switchToLoginBtn.addEventListener('click', () => showLoginTab());

registerForm.addEventListener('submit', handleRegister);
loginForm.addEventListener('submit', handleLogin);
