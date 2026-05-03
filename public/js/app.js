/* ============ STATE ============ */
const state = {
  token: localStorage.getItem('tf_token'),
  user: null,
  currentProject: null,
  projectMembers: [],
};

/* ============ API HELPER ============ */
const api = async (method, path, body) => {
  const opts = {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
    },
  };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch('/api' + path, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw data;
  return data;
};

/* ============ DOM HELPERS ============ */
const $ = id => document.getElementById(id);
const setError = (id, msg) => {
  const el = $(id);
  if (!el) return;
  el.textContent = msg;
  el.classList.toggle('show', !!msg);
};
const setLoading = (btn, loading, text = 'Loading...') => {
  btn.disabled = loading;
  btn.dataset.originalText = btn.dataset.originalText || btn.textContent;
  btn.textContent = loading ? text : btn.dataset.originalText;
};

/* ============ SCREENS ============ */
const showScreen = id => {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  $(id).classList.add('active');
};
const showView = id => {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  $(id).classList.add('active');
  $('topbar-title').textContent = {
    'dashboard-view': 'Dashboard',
    'projects-view': 'Projects',
    'project-view': state.currentProject?.name || 'Project',
  }[id] || '';
  document.querySelectorAll('.nav-item').forEach(n => {
    n.classList.toggle('active', n.dataset.view === id.replace('-view', ''));
  });
  closeSidebar();
};

/* ============ AUTH ============ */
// Tab switching
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
    btn.classList.add('active');
    $(`${btn.dataset.tab}-tab`).classList.add('active');
  });
});

$('login-btn').addEventListener('click', async () => {
  const btn = $('login-btn');
  setError('login-error', '');
  const email = $('login-email').value.trim();
  const password = $('login-password').value;
  if (!email || !password) return setError('login-error', 'Please fill all fields');
  setLoading(btn, true, 'Signing in...');
  try {
    const data = await api('POST', '/auth/login', { email, password });
    onLogin(data);
  } catch (e) {
    setError('login-error', e.error || 'Login failed');
  } finally {
    setLoading(btn, false);
  }
});

$('signup-btn').addEventListener('click', async () => {
  const btn = $('signup-btn');
  setError('signup-error', '');
  const name = $('signup-name').value.trim();
  const email = $('signup-email').value.trim();
  const password = $('signup-password').value;
  if (!name || !email || !password) return setError('signup-error', 'Please fill all fields');
  setLoading(btn, true, 'Creating account...');
  try {
    const data = await api('POST', '/auth/signup', { name, email, password });
    onLogin(data);
  } catch (e) {
    const msg = e.errors?.[0]?.msg || e.error || 'Signup failed';
    setError('signup-error', msg);
  } finally {
    setLoading(btn, false);
  }
});

// Allow Enter key in auth forms
['login-email', 'login-password'].forEach(id => {
  $(id)?.addEventListener('keydown', e => { if (e.key === 'Enter') $('login-btn').click(); });
});
['signup-name', 'signup-email', 'signup-password'].forEach(id => {
  $(id)?.addEventListener('keydown', e => { if (e.key === 'Enter') $('signup-btn').click(); });
});

const onLogin = ({ token, user }) => {
  state.token = token;
  state.user = user;
  localStorage.setItem('tf_token', token);
  showScreen('app-shell');
  setUserUI(user);
  loadDashboard();
  showView('dashboard-view');
};

$('logout-btn').addEventListener('click', () => {
  state.token = null;
  state.user = null;
  localStorage.removeItem('tf_token');
  showScreen('auth-screen');
});

const setUserUI = user => {
  const initial = (user.name || '?')[0].toUpperCase();
  $('sidebar-avatar').textContent = initial;
  $('sidebar-name').textContent = user.name;
  const hour = new Date().getHours();
  $('greeting-time').textContent = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
  $('greeting-name').textContent = user.name.split(' ')[0];
};

