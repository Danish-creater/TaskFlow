const jwt = require('jsonwebtoken');
const db = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || 'taskflow-secret-key-change-in-production';

const auth = async (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token provided' });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = await db.users.findOne({ _id: decoded.id });
    if (!user) return res.status(401).json({ error: 'User not found' });
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
};

const projectAccess = (requiredRole = null) => async (req, res, next) => {
  const projectId = req.params.projectId || req.body.projectId;
  if (!projectId) return res.status(400).json({ error: 'Project ID required' });

  const project = await db.projects.findOne({ _id: projectId });
  if (!project) return res.status(404).json({ error: 'Project not found' });

  // Owner always has full access
  if (project.ownerId === req.user._id) {
    req.project = project;
    req.memberRole = 'admin';
    return next();
  }

  const member = await db.members.findOne({ projectId, userId: req.user._id });
  if (!member) return res.status(403).json({ error: 'Access denied' });

  if (requiredRole === 'admin' && member.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }

  req.project = project;
  req.memberRole = member.role;
  next();
};

module.exports = { auth, projectAccess, JWT_SECRET };
