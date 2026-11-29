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
import './Features.css'
import { navItems, stats, projectCategories, projectCatalog } from './data/siteData'
import AdminPortal from './AdminPortal'
import ContributionDialog from './ContributionDialog'
import CookieCard from './CookieCard'
import GitHubButton from './GitHubButton'
import MyProjects from './MyProjects'
import ProfileDialog from './ProfileDialog'
import ProfilePage from './ProfilePage'
import ProjectPage from './ProjectPage'
import SignOutDialog from './SignOutDialog'
import CyberBackground from './CyberBackground'
import NeoBackground from './NeoBackground'
import ThemeSwitch from './ThemeSwitch'
import { useTheme } from './useTheme'
import { BellIcon, BrandMark, CodeIcon, EmblemHud, GoogleIcon, LayersIcon, RocketIcon, SideDecor, WifiIcon, WorldMap } from './CyberArt'
import { requestJson } from './api'
import TagList from './TagList'
import { plainText } from './plainText'
import { filterProjects, helpSkillOptions, trendingProjects } from './projectList'
import { myProjectsHref, parseRoute, profileHref, projectHref } from './routes'
import { paginate } from './submissionList'
import { saveReturnRoute, setAddress, takeReturnRoute, useRoute } from './useRoute'
import { useAutoHideHeader } from './useAutoHideHeader'
import hyenaImage from '../hyena.webp'

// Waits for the main page to be drawn when arriving from another page.
const scrollWhenDrawn = (sectionId) => requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' })))

const scrollToSection = (event, sectionId) => {
  event.preventDefault()
  setAddress(window.location.pathname, { replace: parseRoute(window.location.hash).page === 'home' })
  scrollWhenDrawn(sectionId)
}

const withPlainDescription = (project) => ({ ...project, description: plainText(project.description) })

const fetchProjects = () => requestJson('/api/projects')
  .then((result) => Array.isArray(result.projects) ? result.projects.map(withPlainDescription) : [])

function NotificationCenter({ userId, onOpen }) {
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
          <button type="button" className="notification-item" onClick={() => { setOpen(false); onOpen(notification) }}>
            <span>{notification.message}</span><time dateTime={notification.createdAt}>{new Date(notification.createdAt).toLocaleString()}</time>
          </button>
        </li>)}</ul> : <p className="notification-empty">You’re all caught up.</p>}
      </section>}
    </div>
  )
}

