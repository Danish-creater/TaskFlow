# TaskFlow — Project Management App

A full-stack project management web app with role-based access control (Admin/Member), real-time Kanban board, and team collaboration.

## Features

- **Authentication** — Signup/Login with JWT tokens
- **Projects** — Create, manage, and delete projects
- **Role-Based Access** — Admin (full control) / Member (create & edit tasks)
- **Kanban Board** — Drag tasks across: To Do → In Progress → Review → Done
- **Task Management** — Title, description, priority, due date, assignee
- **Team Management** — Add/remove members, assign roles
- **Dashboard** — Stats: total tasks, in progress, completed, overdue, assigned to me

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Node.js + Express |
| Database | NeDB (embedded NoSQL, zero setup) |
| Auth | JWT + bcryptjs |
| Frontend | Vanilla HTML/CSS/JS (SPA) |

## Local Development

```bash
# Install dependencies
npm install

# Run the server
npm start

# Open browser at
http://localhost:3000
```

## Deploy to Railway

### Option 1: GitHub + Railway (Recommended)

1. Push this repo to GitHub:
```bash
git init
git add .
git commit -m "Initial commit"
git remote add origin https://github.com/YOUR_USERNAME/taskflow.git
git push -u origin main
```

2. Go to [railway.app](https://railway.app)
3. Click **New Project** → **Deploy from GitHub repo**
4. Select your repository
5. Add environment variables:
   - `JWT_SECRET` → any random long string (e.g. `openssl rand -base64 32`)
   - `PORT` → Railway sets this automatically
6. Click **Deploy** — your app will be live in ~2 minutes!

### Option 2: Railway CLI

```bash
npm install -g @railway/cli
railway login
railway init
railway up
railway domain  # Get your live URL
```

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | `3000` |
| `JWT_SECRET` | JWT signing secret | `taskflow-secret-key-change-in-production` |
| `DB_PATH` | Database files path | `./data` |

> ⚠️ **Always set a strong `JWT_SECRET` in production!**

## API Endpoints

### Auth
- `POST /api/auth/signup` — Register new user
- `POST /api/auth/login` — Login
- `GET /api/auth/me` — Get current user

### Projects
- `GET /api/projects` — List user's projects
- `POST /api/projects` — Create project
- `GET /api/projects/:id` — Get project details
- `PUT /api/projects/:id` — Update project (admin)
- `DELETE /api/projects/:id` — Delete project (owner)
- `POST /api/projects/:id/members` — Add member (admin)
- `DELETE /api/projects/:id/members/:uid` — Remove member (admin)

### Tasks
- `GET /api/projects/:id/tasks` — List tasks
- `POST /api/projects/:id/tasks` — Create task
- `PUT /api/projects/:id/tasks/:tid` — Update task
- `DELETE /api/projects/:id/tasks/:tid` — Delete task (admin)

### Dashboard
- `GET /api/dashboard/all` — Aggregated stats across all projects

## Demo Account

The app will have no pre-seeded data. Just sign up with any email and create your first project!
