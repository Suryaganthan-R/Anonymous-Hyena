import { mkdirSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { dirname, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

const superadminEmail = 'mistermanuniq@gmail.com'
const defaultDatabasePath = fileURLToPath(new URL('./data/anonymous-hyena.sqlite', import.meta.url))

const parseList = (value) => value ? JSON.parse(value) : []

const toUser = (row) => row && ({
  id: row.google_id,
  email: row.email,
  name: row.name,
  contactEmail: row.contact_email,
  bio: row.bio,
  avatarUrl: row.avatar_url,
  role: row.role,
  publicId: row.public_id,
  skills: parseList(row.skills),
  github: row.github_login ? {
    id: row.github_id,
    login: row.github_login,
    name: row.github_name,
    avatarUrl: row.github_avatar_url,
  } : null,
  createdAt: row.created_at,
})

const toSubmission = (row) => row && ({
  id: row.id,
  name: row.repo_name,
  repoOwner: row.repo_owner,
  repoUrl: row.repo_url,
  description: row.description,
  repositoryDescription: row.repository_description,
  category: row.category,
  defaultBranch: row.default_branch,
  pushedAt: row.pushed_at,
  status: row.status,
  submitterId: row.submitted_by,
  submitterName: row.submitter_name,
  submitterEmail: row.submitter_email,
  submitterGithub: row.submitter_github,
  reviewerId: row.reviewer_id,
  reviewNote: row.review_note,
  githubOrgRepoId: row.github_org_repo_id,
  githubOrgRepoName: row.github_org_repo_name,
  githubOrgRepoUrl: row.github_org_repo_url,
  githubSyncStatus: row.github_sync_status,
  githubSyncedAt: row.github_synced_at,
  hidden: Boolean(row.hidden),
  featured: Boolean(row.featured),
  createdAt: row.created_at,
  reviewedAt: row.reviewed_at,
})

const toNotification = (row) => row && ({
  id: row.id,
  kind: row.kind,
  message: row.message,
  submissionId: row.submission_id,
  createdAt: row.created_at,
  readAt: row.read_at,
})

const toInterest = (row) => row && ({
  userId: row.user_id,
  personId: row.public_id,
  name: row.name,
  email: row.email,
  githubUrl: row.github_url,
  message: row.message,
  status: row.status,
  createdAt: row.created_at,
})

const toInsights = (row) => row && ({
  stars: row.stars,
  openIssues: row.open_issues,
  contributors: row.contributors,
  languages: parseList(row.languages),
  statsFetchedAt: row.stats_fetched_at,
  statsAttemptedAt: row.stats_attempted_at,
  readmeHtml: row.readme_html,
  readmeFetchedAt: row.readme_fetched_at,
  readmeAttemptedAt: row.readme_attempted_at,
})

const trendingWindow = 14 * 24 * 60 * 60 * 1000

export const interestNotificationId = (submissionId, userId) => `interest:${submissionId}:${userId}`
export const statusNotificationId = (submissionId, userId) => `interest-status:${submissionId}:${userId}`

export class AppDatabase {
  constructor(filename = process.env.DATABASE_PATH || defaultDatabasePath) {
    const databasePath = filename === ':memory:' ? filename : resolve(filename)
    if (databasePath !== ':memory:') mkdirSync(dirname(databasePath), { recursive: true })
    this.connection = new DatabaseSync(databasePath)
    this.connection.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;')
    this.connection.exec(`
      CREATE TABLE IF NOT EXISTS users (
        google_id TEXT PRIMARY KEY,
        email TEXT NOT NULL,
        name TEXT NOT NULL,
        contact_email TEXT NOT NULL DEFAULT '',
        bio TEXT NOT NULL DEFAULT '',
        avatar_url TEXT NOT NULL DEFAULT '',
        role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'manager', 'admin', 'superadmin')),
        github_id TEXT UNIQUE,
        github_login TEXT,
        github_name TEXT,
        github_avatar_url TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS submissions (
        id TEXT PRIMARY KEY,
        repo_owner TEXT NOT NULL,
        repo_name TEXT NOT NULL,
        repo_url TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        repository_description TEXT NOT NULL DEFAULT '',
        category TEXT NOT NULL,
        default_branch TEXT NOT NULL DEFAULT 'main',
        pushed_at TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
        submitted_by TEXT NOT NULL REFERENCES users(google_id),
        reviewer_id TEXT REFERENCES users(google_id),
        review_note TEXT NOT NULL DEFAULT '',
        hidden INTEGER NOT NULL DEFAULT 0,
        featured INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        reviewed_at TEXT
      );
      CREATE TABLE IF NOT EXISTS notifications (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(google_id) ON DELETE CASCADE,
        kind TEXT NOT NULL,
        message TEXT NOT NULL,
        submission_id TEXT,
        created_at TEXT NOT NULL,
        read_at TEXT
      );
      CREATE TABLE IF NOT EXISTS user_invites (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        name TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('user', 'manager', 'admin')),
        invited_by TEXT NOT NULL REFERENCES users(google_id),
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS project_likes (
        submission_id TEXT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(google_id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        PRIMARY KEY (submission_id, user_id)
      );
      CREATE TABLE IF NOT EXISTS project_interests (
        submission_id TEXT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(google_id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        github_url TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (submission_id, user_id)
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(google_id) ON DELETE CASCADE,
        expires_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS project_help (
        submission_id TEXT PRIMARY KEY REFERENCES submissions(id) ON DELETE CASCADE,
        skills TEXT NOT NULL DEFAULT '[]',
        details TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE IF NOT EXISTS project_insights (
        submission_id TEXT PRIMARY KEY REFERENCES submissions(id) ON DELETE CASCADE,
        stars INTEGER,
        open_issues INTEGER,
        contributors INTEGER,
        languages TEXT,
        stats_fetched_at TEXT,
        stats_attempted_at TEXT,
        readme_html TEXT,
        readme_fetched_at TEXT,
        readme_attempted_at TEXT
      );
      CREATE TABLE IF NOT EXISTS email_log (
        key TEXT PRIMARY KEY,
        sent_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS submissions_status_created ON submissions(status, created_at DESC);
      CREATE INDEX IF NOT EXISTS submissions_submitter ON submissions(submitted_by, created_at DESC);
      CREATE INDEX IF NOT EXISTS notifications_user_created ON notifications(user_id, created_at DESC);
    `)
    const submissionColumns = this.connection.prepare('PRAGMA table_info(submissions)').all()
    if (!submissionColumns.some((column) => column.name === 'hidden')) {
      this.connection.exec('ALTER TABLE submissions ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0')
    }
    if (!submissionColumns.some((column) => column.name === 'featured')) {
      this.connection.exec('ALTER TABLE submissions ADD COLUMN featured INTEGER NOT NULL DEFAULT 0')
    }
    if (!submissionColumns.some((column) => column.name === 'github_org_repo_id')) {
      this.connection.exec('ALTER TABLE submissions ADD COLUMN github_org_repo_id TEXT')
    }
    if (!submissionColumns.some((column) => column.name === 'github_org_repo_name')) {
      this.connection.exec('ALTER TABLE submissions ADD COLUMN github_org_repo_name TEXT')
    }
    if (!submissionColumns.some((column) => column.name === 'github_org_repo_url')) {
      this.connection.exec('ALTER TABLE submissions ADD COLUMN github_org_repo_url TEXT')
    }
    if (!submissionColumns.some((column) => column.name === 'github_sync_status')) {
      this.connection.exec("ALTER TABLE submissions ADD COLUMN github_sync_status TEXT NOT NULL DEFAULT 'not_synced'")
    }
    if (!submissionColumns.some((column) => column.name === 'github_synced_at')) {
      this.connection.exec('ALTER TABLE submissions ADD COLUMN github_synced_at TEXT')
    }
    if (!submissionColumns.some((column) => column.name === 'activity_checked_at')) {
      this.connection.exec('ALTER TABLE submissions ADD COLUMN activity_checked_at TEXT')
    }
    this.addColumn('users', 'public_id', 'TEXT')
    this.addColumn('users', 'skills', "TEXT NOT NULL DEFAULT '[]'")
    this.addColumn('project_interests', 'message', "TEXT NOT NULL DEFAULT ''")
    this.addColumn('project_interests', 'status', "TEXT NOT NULL DEFAULT 'new'")
    this.assignPublicIds()
    this.connection.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_public_id ON users(public_id)')
  }

  addColumn(table, column, definition) {
    const exists = this.connection.prepare(`PRAGMA table_info(${table})`).all().some((item) => item.name === column)
    if (!exists) this.connection.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
  }

  /** The ID used in profile links, so the Google account ID is never put in a URL. */
  assignPublicIds() {
    this.connection.exec('UPDATE users SET public_id = lower(hex(randomblob(16))) WHERE public_id IS NULL')
  }

  getUser(googleId) {
    return toUser(this.connection.prepare('SELECT * FROM users WHERE google_id = ?').get(googleId))
  }

  upsertGoogleUser(profile) {
    const existing = this.getUser(profile.sub)
    const email = profile.email.trim().toLowerCase()
    const invite = this.connection.prepare('SELECT * FROM user_invites WHERE email = ? COLLATE NOCASE').get(email)
    const now = new Date().toISOString()
    const role = email === superadminEmail ? 'superadmin' : (existing?.role || invite?.role || 'user')

    if (existing) {
      this.connection.prepare(`
        UPDATE users SET email = ?, avatar_url = ?, role = ?, updated_at = ?
        WHERE google_id = ?
      `).run(email, profile.picture || existing.avatarUrl, role, now, profile.sub)
    } else {
      this.connection.prepare(`
        INSERT INTO users (google_id, email, name, avatar_url, role, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(profile.sub, email, invite?.name || profile.name || email, profile.picture || '', role, now, now)
    }
    if (invite) this.connection.prepare('DELETE FROM user_invites WHERE id = ?').run(invite.id)
    this.assignPublicIds()

    return this.getUser(profile.sub)
  }

  updateProfile(googleId, { name, contactEmail, bio }) {
    this.connection.prepare(`
      UPDATE users SET name = ?, contact_email = ?, bio = ?, updated_at = ?
      WHERE google_id = ?
    `).run(name, contactEmail, bio, new Date().toISOString(), googleId)
    return this.getUser(googleId)
  }

  linkGithub(googleId, profile) {
    this.connection.prepare(`
      UPDATE users SET github_id = ?, github_login = ?, github_name = ?, github_avatar_url = ?, updated_at = ?
      WHERE google_id = ?
    `).run(String(profile.id), profile.login, profile.name || '', profile.avatar_url || '', new Date().toISOString(), googleId)
    return this.getUser(googleId)
  }

  listApprovedSubmissions() {
    return this.connection.prepare(`
      SELECT s.*, u.name AS submitter_name, u.email AS submitter_email, u.github_login AS submitter_github
      FROM submissions s JOIN users u ON u.google_id = s.submitted_by
      WHERE s.status = 'approved' AND s.hidden = 0 ORDER BY s.created_at DESC
    `).all().map(toSubmission)
  }

  listSubmissions(status = 'all') {
    const query = `
      SELECT s.*, u.name AS submitter_name, u.email AS submitter_email, u.github_login AS submitter_github
      FROM submissions s JOIN users u ON u.google_id = s.submitted_by
      ${status === 'all' ? '' : 'WHERE s.status = ?'}
      ORDER BY CASE s.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, s.created_at DESC
    `
    const rows = status === 'all' ? this.connection.prepare(query).all() : this.connection.prepare(query).all(status)
    return rows.map(toSubmission)
  }

  /** Published projects, never checked first and then the longest since a check. */
  listProjectsForActivityCheck(limit) {
    return this.connection.prepare(`
      SELECT * FROM submissions WHERE status = 'approved' AND hidden = 0
      ORDER BY activity_checked_at ASC, rowid ASC LIMIT ?
    `).all(limit).map(toSubmission)
  }

  /** Records a check. A missing push date leaves the saved one unchanged. */
  saveActivityCheck(id, pushedAt) {
    this.connection.prepare('UPDATE submissions SET pushed_at = COALESCE(?, pushed_at), activity_checked_at = ? WHERE id = ?')
      .run(pushedAt || null, new Date().toISOString(), id)
  }

  findActiveSubmission(repoUrl) {
    const row = this.connection.prepare(`
      SELECT id FROM submissions WHERE repo_url = ? AND status IN ('pending', 'approved') LIMIT 1
    `).get(repoUrl)
    return Boolean(row)
  }

  createSubmission(submission) {
    this.connection.prepare(`
      INSERT INTO submissions (
        id, repo_owner, repo_name, repo_url, description, repository_description,
        category, default_branch, pushed_at, submitted_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      submission.id,
      submission.repoOwner,
      submission.repoName,
      submission.repoUrl,
      submission.description,
      submission.repositoryDescription,
      submission.category,
      submission.defaultBranch,
      submission.pushedAt,
      submission.submittedBy,
      new Date().toISOString(),
    )
    return this.connection.prepare('SELECT * FROM submissions WHERE id = ?').get(submission.id)
  }

  reviewSubmission(id, reviewerId, status, reviewNote) {
    const result = this.connection.prepare(`
      UPDATE submissions SET status = ?, reviewer_id = ?, review_note = ?, reviewed_at = ?
      WHERE id = ? AND status = 'pending'
    `).run(status, reviewerId, reviewNote, new Date().toISOString(), id)
    return result.changes ? this.listSubmissions('all').find((submission) => submission.id === id) : null
  }

  getSubmission(id) {
    const row = this.connection.prepare(`
      SELECT s.*, u.name AS submitter_name, u.email AS submitter_email, u.github_login AS submitter_github
      FROM submissions s JOIN users u ON u.google_id = s.submitted_by WHERE s.id = ?
    `).get(id)
    return toSubmission(row)
  }

  claimGithubSync(id) {
    const result = this.connection.prepare(`
      UPDATE submissions SET github_sync_status = 'syncing'
      WHERE id = ? AND status = 'approved' AND github_sync_status IN ('not_synced', 'failed')
    `).run(id)
    return result.changes > 0
  }

  saveGithubSync(id, repository) {
    this.connection.prepare(`
      UPDATE submissions SET github_org_repo_id = ?, github_org_repo_name = ?,
        github_org_repo_url = ?, github_sync_status = 'synced', github_synced_at = ?
      WHERE id = ?
    `).run(repository.id, repository.name, repository.url, new Date().toISOString(), id)
    return this.getSubmission(id)
  }

  markGithubSyncFailed(id) {
    this.connection.prepare("UPDATE submissions SET github_sync_status = 'failed' WHERE id = ? AND github_sync_status = 'syncing'").run(id)
  }

  setSubmissionHidden(id, hidden) {
    const result = this.connection.prepare('UPDATE submissions SET hidden = ? WHERE id = ? AND status = \'approved\'')
      .run(hidden ? 1 : 0, id)
    return result.changes ? this.listSubmissions('all').find((submission) => submission.id === id) : null
  }

  setSubmissionFeatured(id, featured) {
    const result = this.connection.prepare('UPDATE submissions SET featured = ? WHERE id = ? AND status = \'approved\'')
      .run(featured ? 1 : 0, id)
    return result.changes ? this.listSubmissions('all').find((submission) => submission.id === id) : null
  }

  deleteSubmission(id) {
    const deleted = this.connection.prepare('DELETE FROM submissions WHERE id = ? AND status = \'approved\'').run(id).changes > 0
    if (deleted) this.clearProjectNotifications(id)
    return deleted
  }

  /** Removes a user's own project in any state. */
  deleteOwnSubmission(id, userId) {
    const deleted = this.connection.prepare('DELETE FROM submissions WHERE id = ? AND submitted_by = ?').run(id, userId).changes > 0
    if (deleted) this.clearProjectNotifications(id)
    return deleted
  }

  // Likes, interests and cached details cascade; notifications about them do not.
  clearProjectNotifications(submissionId) {
    this.connection.prepare("DELETE FROM notifications WHERE kind IN ('project_interest', 'interest_status', 'project_edited') AND submission_id = ?")
      .run(submissionId)
  }

  getLikes(submissionId, userId) {
    const row = this.connection.prepare('SELECT COUNT(*) AS likes, TOTAL(user_id = ?) AS liked FROM project_likes WHERE submission_id = ?')
      .get(userId, submissionId)
    return { likes: row.likes, liked: row.liked > 0 }
  }

  setLike(submissionId, userId, liked) {
    if (liked) {
      this.connection.prepare('INSERT OR IGNORE INTO project_likes (submission_id, user_id, created_at) VALUES (?, ?, ?)')
        .run(submissionId, userId, new Date().toISOString())
    } else {
      this.connection.prepare('DELETE FROM project_likes WHERE submission_id = ? AND user_id = ?').run(submissionId, userId)
    }
    return this.getLikes(submissionId, userId)
  }

  getInterest(submissionId, userId) {
    return toInterest(this.connection.prepare(`
      SELECT i.*, u.public_id FROM project_interests i JOIN users u ON u.google_id = i.user_id
      WHERE i.submission_id = ? AND i.user_id = ?
    `).get(submissionId, userId))
  }

  listInterests(submissionId) {
    return this.connection.prepare(`
      SELECT i.*, u.public_id FROM project_interests i JOIN users u ON u.google_id = i.user_id
      WHERE i.submission_id = ? ORDER BY i.created_at DESC, i.rowid DESC
    `).all(submissionId).map(toInterest)
  }

  /** Returns false when this user has already registered interest in the project. */
  createInterest({ submissionId, userId, name, email, githubUrl, message = '' }) {
    return this.connection.prepare(`
      INSERT OR IGNORE INTO project_interests (submission_id, user_id, name, email, github_url, message, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(submissionId, userId, name, email, githubUrl, message, new Date().toISOString()).changes > 0
  }

  setInterestStatus(submissionId, userId, status) {
    return this.connection.prepare('UPDATE project_interests SET status = ? WHERE submission_id = ? AND user_id = ?')
      .run(status, submissionId, userId).changes > 0
  }

  deleteInterest(submissionId, userId) {
    const deleted = this.connection.prepare('DELETE FROM project_interests WHERE submission_id = ? AND user_id = ?').run(submissionId, userId).changes > 0
    if (deleted) {
      const remove = this.connection.prepare('DELETE FROM notifications WHERE id = ?')
      remove.run(interestNotificationId(submissionId, userId))
      remove.run(statusNotificationId(submissionId, userId))
    }
    return deleted
  }

  deleteNotification(id) {
    this.connection.prepare('DELETE FROM notifications WHERE id = ?').run(id)
  }

  createNotification({ id = randomUUID(), userId, kind, message, submissionId }) {
    this.connection.prepare(`
      INSERT OR REPLACE INTO notifications (id, user_id, kind, message, submission_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, userId, kind, message, submissionId, new Date().toISOString())
    return this.getNotification(userId, id)
  }

  getNotification(userId, notificationId) {
    return toNotification(this.connection.prepare('SELECT * FROM notifications WHERE user_id = ? AND id = ?').get(userId, notificationId))
  }

  listNotifications(userId) {
    return this.connection.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 50')
      .all(userId).map(toNotification)
  }

  markNotificationsRead(userId, notificationIds = []) {
    const now = new Date().toISOString()
    if (notificationIds.length) {
      const placeholders = notificationIds.map(() => '?').join(', ')
      this.connection.prepare(`UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL AND id IN (${placeholders})`)
        .run(now, userId, ...notificationIds)
      return
    }
    this.connection.prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL').run(now, userId)
  }

  listUsers() {
    return this.connection.prepare('SELECT * FROM users ORDER BY created_at DESC').all().map(toUser)
  }

  updateRole(googleId, role) {
    const result = this.connection.prepare('UPDATE users SET role = ?, updated_at = ? WHERE google_id = ?')
      .run(role, new Date().toISOString(), googleId)
    return result.changes ? this.getUser(googleId) : null
  }

  createInvite({ email, name, role, invitedBy }) {
    const id = randomUUID()
    this.connection.prepare(`
      INSERT INTO user_invites (id, email, name, role, invited_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, email, name, role, invitedBy, new Date().toISOString())
    return this.getInvite(id)
  }

  getInvite(id) {
    const row = this.connection.prepare(`
      SELECT i.*, u.name AS inviter_name
      FROM user_invites i JOIN users u ON u.google_id = i.invited_by
      WHERE i.id = ?
    `).get(id)
    return row && ({ id: row.id, email: row.email, name: row.name, role: row.role, invitedBy: row.inviter_name, createdAt: row.created_at })
  }

  listInvites() {
    return this.connection.prepare(`
      SELECT i.*, u.name AS inviter_name
      FROM user_invites i JOIN users u ON u.google_id = i.invited_by
      ORDER BY i.created_at DESC
    `).all().map((row) => ({
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      invitedBy: row.inviter_name,
      createdAt: row.created_at,
    }))
  }

  findUserByEmail(email) {
    return toUser(this.connection.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE').get(email))
  }

  deleteInvite(id) {
    return this.connection.prepare('DELETE FROM user_invites WHERE id = ?').run(id).changes > 0
  }

  deleteUser(googleId) {
    this.connection.exec('BEGIN IMMEDIATE')
    try {
      // Project owners must not keep notifications naming a deleted user.
      this.connection.prepare(`
        DELETE FROM notifications WHERE id IN (
          SELECT 'interest:' || submission_id || ':' || user_id FROM project_interests WHERE user_id = ?
        )
      `).run(googleId)
      this.connection.prepare(`
        DELETE FROM notifications WHERE kind IN ('project_interest', 'interest_status', 'project_edited')
          AND submission_id IN (SELECT id FROM submissions WHERE submitted_by = ?)
      `).run(googleId)
      this.connection.prepare('DELETE FROM user_invites WHERE invited_by = ?').run(googleId)
      this.connection.prepare('DELETE FROM submissions WHERE submitted_by = ?').run(googleId)
      this.connection.prepare('UPDATE submissions SET reviewer_id = NULL WHERE reviewer_id = ?').run(googleId)
      const deleted = this.connection.prepare('DELETE FROM users WHERE google_id = ?').run(googleId).changes > 0
      this.connection.exec('COMMIT')
      return deleted
    } catch (cause) {
      this.connection.exec('ROLLBACK')
      throw cause
    }
  }

  saveSession(tokenHash, userId, expiresAt) {
    this.connection.prepare('INSERT OR REPLACE INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(tokenHash, userId, expiresAt)
  }

  findSessionUser(tokenHash) {
    return this.connection.prepare('SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ?')
      .get(tokenHash, new Date().toISOString())?.user_id
  }

  deleteSession(tokenHash) {
    this.connection.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash)
  }

  deleteExpiredSessions() {
    this.connection.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(new Date().toISOString())
  }

  getUserByPublicId(publicId) {
    return toUser(this.connection.prepare('SELECT * FROM users WHERE public_id = ?').get(publicId))
  }

  updateSkills(googleId, skills) {
    this.connection.prepare('UPDATE users SET skills = ?, updated_at = ? WHERE google_id = ?')
      .run(JSON.stringify(skills), new Date().toISOString(), googleId)
    return this.getUser(googleId)
  }

  /** A user's projects in every state, with their response counts and help request. */
  listOwnSubmissions(userId) {
    return this.connection.prepare(`
      SELECT s.*, h.skills AS help_skills, h.details AS help_details,
        (SELECT COUNT(*) FROM project_likes l WHERE l.submission_id = s.id) AS likes,
        (SELECT COUNT(*) FROM project_interests i WHERE i.submission_id = s.id) AS interested
      FROM submissions s LEFT JOIN project_help h ON h.submission_id = s.id
      WHERE s.submitted_by = ? ORDER BY s.created_at DESC, s.rowid DESC
    `).all(userId).map((row) => ({
      ...toSubmission(row),
      helpSkills: parseList(row.help_skills),
      helpDetails: row.help_details || '',
      likes: row.likes,
      interested: row.interested,
    }))
  }

  updateOwnProject(id, { description, helpSkills, helpDetails }) {
    this.connection.prepare('UPDATE submissions SET description = ? WHERE id = ?').run(description, id)
    this.connection.prepare(`
      INSERT INTO project_help (submission_id, skills, details) VALUES (?, ?, ?)
      ON CONFLICT (submission_id) DO UPDATE SET skills = excluded.skills, details = excluded.details
    `).run(id, JSON.stringify(helpSkills), helpDetails)
  }

  /** What the public project list shows beyond the submission itself, by project ID. */
  getPublicProjectExtras() {
    const since = new Date(Date.now() - trendingWindow).toISOString()
    const rows = this.connection.prepare(`
      SELECT s.id, u.public_id, h.skills, h.details, n.contributors,
        (SELECT COUNT(*) FROM project_likes l WHERE l.submission_id = s.id) AS likes,
        (SELECT COUNT(*) FROM project_likes l WHERE l.submission_id = s.id AND l.created_at >= ?)
          + (SELECT COUNT(*) FROM project_interests i WHERE i.submission_id = s.id AND i.created_at >= ?) AS recent
      FROM submissions s
      JOIN users u ON u.google_id = s.submitted_by
      LEFT JOIN project_help h ON h.submission_id = s.id
      LEFT JOIN project_insights n ON n.submission_id = s.id
      WHERE s.status = 'approved' AND s.hidden = 0
    `).all(since, since)
    return new Map(rows.map((row) => [row.id, {
      maintainerId: row.public_id,
      likes: row.likes,
      recentActivity: row.recent,
      helpSkills: parseList(row.skills),
      helpDetails: row.details || '',
      contributors: row.contributors,
    }]))
  }

  getInsights(submissionId) {
    return toInsights(this.connection.prepare('SELECT * FROM project_insights WHERE submission_id = ?').get(submissionId))
  }

  markInsightsAttempt(submissionId, part) {
    const column = part === 'readme' ? 'readme_attempted_at' : 'stats_attempted_at'
    this.connection.prepare(`
      INSERT INTO project_insights (submission_id, ${column}) VALUES (?, ?)
      ON CONFLICT (submission_id) DO UPDATE SET ${column} = excluded.${column}
    `).run(submissionId, new Date().toISOString())
  }

  saveStats(submissionId, { stars, openIssues, contributors, languages }) {
    this.connection.prepare(`
      UPDATE project_insights SET stars = ?, open_issues = ?, contributors = ?, languages = ?, stats_fetched_at = ?
      WHERE submission_id = ?
    `).run(stars, openIssues, contributors, JSON.stringify(languages), new Date().toISOString(), submissionId)
  }

  saveReadme(submissionId, html) {
    this.connection.prepare('UPDATE project_insights SET readme_html = ?, readme_fetched_at = ? WHERE submission_id = ?')
      .run(html, new Date().toISOString(), submissionId)
  }

  /** Forgets cached content but keeps the attempt times, so GitHub is not asked again at once. */
  clearInsights(submissionId) {
    this.connection.prepare(`
      UPDATE project_insights SET stars = NULL, open_issues = NULL, contributors = NULL, languages = NULL,
        stats_fetched_at = NULL, readme_html = NULL, readme_fetched_at = NULL
      WHERE submission_id = ?
    `).run(submissionId)
  }

  /** Published projects whose figures are missing or old, longest untried first. */
  listProjectsForStats(limit, staleBefore) {
    return this.connection.prepare(`
      SELECT s.* FROM submissions s LEFT JOIN project_insights n ON n.submission_id = s.id
      WHERE s.status = 'approved' AND s.hidden = 0 AND (n.stats_fetched_at IS NULL OR n.stats_fetched_at < ?)
      ORDER BY n.stats_attempted_at ASC, s.rowid ASC LIMIT ?
    `).all(staleBefore, limit).map(toSubmission)
  }

  /** Records an email about to be sent, unless the same one went out within the window. */
  claimEmail(key, windowMs) {
    const now = Date.now()
    return this.connection.prepare(`
      INSERT INTO email_log (key, sent_at) VALUES (?, ?)
      ON CONFLICT (key) DO UPDATE SET sent_at = excluded.sent_at WHERE email_log.sent_at < ?
    `).run(key, new Date(now).toISOString(), new Date(now - windowMs).toISOString()).changes > 0
  }

  close() {
    this.connection.close()
  }
}