function ProjectDetails({ project, loading, theme, user, visit, onBack }) {
  return (
    <main className="detail-page">
      <button type="button" className="secondary-button back-link" onClick={onBack}>← Back to projects</button>
      {project ? <ProjectPage key={project.id} project={project} theme={theme} user={user} visit={visit} /> : (
        <section className="detail-empty empty-state-card">
          <span className="section-kicker">PROJECT DETAILS</span>
          <h1>{loading ? 'Loading project…' : 'Project not available'}</h1>
          {!loading && <p>It may have been withdrawn or hidden, or the link is incorrect.</p>}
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

function Header({ theme, onThemeChange, user, authError, onSignIn, onConnectGithub, onSignOut, onContribute, onProfile, onOpenNotification }) {
  const isStaff = ['manager', 'admin', 'superadmin'].includes(user?.role)
  const [dismissedAuthError, setDismissedAuthError] = useState('')
  const { ref: headerRef, hidden: headerHidden, show: showHeader } = useAutoHideHeader()

  useEffect(() => {
    if (!authError) return undefined
    const timeout = window.setTimeout(() => setDismissedAuthError(authError), 5000)
    return () => window.clearTimeout(timeout)
  }, [authError])

  return (
    <header ref={headerRef} className={`topbar ${headerHidden ? 'is-hidden' : ''}`} onFocus={(event) => { if (event.target.matches(':focus-visible')) showHeader() }}>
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
            <NotificationCenter key={user.id} userId={user.id} onOpen={onOpenNotification} />
            <details className="account-menu">
              <summary className="ghost-button">Account</summary>
              <div className="account-menu-popover">
                <span className="account-menu-identity">{user.name || user.email}</span>
                <a href={myProjectsHref} onClick={(event) => { event.currentTarget.closest('details').open = false }}>My projects</a>
                <a href={profileHref(user.publicId)} onClick={(event) => { event.currentTarget.closest('details').open = false }}>My profile</a>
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
  const [helpFilter, setHelpFilter] = useState('')
  const route = useRoute()
  const [loaded, setLoaded] = useState({ userId: null, projects: [] })
  // Bumped to reload a page that is already open, such as from a notification.
  const [visit, setVisit] = useState(0)
  const [dialogsClosed, setDialogsClosed] = useState(0)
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
    const params = new URLSearchParams(window.location.search)
    const returned = params.has('auth') ? takeReturnRoute() : ''
    const route = window.location.hash.startsWith('#/') ? window.location.hash
      : ['success', 'github_connected'].includes(params.get('auth')) ? returned : ''
    if (window.location.hash || window.location.search) setAddress(window.location.pathname + route, { replace: true })
    refreshUser()
  }, [])

  useEffect(() => {
    if (route.page !== 'home') window.scrollTo(0, 0)
  }, [route.page, route.id])

  // Projects are only available to signed-in users. They are read again on each page change.
  useEffect(() => {
    if (!user?.id) return undefined
    let cancelled = false
    fetchProjects()
      .then((projects) => { if (!cancelled) setLoaded({ userId: user.id, projects }) })
      .catch(() => { if (!cancelled) setLoaded((current) => current.userId === user.id ? current : { userId: user.id, projects: [] }) })
    return () => { cancelled = true }
  }, [user?.id, route.page, route.id])

  const signIn = () => { saveReturnRoute(); window.location.assign('/auth/google') }
  const connectGithub = () => { saveReturnRoute(); window.location.assign('/auth/github/connect') }
  const signOut = async () => {
    await requestJson('/auth/logout', { method: 'POST' })
    setUser(null)
    setLoaded({ userId: null, projects: [] })
    if (!isAdminRoute) setAddress(window.location.pathname)
    setSignOutOpen(false)
  }
  const requestSignOut = () => setSignOutOpen(true)
  const signOutDialog = signOutOpen && <SignOutDialog onConfirm={signOut} onCancel={() => setSignOutOpen(false)} />

  const approvedProjects = useMemo(() => user && loaded.userId === user.id ? loaded.projects : [], [user, loaded])
  const projectsLoading = Boolean(user) && loaded.userId !== user.id
  const projects = useMemo(() => [...projectCatalog, ...approvedProjects], [approvedProjects])
  const selectedProject = projects.find((project) => (project.id || project.name) === route.id)
  const closePage = () => {
    setAddress(window.location.pathname)
    scrollWhenDrawn('project-discovery')
  }
  const openNotification = async (notification) => {
    // Staff alerts about edited projects are handled in the staff workspace.
    if (notification.kind === 'project_edited') return window.location.assign('/admin')
    if (!notification.submissionId) return undefined
    const latest = await fetchProjects().catch(() => null)
    if (latest) setLoaded({ userId: user.id, projects: latest })
    const published = (latest || approvedProjects).some((project) => project.id === notification.submissionId)
    const aboutOwnProject = ['project_review', 'project_interest'].includes(notification.kind)
    setVisit((value) => value + 1)
    window.location.hash = !published && aboutOwnProject ? myProjectsHref : projectHref(notification.submissionId)
    return undefined
  }
  const categories = ['All', ...new Set([...projectCategories, ...approvedProjects.map((project) => project.category)])]
  const skillOptions = useMemo(() => helpSkillOptions(projects), [projects])
  // A chosen skill can disappear when projects change.
  const help = helpFilter === 'any' || skillOptions.some((option) => option.value === helpFilter) ? helpFilter : ''

  const allFilteredProjects = useMemo(
    () => filterProjects(projects, { query: searchQuery, category: selectedCategory, help, sortBy }),
    [projects, searchQuery, selectedCategory, help, sortBy],
  )
  const { items: filteredProjects, page: currentPage, pageCount: projectPageCount } = paginate(allFilteredProjects, projectPage, 4)
  const trending = useMemo(() => trendingProjects(approvedProjects), [approvedProjects])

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
      <Header theme={theme} onThemeChange={setTheme} user={user} authError={authError} onSignIn={signIn} onConnectGithub={connectGithub} onSignOut={requestSignOut} onContribute={() => setContributionOpen(true)} onProfile={() => setProfileOpen(true)} onOpenNotification={openNotification} />
      {route.page !== 'home' && !user ? (
        <main className="detail-page"><ProjectGate checking={userLoading} onSignIn={signIn} /></main>
      ) : route.page === 'project' ? (
        <ProjectDetails project={selectedProject} loading={projectsLoading} theme={theme} user={user} visit={visit} onBack={closePage} />
      ) : route.page === 'my-projects' ? (
        <main className="detail-page">
          <button type="button" className="secondary-button back-link" onClick={closePage}>← Back to projects</button>
          <MyProjects key={`${visit}:${dialogsClosed}`} onContribute={() => setContributionOpen(true)} />
        </main>
      ) : route.page === 'profile' ? (
        <main className="detail-page">
          <button type="button" className="secondary-button back-link" onClick={closePage}>← Back to projects</button>
          <ProfilePage key={route.id} personId={route.id} version={JSON.stringify([user.name, user.bio, user.skills, user.github?.login])} onEdit={() => setProfileOpen(true)} />
        </main>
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
            <section className="section-block showcase-block"><div className="section-header split"><div><span className="section-kicker">PROJECT SHOWCASE</span><h2>Cybersecurity tools built for the next student generation.</h2></div><a href="#project-discovery" onClick={(event) => scrollToSection(event, 'project-discovery')} className="text-link">Browse all projects</a></div>{highlights.length ? <div className="project-grid">{highlights.map((project) => <article key={project.id || project.name} className="project-card"><div className="card-top"><div className="project-icon"><span /></div><span className="status-badge">{project.status || 'Published'}</span></div><div className="project-meta"><h3>{project.name}</h3><p>{project.description}</p></div><div className="card-tags"><span>{project.category}</span><span>{project.version}</span></div><div className="card-details"><span>{project.maintainer}</span><span>{project.updated}</span></div><a className="card-button" href={projectHref(project.id || project.name)}>View project →</a></article>)}</div> : <div className="empty-state-card">Community projects appear here after review and approval.</div>}</section>

            {trending.length > 0 && <section className="section-block trending-block"><div className="section-header"><span className="section-kicker">TRENDING</span><h2>Popular in the last two weeks.</h2></div><div className="project-grid">{trending.map((project) => <article key={project.id} className="project-card"><div className="project-meta"><h3>{project.name}</h3><p>{project.description}</p></div><div className="card-tags"><span>{project.category}</span><span>♥ {project.likes}</span></div><TagList tags={project.helpSkills} label="Skills wanted" limit={3} /><a className="card-button" href={projectHref(project.id)}>View project →</a></article>)}</div></section>}

            <section id="project-discovery" className="section-block discovery-panel"><div className="section-header split"><div><span className="section-kicker">EXPLORE PROJECTS</span><h2>Project discovery for student-driven research and operations.</h2></div><div className="result-pill">{allFilteredProjects.length} projects</div></div><div className="project-toolbar"><label className="search-field" htmlFor="project-search"><span className="sr-only">Search projects</span><input id="project-search" type="search" value={searchQuery} onChange={(event) => { setSearchQuery(event.target.value); setProjectPage(1) }} placeholder="Search projects, categories, or teams" /></label><label className="sort-field" htmlFor="project-sort"><span>Sort</span><select id="project-sort" value={sortBy} onChange={(event) => { setSortBy(event.target.value); setProjectPage(1) }}>
          <option value="recent">Most recent</option>
          <option value="likes">Most liked</option>
          <option value="name">Alphabetical</option>
        </select></label><label className="sort-field" htmlFor="project-help"><span>Help wanted</span><select id="project-help" value={help} onChange={(event) => { setHelpFilter(event.target.value); setProjectPage(1) }}>
          <option value="">All projects</option>
          <option value="any">Looking for help</option>
          {skillOptions.length > 0 && <optgroup label="Skill">{skillOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</optgroup>}
        </select></label></div><div className="filter-list showcase-filters">{categories.map((category) => <button key={category} type="button" className={`filter-chip ${selectedCategory === category ? 'is-active' : ''}`} onClick={() => { setSelectedCategory(category); setProjectPage(1) }}>{category}</button>)}</div>{filteredProjects.length ? <div className="catalog-grid">{filteredProjects.map((project, index) => <article key={project.id || project.name} className={`catalog-card accent-${project.accent || (index % 2 ? 'cyan' : 'violet')}`}><div className="catalog-header"><div className="project-icon small"><span /></div><span className="status-badge">{project.status || 'Published'}</span></div><div className="catalog-main"><div className="catalog-row"><span className="mini-label">{project.category}</span><span className="version-pill">{project.version}</span></div><h3>{project.name}</h3><p>{project.description}</p><TagList tags={project.helpSkills} label="Skills wanted" limit={4} /></div><div className="catalog-meta"><span>{project.maintainer}</span><span>{[`♥ ${project.likes || 0}`, project.contributors > 0 && `${project.contributors} ${project.contributors === 1 ? 'contributor' : 'contributors'}`].filter(Boolean).join(' · ')}</span></div><div className="catalog-footer"><span>{new Date(project.updated).toLocaleDateString()}</span><a className="card-button" href={projectHref(project.id || project.name)}>View project</a></div></article>)}</div> : <div className="empty-state-card">{projectsLoading ? 'Loading projects…' : projects.length ? 'No projects match these filters.' : 'No projects have been published yet. Share a public GitHub project for review.'}</div>}</section>
            {projectPageCount > 1 && <nav className="project-pagination" aria-label="Project pages"><button type="button" className="secondary-button" disabled={currentPage === 1} onClick={() => setProjectPage(currentPage - 1)}>Previous</button><span>Page {currentPage} of {projectPageCount}</span><button type="button" className="secondary-button" disabled={currentPage === projectPageCount} onClick={() => setProjectPage(currentPage + 1)}>Next</button></nav>}
          </> : <ProjectGate checking={userLoading} onSignIn={signIn} />}
        </main>
      )}
      <footer className="site-footer"><a href="/admin">Staff sign in</a><span>Anonymous Hyena</span></footer>
      {contributionOpen && <ContributionDialog user={user} onClose={() => { setContributionOpen(false); setDialogsClosed((value) => value + 1) }} onSignIn={signIn} onConnectGithub={connectGithub} />}
      {profileOpen && user && <ProfileDialog user={user} onClose={() => setProfileOpen(false)} onSaved={setUser} />}
      {signOutDialog}
      <CookieCard />
    </div>
  )
}

export default App
