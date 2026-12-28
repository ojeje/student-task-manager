const API_BASE_URL = `http://${window.location.hostname || 'localhost'}:3000`;

// Grab existing elements from public/dashboard.html
const userNameEl = document.getElementById('user-name');
const logoutBtn = document.getElementById('logout-btn');
const dashboardMessage = document.getElementById('dashboard-message');

// Summary count elements
const totalTasksCountEl = document.getElementById('total-tasks-count');
const pendingTasksCountEl = document.getElementById('pending-tasks-count');
const inProgressTasksCountEl = document.getElementById(
  'in-progress-tasks-count'
);
const completedTasksCountEl = document.getElementById('completed-tasks-count');

// Add / Edit task form elements
const taskFormHeading = document.getElementById('task-form-heading');
const taskForm = document.getElementById('task-form');
const editingTaskIdInput = document.getElementById('editing-task-id');
const taskTitleInput = document.getElementById('task-title');
const taskDescriptionInput = document.getElementById('task-description');
const taskStatusGroup = document.getElementById('task-status-group');
const taskStatusSelect = document.getElementById('task-status');
const taskSubmitBtn = document.getElementById('task-submit-btn');
const cancelEditBtn = document.getElementById('cancel-edit-btn');

// Search, filter, and task list elements
const searchInput = document.getElementById('search-input');
const statusFilter = document.getElementById('status-filter');
const tasksShowingCountEl = document.getElementById('tasks-showing-count');
const emptyStateEl = document.getElementById('empty-state');
const taskListEl = document.getElementById('task-list');

// Store the logged-in user's tasks in memory for instant search and filtering
let allTasks = [];

// Show a success or error alert inside #dashboard-message
function showMessage(text, type) {
  dashboardMessage.textContent = text;
  dashboardMessage.className = 'message';

  if (type === 'success') {
    dashboardMessage.classList.add('message-success');
  } else {
    dashboardMessage.classList.add('message-error');
  }
}

// Clear #dashboard-message
function clearMessage() {
  dashboardMessage.textContent = '';
  dashboardMessage.className = 'message hidden';
}

