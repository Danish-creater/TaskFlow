const router = require('express').Router({ mergeParams: true });
const { body, validationResult } = require('express-validator');
const db = require('../db');
const { auth, projectAccess } = require('../middleware/auth');

// Get all tasks in project
router.get('/', auth, projectAccess(), async (req, res) => {
  try {
    const tasks = await db.tasks.find({ projectId: req.params.projectId });
    const enriched = await Promise.all(tasks.map(async t => {
      if (t.assigneeId) {
        const user = await db.users.findOne({ _id: t.assigneeId });
        return { ...t, assigneeName: user?.name };
      }
      return t;
    }));
    res.json(enriched);
  } catch {
    res.status(500).json({ error: 'Server error' });
  }
});

// Create task
router.post('/', auth, projectAccess(), [
  body('title').trim().notEmpty().withMessage('Title required'),
  body('description').optional().trim(),
  body('status').optional().isIn(['todo', 'in_progress', 'review', 'done']),
  body('priority').optional().isIn(['low', 'medium', 'high']),
  body('dueDate').optional().isISO8601(),
  body('assigneeId').optional(),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  try {
    const task = await db.tasks.insert({
      projectId: req.params.projectId,
      title: req.body.title,
      description: req.body.description || '',
      status: req.body.status || 'todo',
      priority: req.body.priority || 'medium',
      dueDate: req.body.dueDate || null,
      assigneeId: req.body.assigneeId || null,
      createdBy: req.user._id,
      createdAt: new Date().toISOString(),
    });

    let assigneeName = null;
    if (task.assigneeId) {
      const u = await db.users.findOne({ _id: task.assigneeId });
      assigneeName = u?.name;
    }

    res.status(201).json({ ...task, assigneeName });
  } catch {
    res.status(500).json({ error: 'Server error' });
  }
});

// Update task
router.put('/:taskId', auth, projectAccess(), async (req, res) => {
  try {
    const task = await db.tasks.findOne({ _id: req.params.taskId, projectId: req.params.projectId });
    if (!task) return res.status(404).json({ error: 'Task not found' });

    const allowed = ['title', 'description', 'status', 'priority', 'dueDate', 'assigneeId'];
    const update = {};
    allowed.forEach(k => { if (req.body[k] !== undefined) update[k] = req.body[k]; });
    update.updatedAt = new Date().toISOString();

    await db.tasks.update({ _id: req.params.taskId }, { $set: update });

    let assigneeName = null;
    const updatedTask = { ...task, ...update };
    if (updatedTask.assigneeId) {
      const u = await db.users.findOne({ _id: updatedTask.assigneeId });
      assigneeName = u?.name;
    }
    res.json({ ...updatedTask, assigneeName });
  } catch {
    res.status(500).json({ error: 'Server error' });
  }
});

// Delete task (admin only)
router.delete('/:taskId', auth, projectAccess('admin'), async (req, res) => {
  await db.tasks.remove({ _id: req.params.taskId, projectId: req.params.projectId });
  res.json({ message: 'Task deleted' });
});

// Dashboard: get all tasks across all user's projects
router.get('/dashboard/all', auth, async (req, res) => {
  try {
    const ownedProjects = await db.projects.find({ ownerId: req.user._id });
    const memberships = await db.members.find({ userId: req.user._id });
    const allProjectIds = [
      ...ownedProjects.map(p => p._id),
      ...memberships.map(m => m.projectId)
    ];

    const tasks = allProjectIds.length
      ? await db.tasks.find({ projectId: { $in: allProjectIds } })
      : [];

    const now = new Date();
    const stats = {
      total: tasks.length,
      todo: tasks.filter(t => t.status === 'todo').length,
      in_progress: tasks.filter(t => t.status === 'in_progress').length,
      review: tasks.filter(t => t.status === 'review').length,
      done: tasks.filter(t => t.status === 'done').length,
      overdue: tasks.filter(t => t.dueDate && new Date(t.dueDate) < now && t.status !== 'done').length,
      myTasks: tasks.filter(t => t.assigneeId === req.user._id).length,
    };

    res.json({ stats, tasks: tasks.slice(0, 20) });
  } catch {
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
