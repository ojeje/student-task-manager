require('dotenv').config();

const express = require('express');
const cors = require('cors');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const db = require('./db');

const app = express();

// Change this origin to match the exact URL and port used by VS Code Live Server
const FRONTEND_ORIGIN = ["http://127.0.0.1:5500", "http://localhost:5500"];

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

// Add one task or multiple tasks for the logged-in user
app.post('/api/tasks', (req, res) => {
  try {
    // Check that the user is logged in via their session
    const userId = req.session.userId;
    if (!userId) {
      return res.status(401).json({
        message: 'You must be logged in to add tasks.',
      });
    }

    const body = req.body || {};
    const isBatchRequest = body.tasks !== undefined;

    // Determine whether we are handling an array of tasks or a single task
    let rawTasks;
    if (isBatchRequest) {
      if (!Array.isArray(body.tasks) || body.tasks.length === 0) {
        return res.status(400).json({
          message: 'Please provide a non-empty list of tasks.',
        });
      }
      rawTasks = body.tasks;
    } else {
      rawTasks = [body];
    }

    // Validate and trim every task before saving anything to the database
    const cleanedTasks = [];
    for (let i = 0; i < rawTasks.length; i++) {
      const item = rawTasks[i];
      const taskLabel = isBatchRequest ? `Task ${i + 1}: ` : '';

      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        return res.status(400).json({
          message: `${taskLabel}Invalid task format.`,
        });
      }

      const { title, description } = item;

      // Title must be provided as non-empty text
      if (typeof title !== 'string' || !title.trim()) {
        return res.status(400).json({
          message: `${taskLabel}Task title is required.`,
        });
      }

      // Description is optional, but if sent it must be text
      if (
        description !== undefined &&
        description !== null &&
        typeof description !== 'string'
      ) {
        return res.status(400).json({
          message: `${taskLabel}Task description must be text.`,
        });
      }

      cleanedTasks.push({
        title: title.trim(),
        description: typeof description === 'string' ? description.trim() : '',
      });
    }

    // Prepare parameterized SQL queries (SQLite sets default status 'Pending' and created_at)
    const insertTask = db.prepare(
      'INSERT INTO Tasks (user_id, title, description) VALUES (?, ?, ?)'
    );
    const selectTask = db.prepare(
      'SELECT id, user_id, title, description, status, created_at FROM Tasks WHERE id = ?'
    );

    if (isBatchRequest) {
      // Use a database transaction so either all tasks are saved or none are saved
      const insertMultipleTasks = db.transaction((tasksList) => {
        const createdTasks = [];

        for (const task of tasksList) {
          const result = insertTask.run(userId, task.title, task.description);
          const createdTask = selectTask.get(result.lastInsertRowid);
          createdTasks.push(createdTask);
        }

        return createdTasks;
      });

      const createdTasks = insertMultipleTasks(cleanedTasks);

      return res.status(201).json({
        message: 'Tasks created successfully.',
        tasks: createdTasks,
      });
    }

    // Single-task insert
    const singleTask = cleanedTasks[0];
    const result = insertTask.run(
      userId,
      singleTask.title,
      singleTask.description
    );
    const newTask = selectTask.get(result.lastInsertRowid);

    return res.status(201).json({
      message: 'Task created successfully.',
      task: newTask,
    });
  } catch (error) {
    console.error('Create task error:', error);
    return res.status(500).json({
      message: 'Something went wrong while creating the task.',
    });
  }
});

// Get all tasks belonging to the logged-in user (newest first)
app.get('/api/tasks', (req, res) => {
  try {
    // Check that the user is logged in via their session
    const userId = req.session.userId;
    if (!userId) {
      return res.status(401).json({
        message: 'You must be logged in to view tasks.',
      });
    }

    // Fetch only this user's tasks, ordered newest first
    const tasks = db
      .prepare(
        'SELECT id, user_id, title, description, status, created_at FROM Tasks WHERE user_id = ? ORDER BY created_at DESC, id DESC'
      )
      .all(userId);

    // Return the tasks as a JSON array (empty array if no tasks exist)
    return res.status(200).json(tasks);
  } catch (error) {
    console.error('Get tasks error:', error);
    return res.status(500).json({
      message: 'Something went wrong while fetching tasks.',
    });
  }
});

