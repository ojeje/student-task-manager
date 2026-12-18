require('dotenv').config();

const express = require('express');
const cors = require('cors');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const db = require('./db');

const app = express();

// Change this origin to match the exact URL and port used by VS Code Live Server
const FRONTEND_ORIGIN = 'http://127.0.0.1:5500';

// Middleware: allow requests and cookies from the Live Server frontend
app.use(
  cors({
    origin: FRONTEND_ORIGIN,
    credentials: true,
  })
);

// Middleware: parse incoming JSON request bodies
app.use(express.json());

// Middleware: manage user sessions with cookies
app.use(
  session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: false, // Set to false for local HTTP development
    },
  })
);

// Health-check route to confirm the backend server is running
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    message: 'Student Task Manager backend server is running.',
  });
});

// User registration route
app.post('/api/register', async (req, res) => {
  try {
    const { name, email, password } = req.body || {};

    // Check that all required fields are provided as text
    if (
      typeof name !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string'
    ) {
      return res.status(400).json({
        message: 'Name, email, and password are required.',
      });
    }

    // Remove extra spaces from name and email, and make email lowercase
    const cleanedName = name.trim();
    const cleanedEmail = email.trim().toLowerCase();

    if (!cleanedName || !cleanedEmail || !password) {
      return res.status(400).json({
        message: 'Name, email, and password are required.',
      });
    }

    // Validate email format
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(cleanedEmail)) {
      return res.status(400).json({
        message: 'Please provide a valid email address.',
      });
    }

    // Require a password of at least 8 characters
    if (password.length < 8) {
      return res.status(400).json({
        message: 'Password must be at least 8 characters long.',
      });
    }

    // Check if the email is already registered
    const existingUser = db
      .prepare('SELECT id FROM Users WHERE email = ?')
      .get(cleanedEmail);

    if (existingUser) {
      return res.status(409).json({
        message: 'An account with this email already exists.',
      });
    }

    // Hash the password before storing it
    const passwordHash = await bcrypt.hash(password, 10);

    // Insert the new user using a parameterized SQL query
    const insertUser = db.prepare(
      'INSERT INTO Users (name, email, password_hash) VALUES (?, ?, ?)'
    );
    const result = insertUser.run(cleanedName, cleanedEmail, passwordHash);

    // Return success without exposing password or password_hash
    return res.status(201).json({
      message: 'Registration successful.',
      user: {
        id: result.lastInsertRowid,
        name: cleanedName,
        email: cleanedEmail,
      },
    });
  } catch (error) {
    console.error('Registration error:', error);
    return res.status(500).json({
      message: 'Something went wrong while registering. Please try again.',
    });
  }
});

// User login route
app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};

    // Validate that email and password are provided as strings
    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({
        message: 'Email and password are required.',
      });
    }

    // Remove extra spaces from email and convert to lowercase
    const cleanedEmail = email.trim().toLowerCase();

    if (!cleanedEmail || !password) {
      return res.status(400).json({
        message: 'Email and password are required.',
      });
    }

    // Find the user by email using a parameterized SQL query
    const user = db
      .prepare('SELECT id, name, email, password_hash FROM Users WHERE email = ?')
      .get(cleanedEmail);

    if (!user) {
      return res.status(401).json({
        message: 'Invalid email or password.',
      });
    }

    // Compare the entered password with the stored hash
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);

    if (!isPasswordValid) {
      return res.status(401).json({
        message: 'Invalid email or password.',
      });
    }

    // Regenerate the session to protect against session fixation attacks
    req.session.regenerate((err) => {
      if (err) {
        console.error('Session regeneration error:', err);
        return res.status(500).json({
          message: 'Could not start a session. Please try again.',
        });
      }

      // Save the logged-in user's ID in the new session
      req.session.userId = user.id;

      // Explicitly save the session before sending the response
      req.session.save((saveErr) => {
        if (saveErr) {
          console.error('Session save error:', saveErr);
          return res.status(500).json({
            message: 'Could not save session. Please try again.',
          });
        }

        // Return safe user details (never password or password_hash)
        return res.status(200).json({
          message: 'Login successful.',
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
          },
        });
      });
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({
      message: 'Something went wrong while logging in. Please try again.',
    });
  }
});

// Get currently logged-in user route
app.get('/api/me', (req, res) => {
  try {
    // Check if the user has an active session
    if (!req.session.userId) {
      return res.status(401).json({
        message: 'Not authenticated. Please log in.',
      });
    }

    // Fetch only safe user fields from the database using a parameterized query
    const user = db
      .prepare('SELECT id, name, email FROM Users WHERE id = ?')
      .get(req.session.userId);

    // If the user no longer exists, destroy the invalid session
    if (!user) {
      return req.session.destroy((destroyErr) => {
        if (destroyErr) {
          console.error('Invalid session destroy error:', destroyErr);
        }

        res.clearCookie('connect.sid', {
          path: '/',
          httpOnly: true,
          sameSite: 'lax',
          secure: false,
        });

        return res.status(401).json({
          message: 'Session is invalid. Please log in again.',
        });
      });
    }

    // Return the logged-in user's details
    return res.status(200).json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
    });
  } catch (error) {
    console.error('Get current user error:', error);
    return res.status(500).json({
      message: 'Something went wrong while checking the session.',
    });
  }
});

// User logout route
app.post('/api/logout', (req, res) => {
  // Destroy the current session on the server
  req.session.destroy((err) => {
    if (err) {
      console.error('Logout error:', err);
      return res.status(500).json({
        message: 'Could not log out. Please try again.',
      });
    }

    // Clear the default express-session cookie using matching options
    res.clearCookie('connect.sid', {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: false,
    });

    return res.status(200).json({
      message: 'Logout successful.',
    });
  });
});

// Start the server
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server is running at http://localhost:${PORT}`);
});
