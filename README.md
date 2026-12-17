# Student Task Manager

A full-stack web application where students can register, log in, and manage their personal tasks.

> **Project Status:** Planning and setup phase. All application features listed below are **planned** and not yet completed.

---

## Planned Features

- **User Authentication (Planned):** Register a new account, log in, and log out securely.
- **Protected Dashboard (Planned):** Restrict the task dashboard so only logged-in students can view it.
- **Task Management (Planned):** Add, view, edit, and delete personal tasks.
- **Task Status Tracking (Planned):** Mark tasks as `pending` or `completed`.
- **Search and Filter (Planned):** Search tasks by keyword and filter them by status.
- **Dashboard Summary (Planned):** Display quick counts of total, pending, and completed tasks.

---

## Technology Stack

- **Frontend:** HTML, CSS, JavaScript
- **Backend:** Node.js, Express.js
- **Database:** SQLite with `better-sqlite3`
- **Authentication:** `bcryptjs` (password hashing) and `express-session` (session management)
- **Configuration:** `dotenv`
- **CORS:** `cors`
- **Tools:** Antigravity, Git, and GitHub

---

## Project Structure

All frontend files live directly inside the `public/` folder, and backend and configuration files sit at the project root.

```text
student-task-manager/
├── public/
│   ├── index.html
│   ├── dashboard.html
│   ├── style.css
│   ├── auth.js
│   └── dashboard.js
├── db.js
├── server.js
├── .env
├── .env.example
├── .gitignore
├── README.md
├── package.json
└── package-lock.json
```

---

## Database Design

The application uses an SQLite database with two tables: `Users` and `Tasks`.

### `Users` Table

| Column | Type / Key | Description |
| :--- | :--- | :--- |
| `id` | Primary Key | Unique identifier for each student |
| `name` | Text | Student's display name |
| `email` | Text | Student's unique email address |
| `password_hash` | Text | Hashed password created with `bcryptjs` |

### `Tasks` Table

| Column | Type / Key | Description |
| :--- | :--- | :--- |
| `id` | Primary Key | Unique identifier for each task |
| `user_id` | Foreign Key | References `Users.id` to link a task to its owner |
| `title` | Text | Short title of the task |
| `description` | Text | Additional details about the task |
| `status` | Text | Task state (`pending` or `completed`) |
| `created_at` | Timestamp | Date and time when the task was created |

### Relationships and Access Rules

- **One-to-Many Relationship:** One user can create and own many tasks, while each task belongs to a single user via `user_id`.
- **Session-Based Ownership:** Users must only access, update, or delete their own tasks. The backend reads the logged-in user ID from the active session (`express-session`) rather than trusting client-sent user IDs.

---

## Application Workflow

1. **Registration:** A new student opens `index.html`, enters their name, email, and password, and submits the registration form. The backend hashes the password and stores the account in `Users`.
2. **Login:** The student logs in with their email and password. The backend verifies the password and creates a session cookie.
3. **Protected Dashboard:** The browser redirects to `dashboard.html`. On load, `dashboard.js` checks the active session via the backend. Unauthenticated visitors are sent back to `index.html`.
4. **Task Management:** While logged in, the student views their task summary, creates new tasks, edits existing ones, toggles tasks between `pending` and `completed`, searches or filters the list, and deletes tasks they no longer need.
5. **Logout:** The student clicks logout, which destroys the server session and returns them to `index.html`.

---

## Planned API Endpoints

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `POST` | `/api/register` | Create a new student account with a hashed password |
| `POST` | `/api/login` | Verify credentials and start an authenticated session |
| `POST` | `/api/logout` | End the current session and clear authentication |
| `GET` | `/api/me` | Return the currently logged-in student's details |
| `GET` | `/api/tasks` | Fetch all tasks belonging to the logged-in student |
| `POST` | `/api/tasks` | Create a new task linked to the logged-in student |
| `PUT` | `/api/tasks/:id` | Update a task owned by the logged-in student |
| `DELETE` | `/api/tasks/:id` | Delete a task owned by the logged-in student |

---

## Environment Variables

Create a `.env` file in the root folder (using `.env.example` as a guide) with the following variables:

- `PORT=3000` — Port number for the Express backend server.
- `SESSION_SECRET` — A private, random string used by `express-session` to sign session cookies.

> Keep `.env` private and make sure it is listed in `.gitignore` so secrets are never pushed to GitHub.

---

## Installation & Running the Project

### 1. Initialize and Install Dependencies

Run these commands from the `student-task-manager/` root directory:

```bash
npm init -y
npm install express cors better-sqlite3 bcryptjs express-session dotenv
```

### 2. Start the Backend Server

Start the Express API server with:

```bash
node server.js
```

### 3. Run the Frontend with Live Server

Open `public/index.html` using the **Live Server** extension in your editor.

- **Important CORS Note:** Live Server does not always use the same port on every computer. Check the exact URL shown in your browser's address bar when Live Server opens (for example, the protocol, host, and port assigned on your machine) and configure your backend CORS settings to allow that exact frontend origin with credentials enabled. Do not assume a single universal frontend port across different machines.

---

## Basic Git and GitHub Workflow

Use Git to track your progress and back up your work to GitHub:

1. **Check changed files:**
   ```bash
   git status
   ```
2. **Stage your changes:**
   ```bash
   git add .
   ```
3. **Commit with a clear message:**
   ```bash
   git commit -m "Describe what you built or updated"
   ```
4. **Push to GitHub:**
   ```bash
   git push origin main
   ```
5. **Pull latest changes (when working across devices):**
   ```bash
   git pull origin main
   ```

> Ensure `.gitignore` excludes `node_modules/`, `.env`, and any local SQLite database files before committing.

---

## Development Phases

1. **Phase 1 — Project Setup:** Initialize npm, install packages, configure `.env`, `.env.example`, and `.gitignore`, and set up the folder structure.
2. **Phase 2 — Database Setup:** Configure SQLite in `db.js` and define the `Users` and `Tasks` tables with the `user_id` foreign key.
3. **Phase 3 — Authentication Backend:** Set up `express-session`, `cors`, and the `/api/register`, `/api/login`, `/api/logout`, and `/api/me` routes.
4. **Phase 4 — Tasks Backend:** Build `/api/tasks` CRUD endpoints with session checks so users only read or modify their own tasks.
5. **Phase 5 — Frontend Pages & Logic:** Build `index.html`, `dashboard.html`, `style.css`, `auth.js`, and `dashboard.js`, and connect them to the backend API.
6. **Phase 6 — Testing & Polish:** Verify all flows, error handling, responsiveness, and session security.

---

## Testing Checklist

- [ ] **Registration:** New student can register; duplicate emails are rejected cleanly.
- [ ] **Login & Session:** Valid credentials log in and keep the session active across page refreshes.
- [ ] **Protected Route:** Opening `dashboard.html` while logged out redirects to `index.html`.
- [ ] **Create Task:** Logged-in student can add a task and see it appear immediately.
- [ ] **Edit & Status Toggle:** Student can edit task details and switch status between `pending` and `completed`.
- [ ] **Delete Task:** Student can delete a task and confirm it stays removed after reload.
- [ ] **Search & Filter:** Search bar and status filters accurately narrow down displayed tasks.
- [ ] **Task Summary:** Dashboard counts match the actual total, pending, and completed tasks.
- [ ] **Task Ownership:** A second registered user cannot view, edit, or delete the first user's tasks.
- [ ] **Logout:** Logging out clears the session and blocks access to `/api/tasks` and `dashboard.html`.