/* ============ SIDEBAR ============ */
const closeSidebar = () => $('sidebar').classList.remove('open');
$('menu-toggle').addEventListener('click', () => $('sidebar').classList.toggle('open'));
$('sidebar-close').addEventListener('click', closeSidebar);
document.querySelectorAll('.nav-item').forEach(item => {
  item.addEventListener('click', e => {
    e.preventDefault();
    const view = item.dataset.view;
    if (view === 'dashboard') loadDashboard(), showView('dashboard-view');
    else if (view === 'projects') loadProjects(), showView('projects-view');
  });
});

/* ============ DASHBOARD ============ */
const loadDashboard = async () => {
  try {
    const data = await api('GET', '/dashboard/all');
    const s = data.stats;
    $('stat-total').textContent = s.total;
    $('stat-progress').textContent = s.in_progress;
    $('stat-done').textContent = s.done;
    $('stat-overdue').textContent = s.overdue;
    $('stat-mine').textContent = s.myTasks;

    const container = $('dashboard-tasks');
    if (!data.tasks.length) {
      container.innerHTML = '<div class="empty-state"><h4>No tasks yet</h4><p>Create a project and add some tasks to get started.</p></div>';
      return;
    }
    container.innerHTML = data.tasks.slice(0, 10).map(t => `
      <div class="task-row">
        <div class="priority-dot ${t.priority}"></div>
        <div class="task-row-title">${escHtml(t.title)}</div>
        ${t.dueDate ? `<span class="task-due ${isOverdue(t) ? 'overdue' : ''}">${fmtDate(t.dueDate)}</span>` : ''}
        <span class="status-badge ${t.status}">${statusLabel(t.status)}</span>
      </div>
    `).join('');
  } catch { }
};

/* ============ PROJECTS ============ */
const loadProjects = async () => {
  const grid = $('projects-grid');
  grid.innerHTML = '<div class="loading-state">Loading projects...</div>';
  try {
    const projects = await api('GET', '/projects');
    if (!projects.length) {
      grid.innerHTML = '<div class="empty-state"><h4>No projects yet</h4><p>Create your first project to get started.</p></div>';
      return;
    }
    grid.innerHTML = projects.map(p => {
      const pct = p.taskCount ? Math.round((p.completedCount / p.taskCount) * 100) : 0;
      return `
        <div class="project-card" data-id="${p._id}">
          <div class="project-name">${escHtml(p.name)}</div>
          <div class="project-desc">${escHtml(p.description || 'No description')}</div>
          <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
          <div class="project-meta">
            <div class="project-stats">
              <span class="pstat"><strong>${p.taskCount}</strong> tasks</span>
              <span class="pstat"><strong>${p.memberCount}</strong> members</span>
            </div>
            <span class="role-badge ${p.role}">${p.role}</span>
          </div>
        </div>
      `;
    }).join('');
    grid.querySelectorAll('.project-card').forEach(card => {
      card.addEventListener('click', () => openProject(card.dataset.id));
    });
  } catch {
    grid.innerHTML = '<div class="empty-state">Failed to load projects.</div>';
  }
};

const openProject = async id => {
  try {
    const project = await api('GET', `/projects/${id}`);
    state.currentProject = project;
    state.projectMembers = project.members || [];

    $('project-title').textContent = project.name;
    $('project-desc').textContent = project.description || '';

    // Show/hide admin controls
    const isAdmin = project.role === 'admin';
    $('new-task-btn').style.display = 'inline-flex';
    $('manage-members-btn').style.display = isAdmin ? 'inline-flex' : 'none';

    renderKanban(project.tasks || []);
    showView('project-view');
  } catch (e) {
    alert('Could not load project');
  }
};

