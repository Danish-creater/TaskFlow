const router = require('express').Router();
const { body, validationResult } = require('express-validator');
const db = require('../db');
const { auth, projectAccess } = require('../middleware/auth');

// Get all projects for user
router.get('/', auth, async (req, res) => {
  try {
    const ownedProjects = await db.projects.find({ ownerId: req.user._id });
    const memberships = await db.members.find({ userId: req.user._id });
    const memberProjectIds = memberships.map(m => m.projectId);
    const memberProjects = memberProjectIds.length
      ? await db.projects.find({ _id: { $in: memberProjectIds } })
      : [];

    const allProjects = [...ownedProjects, ...memberProjects];

    // Attach stats
    const enriched = await Promise.all(allProjects.map(async p => {
      const tasks = await db.tasks.find({ projectId: p._id });
      const members = await db.members.find({ projectId: p._id });
      const membership = memberships.find(m => m.projectId === p._id);
      return {
        ...p,
        role: p.ownerId === req.user._id ? 'admin' : membership?.role,
        taskCount: tasks.length,
        completedCount: tasks.filter(t => t.status === 'done').length,
        memberCount: members.length + 1,
      };
    }));

    res.json(enriched);
  } catch (e) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Create project
router.post('/', auth, [
  body('name').trim().notEmpty().withMessage('Name required'),
  body('description').optional().trim(),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  try {
    const project = await db.projects.insert({
      name: req.body.name,
      description: req.body.description || '',
      ownerId: req.user._id,
      createdAt: new Date().toISOString(),
    });
    res.status(201).json({ ...project, role: 'admin', taskCount: 0, completedCount: 0, memberCount: 1 });
  } catch {
    res.status(500).json({ error: 'Server error' });
  }
});

// Get single project
router.get('/:projectId', auth, projectAccess(), async (req, res) => {
  try {
    const tasks = await db.tasks.find({ projectId: req.params.projectId });
    const members = await db.members.find({ projectId: req.params.projectId });

    // Enrich members with user info
    const enrichedMembers = await Promise.all(members.map(async m => {
      const user = await db.users.findOne({ _id: m.userId });
      return { ...m, name: user?.name, email: user?.email };
    }));

    // Add owner
    const owner = await db.users.findOne({ _id: req.project.ownerId });

    res.json({
      ...req.project,
      role: req.memberRole,
      tasks,
      members: enrichedMembers,
      owner: { id: owner._id, name: owner.name, email: owner.email },
    });
  } catch {
    res.status(500).json({ error: 'Server error' });
  }
});

// Update project (admin only)
router.put('/:projectId', auth, projectAccess('admin'), [
  body('name').optional().trim().notEmpty(),
  body('description').optional().trim(),
], async (req, res) => {
  const { name, description } = req.body;
  const update = {};
  if (name) update.name = name;
  if (description !== undefined) update.description = description;
  await db.projects.update({ _id: req.params.projectId }, { $set: update });
  res.json({ ...req.project, ...update });
});

// Delete project (owner only)
router.delete('/:projectId', auth, projectAccess('admin'), async (req, res) => {
  if (req.project.ownerId !== req.user._id)
    return res.status(403).json({ error: 'Only owner can delete project' });
  await db.projects.remove({ _id: req.params.projectId });
  await db.tasks.remove({ projectId: req.params.projectId }, { multi: true });
  await db.members.remove({ projectId: req.params.projectId }, { multi: true });
  res.json({ message: 'Project deleted' });
});

// Add member
router.post('/:projectId/members', auth, projectAccess('admin'), [
  body('email').isEmail().normalizeEmail(),
  body('role').isIn(['admin', 'member']),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { email, role } = req.body;
  try {
    const user = await db.users.findOne({ email });
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (user._id === req.project.ownerId)
      return res.status(400).json({ error: 'User is already the owner' });

    const existing = await db.members.findOne({ projectId: req.params.projectId, userId: user._id });
    if (existing) return res.status(409).json({ error: 'Already a member' });

    const member = await db.members.insert({
      projectId: req.params.projectId,
      userId: user._id,
      role,
      joinedAt: new Date().toISOString(),
    });
    res.status(201).json({ ...member, name: user.name, email: user.email });
  } catch {
    res.status(500).json({ error: 'Server error' });
  }
});

// Remove member
router.delete('/:projectId/members/:userId', auth, projectAccess('admin'), async (req, res) => {
  await db.members.remove({ projectId: req.params.projectId, userId: req.params.userId });
  res.json({ message: 'Member removed' });
});

module.exports = router;