// Update one task belonging to the logged-in user
app.put('/api/tasks/:id', (req, res) => {
  try {
    // Check that the user is logged in via their session
    const userId = req.session.userId;
    if (!userId) {
      return res.status(401).json({
        message: 'You must be logged in to update a task.',
      });
    }

    // Read and validate the task ID from the URL parameter
    const rawId = req.params.id;
    const taskId = Number(rawId);
    if (!/^\d+$/.test(rawId) || !Number.isInteger(taskId) || taskId <= 0) {
      return res.status(400).json({
        message: 'Invalid task ID. Task ID must be a positive integer.',
      });
    }

    const { title, description, status } = req.body || {};

    // Validate that title is provided and not empty
    if (typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({
        message: 'Task title is required.',
      });
    }

    // Description is optional, but if provided it must be a string
    if (
      description !== undefined &&
      description !== null &&
      typeof description !== 'string'
    ) {
      return res.status(400).json({
        message: 'Task description must be text.',
      });
    }

    // Validate that status is one of the three allowed values
    const allowedStatuses = ['Pending', 'In Progress', 'Completed'];
    if (typeof status !== 'string' || !allowedStatuses.includes(status.trim())) {
      return res.status(400).json({
        message: 'Status must be Pending, In Progress, or Completed.',
      });
    }

    const cleanedTitle = title.trim();
    const cleanedDescription =
      typeof description === 'string' ? description.trim() : '';
    const cleanedStatus = status.trim();

    // Update the task only if it matches both taskId and the logged-in userId
    const updateResult = db
      .prepare(
        'UPDATE Tasks SET title = ?, description = ?, status = ? WHERE id = ? AND user_id = ?'
      )
      .run(cleanedTitle, cleanedDescription, cleanedStatus, taskId, userId);

    // If no row was updated, the task either does not exist or belongs to another user
    if (updateResult.changes === 0) {
      return res.status(404).json({
        message: 'Task not found.',
      });
    }

    // Fetch the updated task to return in the response
    const updatedTask = db
      .prepare(
        'SELECT id, user_id, title, description, status, created_at FROM Tasks WHERE id = ? AND user_id = ?'
      )
      .get(taskId, userId);

    return res.status(200).json({
      message: 'Task updated successfully.',
      task: updatedTask,
    });
  } catch (error) {
    console.error('Update task error:', error);
    return res.status(500).json({
      message: 'Something went wrong while updating the task.',
    });
  }
});

// Delete one task belonging to the logged-in user
app.delete('/api/tasks/:id', (req, res) => {
  try {
    // Check that the user is logged in via their session
    const userId = req.session.userId;
    if (!userId) {
      return res.status(401).json({
        message: 'You must be logged in to delete a task.',
      });
    }

    // Read and validate the task ID from the URL parameter
    const rawId = req.params.id;
    const taskId = Number(rawId);
    if (!/^\d+$/.test(rawId) || !Number.isInteger(taskId) || taskId <= 0) {
      return res.status(400).json({
        message: 'Invalid task ID. Task ID must be a positive integer.',
      });
    }

    // Delete the task only if it matches both taskId and the logged-in userId
    const deleteResult = db
      .prepare('DELETE FROM Tasks WHERE id = ? AND user_id = ?')
      .run(taskId, userId);

    // If no row was deleted, the task either does not exist or belongs to another user
    if (deleteResult.changes === 0) {
      return res.status(404).json({
        message: 'Task not found.',
      });
    }

    return res.status(200).json({
      message: 'Task deleted successfully.',
    });
  } catch (error) {
    console.error('Delete task error:', error);
    return res.status(500).json({
      message: 'Something went wrong while deleting the task.',
    });
  }
});

// Start the server
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server is running at http://localhost:${PORT}`);
});