const renderKanban = tasks => {
  const statuses = ['todo', 'in_progress', 'review', 'done'];
  statuses.forEach(s => {
    const col = $(`tasks-${s}`);
    const count = tasks.filter(t => t.status === s);
    $(`count-${s}`).textContent = count.length;
    if (!count.length) {
      col.innerHTML = '<div style="text-align:center;padding:20px;color:var(--text-dim);font-size:12px">Empty</div>';
      return;
    }
    col.innerHTML = count.map(t => `
      <div class="task-card" data-id="${t._id}">
        <div style="display:flex;align-items:flex-start;gap:6px;margin-bottom:4px">
          <div class="priority-dot ${t.priority}" style="margin-top:4px;flex-shrink:0"></div>
          <div class="task-title">${escHtml(t.title)}</div>
        </div>
        ${t.description ? `<div class="task-desc">${escHtml(t.description)}</div>` : ''}
        <div class="task-footer">
          ${t.assigneeName ? `<div class="task-assignee"><div class="assignee-dot">${t.assigneeName[0].toUpperCase()}</div>${escHtml(t.assigneeName)}</div>` : '<span></span>'}
          ${t.dueDate ? `<span class="task-due ${isOverdue(t) ? 'overdue' : ''}">${fmtDate(t.dueDate)}</span>` : ''}
        </div>
      </div>
    `).join('');
  });

  // Task card click → edit
  document.querySelectorAll('#kanban-board .task-card').forEach(card => {
    card.addEventListener('click', () => {
      const task = tasks.find(t => t._id === card.dataset.id);
      if (task) openTaskModal(task);
    });
  });
};

/* ============ PROJECT MODAL ============ */
$('new-project-btn').addEventListener('click', () => {
  $('proj-name').value = '';
  $('proj-desc').value = '';
  setError('proj-error', '');
  openModal('project-modal');
});

$('create-project-btn').addEventListener('click', async () => {
  const btn = $('create-project-btn');
  const name = $('proj-name').value.trim();
  const description = $('proj-desc').value.trim();
  if (!name) return setError('proj-error', 'Project name is required');
  setLoading(btn, true, 'Creating...');
  try {
    await api('POST', '/projects', { name, description });
    closeModal();
    loadProjects();
    showView('projects-view');
  } catch (e) {
    setError('proj-error', e.error || 'Failed to create project');
  } finally {
    setLoading(btn, false);
  }
});

/* ============ TASK MODAL ============ */
let editingTaskId = null;

const openTaskModal = (task = null) => {
  editingTaskId = task?._id || null;
  $('task-modal-title').textContent = task ? 'Edit Task' : 'New Task';
  $('save-task-btn').textContent = task ? 'Save Changes' : 'Create Task';
  $('task-title').value = task?.title || '';
  $('task-desc').value = task?.description || '';
  $('task-status').value = task?.status || 'todo';
  $('task-priority').value = task?.priority || 'medium';
  $('task-due').value = task?.dueDate ? task.dueDate.split('T')[0] : '';
  setError('task-error', '');

  // Populate assignee options
  const sel = $('task-assignee');
  sel.innerHTML = '<option value="">Unassigned</option>';
  const allMembers = [
    ...(state.currentProject?.owner ? [{ userId: state.currentProject.owner.id, name: state.currentProject.owner.name }] : []),
    ...state.projectMembers.map(m => ({ userId: m.userId, name: m.name }))
  ];
  allMembers.forEach(m => {
    const opt = document.createElement('option');
    opt.value = m.userId;
    opt.textContent = m.name;
    if (task?.assigneeId === m.userId) opt.selected = true;
    sel.appendChild(opt);
  });

  openModal('task-modal');
};

$('new-task-btn').addEventListener('click', () => openTaskModal());

$('save-task-btn').addEventListener('click', async () => {
  const btn = $('save-task-btn');
  const title = $('task-title').value.trim();
  if (!title) return setError('task-error', 'Task title is required');
  const payload = {
    title,
    description: $('task-desc').value.trim(),
    status: $('task-status').value,
    priority: $('task-priority').value,
    dueDate: $('task-due').value || null,
    assigneeId: $('task-assignee').value || null,
  };
  setLoading(btn, true, 'Saving...');
  try {
    const pid = state.currentProject._id;
    if (editingTaskId) {
      await api('PUT', `/projects/${pid}/tasks/${editingTaskId}`, payload);
    } else {
      await api('POST', `/projects/${pid}/tasks`, payload);
    }
    closeModal();
    await openProject(pid);
  } catch (e) {
    setError('task-error', e.error || 'Failed to save task');
  } finally {
    setLoading(btn, false);
  }
});

