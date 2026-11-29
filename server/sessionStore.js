import { createHash } from 'node:crypto'

const lifetime = 30 * 24 * 60 * 60 * 1000

// Only a hash is stored, so a copy of the database cannot be used to sign in.
const hash = (sessionId) => createHash('sha256').update(sessionId).digest('hex')

/** Sign-in sessions kept in the database so they survive a restart. Used like a Map. */
export class SessionStore {
  constructor(database) {
    this.database = database
  }

  set(sessionId, userId) {
    this.database.deleteExpiredSessions()
    this.database.saveSession(hash(sessionId), userId, new Date(Date.now() + lifetime).toISOString())
    return this
  }

  get(sessionId) {
    return sessionId ? this.database.findSessionUser(hash(sessionId)) : undefined
  }

  has(sessionId) {
    return this.get(sessionId) !== undefined
  }

  delete(sessionId) {
    if (sessionId) this.database.deleteSession(hash(sessionId))
  }
}
