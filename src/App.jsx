import { useEffect, useMemo, useState } from 'react'
import '@fontsource/exo-2/latin-400.css'
import '@fontsource/exo-2/latin-500.css'
import '@fontsource/exo-2/latin-700.css'
import '@fontsource/exo-2/latin-800.css'
import '@fontsource/exo-2/latin-800-italic.css'
import '@fontsource/jetbrains-mono/latin-400.css'
import '@fontsource/jetbrains-mono/latin-700.css'
import './App.css'
import './Workflow.css'
import { navItems, stats, projectCategories, projectCatalog } from './data/siteData'
import AdminPortal from './AdminPortal'
import CommitGraph from './CommitGraph'
import ContributionDialog from './ContributionDialog'
import CookieCard from './CookieCard'
import GitHubButton from './GitHubButton'
import ProfileDialog from './ProfileDialog'
import ProjectCommunity from './ProjectCommunity'
import SignOutDialog from './SignOutDialog'
import CyberBackground from './CyberBackground'
import NeoBackground from './NeoBackground'
import ThemeSwitch from './ThemeSwitch'
import { useTheme } from './useTheme'
import { BellIcon, BrandMark, CodeIcon, EmblemHud, GoogleIcon, LayersIcon, RocketIcon, SideDecor, WifiIcon, WorldMap } from './CyberArt'
import { requestJson } from './api'
import hyenaImage from '../hyena.webp'

const scrollToSection = (event, sectionId) => {
  event.preventDefault()
  window.history.replaceState(null, '', window.location.pathname)
  document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' })
}

// Summaries are shown as plain text, so Markdown bold markers are removed.
const withPlainDescription = (project) => ({ ...project, description: project.description?.replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, '$1') })