/* ============ MEMBERS MODAL ============ */
$('manage-members-btn').addEventListener('click', () => {
  renderMembersList();
  setError('invite-error', '');
  $('invite-email').value = '';
  openModal('members-modal');
});

const renderMembersList = () => {
  const container = $('members-list');
  const p = state.currentProject;
  const owner = p.owner;
  const rows = [
    `<div class="member-row">
      <div class="member-avatar">${owner.name[0].toUpperCase()}</div>
      <div class="member-info">
        <div class="member-name">${escHtml(owner.name)} <span class="role-badge admin">Owner</span></div>
        <div class="member-email">${escHtml(owner.email)}</div>
      </div>
    </div>`,
    ...state.projectMembers.map(m => `
      <div class="member-row" data-uid="${m.userId}">
        <div class="member-avatar" style="background:var(--surface3);color:var(--text)">${(m.name || '?')[0].toUpperCase()}</div>
        <div class="member-info">
          <div class="member-name">${escHtml(m.name || 'Unknown')} <span class="role-badge ${m.role}">${m.role}</span></div>
          <div class="member-email">${escHtml(m.email || '')}</div>
        </div>
        <button class="remove-btn" data-uid="${m.userId}" title="Remove">✕</button>
      </div>
    `)
  ];
  container.innerHTML = rows.join('');
  container.querySelectorAll('.remove-btn').forEach(btn => {
    btn.addEventListener('click', () => removeMember(btn.dataset.uid));
  });
};

const removeMember = async uid => {
  if (!confirm('Remove this member?')) return;
  try {
    await api('DELETE', `/projects/${state.currentProject._id}/members/${uid}`);
    state.projectMembers = state.projectMembers.filter(m => m.userId !== uid);
    renderMembersList();
  } catch { alert('Failed to remove member'); }
};

$('add-member-btn').addEventListener('click', async () => {
  const btn = $('add-member-btn');
  const email = $('invite-email').value.trim();
  const role = $('invite-role').value;
  if (!email) return setError('invite-error', 'Email required');
  setLoading(btn, true, 'Adding...');
  try {
    const member = await api('POST', `/projects/${state.currentProject._id}/members`, { email, role });
    state.projectMembers.push(member);
    $('invite-email').value = '';
    setError('invite-error', '');
    renderMembersList();
  } catch (e) {
    setError('invite-error', e.error || 'Failed to add member');
  } finally {
    setLoading(btn, false);
  }
});

/* ============ MODAL HELPERS ============ */
const openModal = id => {
  $('modal-overlay').classList.add('active');
  document.querySelectorAll('.modal').forEach(m => m.classList.remove('active'));
  $(id).classList.add('active');
};
const closeModal = () => {
  $('modal-overlay').classList.remove('active');
  document.querySelectorAll('.modal').forEach(m => m.classList.remove('active'));
};
$('modal-overlay').addEventListener('click', e => { if (e.target === $('modal-overlay')) closeModal(); });
document.querySelectorAll('.modal-close, .modal-cancel').forEach(btn => {
  btn.addEventListener('click', closeModal);
});

/* ============ NAVIGATION ============ */
$('back-to-projects').addEventListener('click', () => { loadProjects(); showView('projects-view'); });

/* ============ UTILS ============ */
const escHtml = s => (s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const fmtDate = d => { if (!d) return ''; const dt = new Date(d); return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
const isOverdue = t => t.dueDate && new Date(t.dueDate) < new Date() && t.status !== 'done';
const statusLabel = s => ({ todo: 'To Do', in_progress: 'In Progress', review: 'Review', done: 'Done' }[s] || s);

/* ============ INIT ============ */
const init = async () => {
  if (!state.token) { showScreen('auth-screen'); return; }
  try {
    const user = await api('GET', '/auth/me');
    state.user = user;
    showScreen('app-shell');
    setUserUI(user);
    loadDashboard();
    showView('dashboard-view');
  } catch {
    state.token = null;
    localStorage.removeItem('tf_token');
    showScreen('auth-screen');
  }
};

init();