// Format SQLite timestamps (e.g. "2026-12-18 19:30:00") into a readable local date
function formatDate(dateString) {
  if (!dateString) {
    return '';
  }

  const normalized = dateString.includes('T')
    ? dateString
    : `${dateString.replace(' ', 'T')}Z`;
  const parsedDate = new Date(normalized);

  if (Number.isNaN(parsedDate.getTime())) {
    return dateString;
  }

  return parsedDate.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// Return the matching CSS modifier suffix for a task status
function getStatusKey(status) {
  if (status === 'In Progress') {
    return 'in-progress';
  }
  if (status === 'Completed') {
    return 'completed';
  }
  return 'pending';
}

// Reset the form back to "Add New Task" mode
function resetTaskForm() {
  taskForm.reset();
  editingTaskIdInput.value = '';
  taskFormHeading.textContent = 'Add New Task';
  taskSubmitBtn.textContent = 'Add Task';
  taskStatusGroup.classList.add('hidden');
  cancelEditBtn.classList.add('hidden');
}

// Populate the form to edit an existing task
function startEditTask(task) {
  clearMessage();
  editingTaskIdInput.value = String(task.id);
  taskTitleInput.value = task.title;
  taskDescriptionInput.value = task.description || '';
  taskStatusSelect.value = task.status;

  taskFormHeading.textContent = 'Edit Task';
  taskSubmitBtn.textContent = 'Save Changes';
  taskStatusGroup.classList.remove('hidden');
  cancelEditBtn.classList.remove('hidden');

  taskForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
  taskTitleInput.focus();
}

// 1. Check whether the user has an active session via GET /api/me
async function checkSession() {
  try {
    const response = await fetch(`${API_BASE_URL}/api/me`, {
      method: 'GET',
      credentials: 'include',
    });

    if (response.status === 401 || !response.ok) {
      window.location.href = 'index.html';
      return false;
    }

    const data = await response.json();
    if (data.user && data.user.name) {
      userNameEl.textContent = data.user.name;
    }

    return true;
  } catch (error) {
    console.error('Session check error:', error);
    showMessage(
      'Unable to connect to the server. Make sure the backend is running.',
      'error'
    );
    return false;
  }
}

// 2. Fetch all tasks belonging to the logged-in user via GET /api/tasks
async function loadTasks() {
  try {
    const response = await fetch(`${API_BASE_URL}/api/tasks`, {
      method: 'GET',
      credentials: 'include',
    });

    if (response.status === 401) {
      window.location.href = 'index.html';
      return;
    }

    const data = await response.json().catch(() => []);

    if (!response.ok) {
      showMessage(data.message || 'Could not load tasks.', 'error');
      return;
    }

    allTasks = Array.isArray(data) ? data : [];
    updateSummaryCounts();
    renderFilteredTasks();
  } catch (error) {
    console.error('Load tasks error:', error);
    showMessage('Unable to load tasks. Please try refreshing the page.', 'error');
  }
}

// 7. Update the four dashboard summary cards using all tasks
function updateSummaryCounts() {
  const totalCount = allTasks.length;
  let pendingCount = 0;
  let inProgressCount = 0;
  let completedCount = 0;

  for (const task of allTasks) {
    if (task.status === 'Pending') {
      pendingCount += 1;
    } else if (task.status === 'In Progress') {
      inProgressCount += 1;
    } else if (task.status === 'Completed') {
      completedCount += 1;
    }
  }

  totalTasksCountEl.textContent = String(totalCount);
  pendingTasksCountEl.textContent = String(pendingCount);
  inProgressTasksCountEl.textContent = String(inProgressCount);
  completedTasksCountEl.textContent = String(completedCount);
}

// Safely build a single task card DOM element using textContent (no unsafe innerHTML)
function createTaskCard(task) {
  const statusKey = getStatusKey(task.status);

  const card = document.createElement('article');
  card.className = `task-card task-card-${statusKey}`;

  // Left side: title, status badge, description, and created date
  const mainDiv = document.createElement('div');
  mainDiv.className = 'task-main';

  const headerDiv = document.createElement('div');
  headerDiv.className = 'task-header';

  const titleEl = document.createElement('h3');
  titleEl.className = 'task-title';
  titleEl.textContent = task.title;

  const badgeEl = document.createElement('span');
  badgeEl.className = `status-badge status-${statusKey}`;
  badgeEl.textContent = task.status;

  headerDiv.appendChild(titleEl);
  headerDiv.appendChild(badgeEl);

  const descriptionEl = document.createElement('p');
  descriptionEl.className = 'task-description';
  descriptionEl.textContent = task.description || 'No description provided.';

  const dateEl = document.createElement('span');
  dateEl.className = 'task-date';
  dateEl.textContent = `Created: ${formatDate(task.created_at)}`;

  mainDiv.appendChild(headerDiv);
  mainDiv.appendChild(descriptionEl);
  mainDiv.appendChild(dateEl);

  // Right side: Edit and Delete buttons
  const actionsDiv = document.createElement('div');
  actionsDiv.className = 'task-actions';

  const editBtn = document.createElement('button');
  editBtn.type = 'button';
  editBtn.className = 'btn btn-edit';
  editBtn.textContent = 'Edit';
  editBtn.addEventListener('click', () => startEditTask(task));

  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'btn btn-delete';
  deleteBtn.textContent = 'Delete';
  deleteBtn.addEventListener('click', () => handleDeleteTask(task));

  actionsDiv.appendChild(editBtn);
  actionsDiv.appendChild(deleteBtn);

  card.appendChild(mainDiv);
  card.appendChild(actionsDiv);

  return card;
}

// 6. Filter tasks by search text and status, then render them in #task-list
function renderFilteredTasks() {
  const query = searchInput.value.trim().toLowerCase();
  const selectedStatus = statusFilter.value;

  const filteredTasks = allTasks.filter((task) => {
    const matchesStatus =
      selectedStatus === 'All' || task.status === selectedStatus;

    const titleText = (task.title || '').toLowerCase();
    const descriptionText = (task.description || '').toLowerCase();
    const matchesSearch =
      !query || titleText.includes(query) || descriptionText.includes(query);

    return matchesStatus && matchesSearch;
  });

  // Update the visible task count label
  tasksShowingCountEl.textContent =
    filteredTasks.length === 1 ? '1 task' : `${filteredTasks.length} tasks`;

  // Clear existing rendered task cards safely
  taskListEl.replaceChildren();

  if (filteredTasks.length === 0) {
    emptyStateEl.classList.remove('hidden');
    emptyStateEl.textContent =
      allTasks.length === 0
        ? 'No tasks found. Add a task above to get started.'
        : 'No tasks match your current search or filter.';
    return;
  }

  emptyStateEl.classList.add('hidden');

  for (const task of filteredTasks) {
    const taskCard = createTaskCard(task);
    taskListEl.appendChild(taskCard);
  }
}

// 3 & 4. Handle Add Task (POST /api/tasks) or Update Task (PUT /api/tasks/:id)
async function handleTaskFormSubmit(event) {
  event.preventDefault();
  clearMessage();

  const editingId = editingTaskIdInput.value;
  const title = taskTitleInput.value.trim();
  const description = taskDescriptionInput.value.trim();

  if (!title) {
    showMessage('Please enter a task title.', 'error');
    return;
  }

  taskSubmitBtn.disabled = true;

  try {
    let response;

    if (editingId) {
      // Update existing task with title, description, and status
      const status = taskStatusSelect.value;

      response = await fetch(`${API_BASE_URL}/api/tasks/${editingId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ title, description, status }),
      });
    } else {
      // Create a new task (backend defaults status to 'Pending')
      response = await fetch(`${API_BASE_URL}/api/tasks`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ title, description }),
      });
    }

    if (response.status === 401) {
      window.location.href = 'index.html';
      return;
    }

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      showMessage(data.message || 'Could not save the task.', 'error');
      return;
    }

    resetTaskForm();
    showMessage(
      data.message ||
        (editingId ? 'Task updated successfully.' : 'Task created successfully.'),
      'success'
    );
    await loadTasks();
  } catch (error) {
    console.error('Save task error:', error);
    showMessage('Unable to connect to the server. Please try again.', 'error');
  } finally {
    taskSubmitBtn.disabled = false;
  }
}

// 5. Handle deleting a task via DELETE /api/tasks/:id
async function handleDeleteTask(task) {
  const confirmed = window.confirm(
    `Are you sure you want to delete "${task.title}"?`
  );

  if (!confirmed) {
    return;
  }

  clearMessage();

  try {
    const response = await fetch(`${API_BASE_URL}/api/tasks/${task.id}`, {
      method: 'DELETE',
      credentials: 'include',
    });

    if (response.status === 401) {
      window.location.href = 'index.html';
      return;
    }

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      showMessage(data.message || 'Could not delete the task.', 'error');
      return;
    }

    // If the user was editing this deleted task, reset the form
    if (editingTaskIdInput.value === String(task.id)) {
      resetTaskForm();
    }

    showMessage(data.message || 'Task deleted successfully.', 'success');
    await loadTasks();
  } catch (error) {
    console.error('Delete task error:', error);
    showMessage('Unable to connect to the server. Please try again.', 'error');
  }
}

// 8. Handle logging out via POST /api/logout
async function handleLogout() {
  clearMessage();
  logoutBtn.disabled = true;

  try {
    const response = await fetch(`${API_BASE_URL}/api/logout`, {
      method: 'POST',
      credentials: 'include',
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      showMessage(data.message || 'Could not log out. Please try again.', 'error');
      return;
    }

    window.location.href = 'index.html';
  } catch (error) {
    console.error('Logout error:', error);
    showMessage('Unable to connect to the server to log out.', 'error');
  } finally {
    logoutBtn.disabled = false;
  }
}

// Attach event listeners
taskForm.addEventListener('submit', handleTaskFormSubmit);
cancelEditBtn.addEventListener('click', () => {
  resetTaskForm();
  clearMessage();
});
searchInput.addEventListener('input', renderFilteredTasks);
statusFilter.addEventListener('change', renderFilteredTasks);
logoutBtn.addEventListener('click', handleLogout);

// Initialize dashboard on page load
async function initDashboard() {
  const isLoggedIn = await checkSession();
  if (isLoggedIn) {
    await loadTasks();
  }
}

initDashboard();