function NotificationCenter({ userId }) {
  const [notifications, setNotifications] = useState([])
  const [open, setOpen] = useState(false)

  useEffect(() => {
    requestJson('/api/notifications')
      .then((result) => setNotifications(result.notifications))
      .catch(() => setNotifications([]))
  }, [userId])

  const toggleNotifications = async () => {
    const nextOpen = !open
    setOpen(nextOpen)
    if (!nextOpen) return

    try {
      const result = await requestJson('/api/notifications')
      const unreadIds = result.notifications.filter((notification) => !notification.readAt).map((notification) => notification.id)
      const updated = unreadIds.length
        ? await requestJson('/api/notifications', { method: 'PATCH', body: JSON.stringify({ ids: unreadIds }) })
        : result
      setNotifications(updated.notifications)
    } catch {
      setNotifications([])
    }
  }

  const unreadCount = notifications.filter((notification) => !notification.readAt).length

  return (
    <div className="notification-center">
      <button type="button" className="notification-button" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`} aria-expanded={open} onClick={toggleNotifications}>
        <BellIcon />
        <span className="bell-glyph" aria-hidden="true" />
        {unreadCount > 0 && <span className="notification-count">{unreadCount > 9 ? '9+' : unreadCount}</span>}
      </button>
      {open && <section className="notification-popover" aria-label="Notifications">
        <div className="notification-heading"><strong>Notifications</strong><button type="button" onClick={() => setOpen(false)} aria-label="Close notifications">×</button></div>
        {notifications.length ? <ul>{notifications.map((notification) => <li key={notification.id} className={notification.readAt ? '' : 'is-unread'}>
          <p>{notification.message}</p><time dateTime={notification.createdAt}>{new Date(notification.createdAt).toLocaleString()}</time>
        </li>)}</ul> : <p className="notification-empty">You’re all caught up.</p>}
      </section>}
    </div>
  )
}

function ProjectDetails({ project, theme, user, onBack }) {
  return (
    <main className="detail-page">
      <button type="button" className="secondary-button back-link" onClick={onBack}>← Back to projects</button>
      {project ? (
        <>
          <section className="detail-hero">
            <div>
              <span className="section-kicker">{project.category}</span>
              <h1>{project.name}</h1>
              <p>{project.description}</p>
              {project.repoUrl && <a className="primary-button repo-link" href={project.repoUrl} target="_blank" rel="noreferrer">View GitHub repository ↗</a>}
            </div>
            <span className="status-badge">{project.status || 'Published'}</span>
          </section>
          <section className="detail-grid detail-grid-history">
            <div className="detail-side">
              <div className="detail-side-inner">
                <div className="detail-panel">
                  <span className="mini-label">Repository metadata</span>
                  <dl className="detail-list">
                    <div><dt>Maintainer</dt><dd>{project.maintainer}</dd></div>
                    <div><dt>Default branch</dt><dd>{project.version}</dd></div>
                    {project.contributors > 0 && <div><dt>Contributors</dt><dd>{project.contributors}</dd></div>}
                    <div><dt>Updated</dt><dd>{new Date(project.updated).toLocaleDateString()}</dd></div>
                  </dl>
                </div>
                <ProjectCommunity key={project.id} projectId={project.id} user={user} />
              </div>
            </div>
            <div className="detail-panel history-panel">
              <span className="mini-label">Commit history</span>
              <CommitGraph key={project.id} projectId={project.id} branch={project.version} theme={theme} />
            </div>
          </section>
        </>
      ) : (
        <section className="detail-empty empty-state-card">
          <span className="section-kicker">PROJECT DETAILS</span>
          <h1>No project selected</h1>
          <p>Project details will appear here when a connected repository is selected.</p>
        </section>
      )}
    </main>
  )
}

function ProjectGate({ checking, onSignIn }) {
  return (
    <section id="project-discovery" className="section-block">
      <div className="empty-state-card project-gate">
        {checking ? <p>Checking account…</p> : (
          <>
            <span className="section-kicker">MEMBERS ONLY</span>
            <h2>Sign in to view projects</h2>
            <p>Student projects and their commit history are available to signed-in users.</p>
            <button type="button" className="primary-button" onClick={onSignIn}><GoogleIcon />Sign in with Google</button>
          </>
        )}
      </div>
    </section>
  )
}

function Header({ theme, onThemeChange, user, authError, onSignIn, onConnectGithub, onSignOut, onContribute, onProfile }) {
  const isStaff = ['manager', 'admin', 'superadmin'].includes(user?.role)
  const [dismissedAuthError, setDismissedAuthError] = useState('')

  useEffect(() => {
    if (!authError) return undefined
    const timeout = window.setTimeout(() => setDismissedAuthError(authError), 5000)
    return () => window.clearTimeout(timeout)
  }, [authError])

  return (
    <header className="topbar">
      {authError && dismissedAuthError !== authError && <div className="auth-error" role="alert">{authError}</div>}
      <a className="brand-wrap" aria-label="Anonymous Hyena home" href="/">
        <BrandMark />
        <div className="brand-copy"><span className="brand-name">ANONYMOUS HYENA</span><span className="brand-tag">Student Cybersecurity Suite</span></div>
      </a>
      <nav className="main-nav" aria-label="Main navigation">
        {navItems.filter((item) => !['Home', 'Documentation', 'Contribute'].includes(item)).map((item) => {
          const sectionId = item === 'Projects' ? 'project-discovery' : 'home'
          return <a key={item} href={`#${sectionId}`} onClick={(event) => scrollToSection(event, sectionId)} className="nav-link">{item}</a>
        })}
      </nav>
      <div className="nav-actions">
        <ThemeSwitch theme={theme} onChange={onThemeChange} />
        {user ? (
          <>
            <GitHubButton connected={Boolean(user.github)} onClick={user.github ? onSignOut : onConnectGithub} />
            <NotificationCenter key={user.id} userId={user.id} />
            <details className="account-menu">
              <summary className="ghost-button">Account</summary>
              <div className="account-menu-popover">
                <span className="account-menu-identity">{user.name || user.email}</span>
                <button type="button" onClick={(event) => { event.currentTarget.closest('details').open = false; onProfile() }}>Edit profile</button>
                {isStaff && <a href="/admin">Staff workspace</a>}
                <button type="button" onClick={(event) => { const menu = event.currentTarget.closest('details'); menu.open = false; menu.querySelector('summary').focus(); onSignOut() }} aria-label={`Sign out ${user.name || user.email}`}>Sign out</button>
              </div>
            </details>
          </>
        ) : <button type="button" className="ghost-button" onClick={onSignIn}><GoogleIcon />Sign in with Google</button>}
        <button type="button" className="primary-button" onClick={onContribute}><CodeIcon />Contribute</button>
      </div>
    </header>
  )
}

function App() {
  const isAdminRoute = window.location.pathname === '/admin'
  const [theme, setTheme] = useTheme()
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState('recent')
  const [projectPage, setProjectPage] = useState(1)
  const [selectedProjectId, setSelectedProjectId] = useState('')
  const [approvedProjects, setApprovedProjects] = useState([])
  const [user, setUser] = useState(null)
  const [userLoading, setUserLoading] = useState(true)
  const [contributionOpen, setContributionOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [signOutOpen, setSignOutOpen] = useState(false)

  const searchParams = new URLSearchParams(window.location.search)
  const authProvider = searchParams.get('provider') === 'google' ? 'Google' : 'GitHub'
  const authReasons = {
    signin_required: 'sign in before connecting GitHub',
    already_linked: 'this GitHub account is already linked elsewhere',
    invalid_state: 'security check failed; please try again',
    token_exchange: 'could not complete the provider authorization',
    user_lookup: 'could not retrieve your provider profile',
  }
  const authError = searchParams.get('reason')
    ? `${authProvider}: ${authReasons[searchParams.get('reason')] || 'authentication failed'}.`
    : searchParams.get('auth') === 'cancelled' ? `${authProvider} authorization was cancelled.` : null

  const refreshUser = () => fetch('/auth/session', { credentials: 'include' })
    .then((response) => response.ok ? response.json() : null)
    .then((session) => setUser(session?.user ?? null))
    .catch(() => setUser(null))
    .finally(() => setUserLoading(false))

  useEffect(() => {
    if (window.location.hash || window.location.search) window.history.replaceState(null, '', window.location.pathname)
    refreshUser()
  }, [])

  // Projects are only available to signed-in users, and are dropped on sign-out.
  useEffect(() => {
    if (!user?.id) return undefined
    let cancelled = false
    requestJson('/api/projects')
      .then((result) => { if (!cancelled) setApprovedProjects(Array.isArray(result.projects) ? result.projects.map(withPlainDescription) : []) })
      .catch(() => { if (!cancelled) setApprovedProjects([]) })
    return () => {
      cancelled = true
      setApprovedProjects([])
    }
  }, [user?.id])

  const signIn = () => window.location.assign('/auth/google')
  const connectGithub = () => window.location.assign('/auth/github/connect')
  const signOut = async () => {
    await requestJson('/auth/logout', { method: 'POST' })
    setUser(null)
    setSelectedProjectId('')
    setSignOutOpen(false)
  }
  const requestSignOut = () => setSignOutOpen(true)
  const signOutDialog = signOutOpen && <SignOutDialog onConfirm={signOut} onCancel={() => setSignOutOpen(false)} />

  const projects = useMemo(() => [...projectCatalog, ...approvedProjects], [approvedProjects])
  const selectedProject = projects.find((project) => (project.id || project.name) === selectedProjectId)
  const openProject = (project) => {
    const projectId = project.id || project.name
    setSelectedProjectId(projectId)
  }
  const closeProject = () => {
    window.history.replaceState(null, '', window.location.pathname)
    setSelectedProjectId('')
    requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById('project-discovery')?.scrollIntoView({ behavior: 'smooth' })))
  }
  const categories = ['All', ...new Set([...projectCategories, ...approvedProjects.map((project) => project.category)])]

  const allFilteredProjects = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    const results = projects.filter((project) => {
      const matchesCategory = selectedCategory === 'All' || project.category === selectedCategory
      const searchable = `${project.name} ${project.category} ${project.description} ${project.maintainer}`.toLowerCase()
      return matchesCategory && (!query || searchable.includes(query))
    })
    return [...results].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name)
      if (sortBy === 'contributors') return (b.contributors || 0) - (a.contributors || 0)
      return new Date(b.updated) - new Date(a.updated)
    })
  }, [projects, searchQuery, selectedCategory, sortBy])
  const projectPageSize = 4
  const projectPageCount = Math.ceil(allFilteredProjects.length / projectPageSize)
  const filteredProjects = allFilteredProjects.slice((projectPage - 1) * projectPageSize, projectPage * projectPageSize)

  if (isAdminRoute) {
    return <>
      {theme === 'cyber' && <CyberBackground />}
      <AdminPortal
        theme={theme}
        onThemeChange={setTheme}
        user={user}
        loading={userLoading}
        onSignIn={() => window.location.assign('/auth/google?next=%2Fadmin')}
        onSignOut={requestSignOut}
        onUserUpdated={setUser}
      />
      {signOutDialog}
      <CookieCard />
    </>
  }

  const highlights = approvedProjects.filter((project) => project.featured)

  return (
    <div className="page-shell">
      {theme === 'cyber' ? <CyberBackground /> : <NeoBackground />}
      <SideDecor />
      <Header theme={theme} onThemeChange={setTheme} user={user} authError={authError} onSignIn={signIn} onConnectGithub={connectGithub} onSignOut={requestSignOut} onContribute={() => setContributionOpen(true)} onProfile={() => setProfileOpen(true)} />
      {user && selectedProjectId && selectedProjectId !== 'project-discovery' ? (
        <ProjectDetails project={selectedProject} theme={theme} user={user} onBack={closeProject} />
      ) : (
        <main id="home">
          <section className="hero-section">
            <div className="hero-grid" aria-hidden="true"><WorldMap /></div>
            <div className="hero-content">
              <div className="eyebrow-row"><span className="eyebrow-dot" /><span>Build · Contribute · Improve · Continue</span></div>
              <h1><span className="title-main">Anonymous</span> <span className="title-accent">Hyena<span className="title-caret" aria-hidden="true" /></span><span className="title-tagline">Where student-built security projects live, evolve, and continue.</span></h1>
              <p>A cybersecurity ecosystem where research, tooling, and operational knowledge are preserved across student generations instead of disappearing at the end of a semester.</p>
              <div className="hero-actions"><a className="primary-button" href="#project-discovery" onClick={(event) => scrollToSection(event, 'project-discovery')}><RocketIcon />Explore Projects</a><button type="button" className="secondary-button" onClick={() => setContributionOpen(true)}><CodeIcon />Contribute</button></div>
            </div>
            <div className="hero-panel" aria-label="Hyena network overview">
              <div className="panel-header"><span className="status-pill live">LIVE</span><span className="panel-label"><WifiIcon />HYENA NETWORK</span></div>
              <div className="hyena-emblem" aria-label="Hyena emblem"><EmblemHud /><span className="emblem-ring" /><span className="emblem-ring ring-inner" /><img className="emblem-symbol" src={hyenaImage} alt="" /><span className="emblem-scan" /></div>
              <div className="panel-stats">{stats.length ? stats.map((stat) => <div key={stat.label} className="stat-box"><strong>{stat.value}</strong><span>{stat.label}</span></div>) : <div className="empty-state-box"><LayersIcon />{user ? <p><strong>{approvedProjects.length}</strong> community projects published</p> : <p>Sign in to explore community projects</p>}</div>}</div>
            </div>
          </section>

          {user ? <>
            <section className="section-block showcase-block"><div className="section-header split"><div><span className="section-kicker">PROJECT SHOWCASE</span><h2>Cybersecurity tools built for the next student generation.</h2></div><a href="#project-discovery" onClick={(event) => scrollToSection(event, 'project-discovery')} className="text-link">Browse all projects</a></div>{highlights.length ? <div className="project-grid">{highlights.map((project) => <article key={project.id || project.name} className="project-card"><div className="card-top"><div className="project-icon"><span /></div><span className="status-badge">{project.status || 'Published'}</span></div><div className="project-meta"><h3>{project.name}</h3><p>{project.description}</p></div><div className="card-tags"><span>{project.category}</span><span>{project.version}</span></div><div className="card-details"><span>{project.maintainer}</span><span>{project.updated}</span></div><button type="button" className="card-button" onClick={() => openProject(project)}>View project →</button></article>)}</div> : <div className="empty-state-card">Community projects appear here after review and approval.</div>}</section>

            <section id="project-discovery" className="section-block discovery-panel"><div className="section-header split"><div><span className="section-kicker">EXPLORE PROJECTS</span><h2>Project discovery for student-driven research and operations.</h2></div><div className="result-pill">{allFilteredProjects.length} projects</div></div><div className="project-toolbar"><label className="search-field" htmlFor="project-search"><span className="sr-only">Search projects</span><input id="project-search" type="search" value={searchQuery} onChange={(event) => { setSearchQuery(event.target.value); setProjectPage(1) }} placeholder="Search projects, categories, or teams" /></label><label className="sort-field" htmlFor="project-sort"><span>Sort</span><select id="project-sort" value={sortBy} onChange={(event) => { setSortBy(event.target.value); setProjectPage(1) }}>
          <option value="recent">Most recent</option>
          <option value="name">Alphabetical</option>
          <option value="contributors">Contributors</option>
        </select></label></div><div className="filter-list showcase-filters">{categories.map((category) => <button key={category} type="button" className={`filter-chip ${selectedCategory === category ? 'is-active' : ''}`} onClick={() => { setSelectedCategory(category); setProjectPage(1) }}>{category}</button>)}</div>{filteredProjects.length ? <div className="catalog-grid">{filteredProjects.map((project, index) => <article key={project.id || project.name} className={`catalog-card accent-${project.accent || (index % 2 ? 'cyan' : 'violet')}`}><div className="catalog-header"><div className="project-icon small"><span /></div><span className="status-badge">{project.status || 'Published'}</span></div><div className="catalog-main"><div className="catalog-row"><span className="mini-label">{project.category}</span><span className="version-pill">{project.version}</span></div><h3>{project.name}</h3><p>{project.description}</p></div><div className="catalog-meta"><span>{project.maintainer}</span><span>{project.contributors || 0} contributors</span></div><div className="catalog-footer"><span>{new Date(project.updated).toLocaleDateString()}</span><button type="button" className="card-button" onClick={() => openProject(project)}>View project</button></div></article>)}</div> : <div className="empty-state-card">No projects have been published yet. Share a public GitHub project for review.</div>}</section>
            {projectPageCount > 1 && <nav className="project-pagination" aria-label="Project pages"><button type="button" className="secondary-button" disabled={projectPage === 1} onClick={() => setProjectPage((page) => page - 1)}>Previous</button><span>Page {projectPage} of {projectPageCount}</span><button type="button" className="secondary-button" disabled={projectPage === projectPageCount} onClick={() => setProjectPage((page) => page + 1)}>Next</button></nav>}
          </> : <ProjectGate checking={userLoading} onSignIn={signIn} />}
        </main>
      )}
      <footer className="site-footer"><a href="/admin">Staff sign in</a><span>Anonymous Hyena</span></footer>
      {contributionOpen && <ContributionDialog user={user} onClose={() => setContributionOpen(false)} onSignIn={signIn} onConnectGithub={connectGithub} />}
      {profileOpen && user && <ProfileDialog user={user} onClose={() => setProfileOpen(false)} onSaved={setUser} />}
      {signOutDialog}
      <CookieCard />
    </div>
  )
}

export default App
