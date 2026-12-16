import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  Activity, AlertCircle, ArrowLeft, Check, CheckCircle2, ChevronRight,
  CircleHelp, Clock3, Cloud, Database, Download, FileArchive, FileAudio2, FileCode2,
  FileImage, FileSpreadsheet, FileText, FileVideo2, HardDrive, LayoutDashboard, ListFilter,
  Menu, RefreshCw, Search, ShieldCheck, Trash2, Upload, X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import {
  BrowserRouter, Link, NavLink, Outlet, Route, Routes, useLocation, useNavigate,
  useOutletContext, useParams,
} from 'react-router-dom'
import { deleteFile, downloadFile, getActivity, getDashboard, getFile, getFiles, getStorageHealth, MAX_FILE_SIZE, uploadFile } from './api'
import type { Dashboard, StoredFile, StorageHealth, StorageNode, UploadActivity, UploadProgress } from './types'

type AppContext = {
  refreshVersion: number
  onChooseFiles: () => void
}

const navigation: { label: string; to: string; icon: LucideIcon; end?: boolean }[] = [
  { label: 'Dashboard', to: '/', icon: LayoutDashboard, end: true },
  { label: 'My Files', to: '/files', icon: Cloud },
  { label: 'Storage Health', to: '/storage', icon: HardDrive },
  { label: 'Upload History', to: '/activity', icon: Activity },
]

const pageNames: Record<string, string> = {
  '/': 'Dashboard',
  '/files': 'My Files',
  '/storage': 'Storage Health',
  '/activity': 'Upload History',
}

function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) return 'Unavailable'
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${value.toFixed(1)} ${units[unit]}`
}

function formatDate(value: string): string {
  return new Date(value).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

function ErrorBanner({ message, onDismiss }: { message: string; onDismiss?: () => void }) {
  return (
    <div className="alert" role="alert">
      <AlertCircle size={17} />
      <span>{message}</span>
      {onDismiss && <button className="icon-button alert-dismiss" onClick={onDismiss} aria-label="Dismiss error"><X size={16} /></button>}
    </div>
  )
}

function LoadingState({ label = 'Loading data…' }: { label?: string }) {
  return <div className="loading-state"><span className="spinner" />{label}</div>
}

function EmptyState({ icon: Icon = Cloud, title, description, action }: {
  icon?: LucideIcon
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="empty-state">
      <div className="empty-icon"><Icon size={22} /></div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  )
}

function PageHeading({ eyebrow, title, description, action }: {
  eyebrow: string
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="page-heading">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  )
}

function StatCard({ label, value, note, icon: Icon, tone = 'blue' }: {
  label: string
  value: string
  note: string
  icon: LucideIcon
  tone?: 'blue' | 'green' | 'violet' | 'amber'
}) {
  return (
    <article className="stat-card">
      <div className={`stat-icon ${tone}`}><Icon size={18} /></div>
      <span className="stat-label">{label}</span>
      <strong className="stat-value">{value}</strong>
      <span className="stat-note">{note}</span>
    </article>
  )
}

function FileTypeIcon({ file }: { file: Pick<StoredFile, 'fileName' | 'contentType'> }) {
  const name = file.fileName.toLowerCase()
  const type = file.contentType.toLowerCase()
  let Icon: LucideIcon = FileText
  if (type.startsWith('image/')) Icon = FileImage
  else if (type.startsWith('video/')) Icon = FileVideo2
  else if (type.startsWith('audio/')) Icon = FileAudio2
  else if (type.includes('zip') || type.includes('compressed') || /\.(zip|7z|rar|tar|gz)$/.test(name)) Icon = FileArchive
  else if (type.includes('spreadsheet') || /\.(csv|xls|xlsx)$/.test(name)) Icon = FileSpreadsheet
  else if (type.includes('json') || type.includes('javascript') || type.includes('xml') || /\.(ts|tsx|js|jsx|html|css)$/.test(name)) Icon = FileCode2
  return <div className="file-icon"><Icon size={18} /></div>
}

function FileTable({ files, onDelete, compact = false }: {
  files: StoredFile[]
  onDelete: (file: StoredFile) => void
  compact?: boolean
}) {
  const [actionError, setActionError] = useState('')

  async function handleDownload(file: StoredFile) {
    setActionError('')
    try {
      await downloadFile(file)
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Download failed.')
    }
  }

  return (
    <>
      {actionError && <ErrorBanner message={actionError} onDismiss={() => setActionError('')} />}
      <div className="table-scroll">
        <table className="data-table">
          <thead><tr>
            <th>FILE</th><th>SIZE</th><th>REPLICAS</th><th>UPLOADED</th><th aria-label="Actions" />
          </tr></thead>
          <tbody>
            {files.map(file => (
              <tr key={file.id}>
                <td>
                  <Link className="file-cell" to={`/files/${file.id}`}>
                    <FileTypeIcon file={file} />
                    <span className="file-meta"><strong>{file.fileName}</strong><small>{file.contentType}</small></span>
                  </Link>
                </td>
                <td className="nowrap">{formatBytes(file.size)}</td>
                <td><span className={`replica-pill ${file.replicas === 2 ? 'healthy' : 'warning'}`}>
                  {file.replicas === 2 ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                  {file.replicas}/2
                </span></td>
                <td className="date-cell">{formatDate(file.createdAt)}</td>
                <td>
                  <div className="row-actions">
                    {!compact && <Link className="icon-button" to={`/files/${file.id}`} aria-label={`Details for ${file.fileName}`} title="File details"><ChevronRight size={16} /></Link>}
                    <button className="icon-button" onClick={() => void handleDownload(file)} aria-label={`Download ${file.fileName}`} title="Download"><Download size={16} /></button>
                    <button className="icon-button danger-hover" onClick={() => onDelete(file)} aria-label={`Delete ${file.fileName}`} title="Delete"><Trash2 size={16} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

function AppShell() {
  const location = useLocation()
  const inputRef = useRef<HTMLInputElement>(null)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [refreshVersion, setRefreshVersion] = useState(0)
  const [uploadProgress, setUploadProgress] = useState<UploadProgress | null>(null)
  const [uploadError, setUploadError] = useState('')
  const [uploading, setUploading] = useState(false)
  const pageName = location.pathname.startsWith('/files/') ? 'File Details' : pageNames[location.pathname] || 'CloudVault'

  useEffect(() => setMobileNavOpen(false), [location.pathname])

  async function handleSelectedFiles(files: FileList | null) {
    if (!files?.length) return
    setUploading(true)
    setUploadError('')
    let uploadedAny = false
    const selected = Array.from(files)
    for (const file of selected) {
      if (file.size > MAX_FILE_SIZE) {
        setUploadError(`${file.name} exceeds the 500 MiB upload limit.`)
        continue
      }
      try {
        await uploadFile(file, (percent, message) => setUploadProgress({ fileName: file.name, percent, message }))
        uploadedAny = true
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Upload failed.'
        setUploadError(`${file.name}: ${message}`)
      }
    }
    setUploading(false)
    if (uploadedAny) setRefreshVersion(value => value + 1)
    window.setTimeout(() => setUploadProgress(null), 3200)
  }

  const context: AppContext = {
    refreshVersion,
    onChooseFiles: () => inputRef.current?.click(),
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNavOpen ? 'mobile-open' : ''}`}>
        <Link to="/" className="brand-lockup">
          <span className="brand-mark"><Cloud size={21} /></span>
          <span><strong>CloudVault</strong><small>STORAGE CONTROL</small></span>
        </Link>
        <div className="sidebar-label">WORKSPACE</div>
        <nav className="primary-nav" aria-label="Main navigation">
          {navigation.map(({ label, to, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={() => setMobileNavOpen(false)}>
              <Icon size={17} /><span>{label}</span>
              {label === 'My Files' && <span className="nav-indicator" />}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-spacer" />
        <div className="topology-mini">
          <div className="topology-mini-head"><span className="status-dot" />Storage configured</div>
          <div className="topology-mini-nodes"><span>Primary volume</span><i /><span>Replica volume</span></div>
          <p>Two local volumes · same host</p>
          <Link to="/storage">View storage health <ChevronRight size={13} /></Link>
        </div>
        <div className="sidebar-footer"><ShieldCheck size={14} /><span>SHA-256 integrity checks</span></div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <button className="mobile-menu icon-button" onClick={() => setMobileNavOpen(value => !value)} aria-label="Toggle navigation"><Menu size={19} /></button>
          <div className="topbar-title">
            <span className="breadcrumb">CloudVault <ChevronRight size={13} /> {pageName}</span>
            <strong>{pageName}</strong>
          </div>
          <div className="topbar-actions">
            <span className="system-status"><i /> API connected</span>
            <button className="button button-primary upload-button" onClick={() => inputRef.current?.click()} disabled={uploading}>
              <Upload size={16} /><span>{uploading ? 'Uploading…' : 'Upload files'}</span>
            </button>
            <input ref={inputRef} className="hidden-input" type="file" multiple onChange={event => {
              void handleSelectedFiles(event.currentTarget.files)
              event.currentTarget.value = ''
            }} />
          </div>
        </header>
        <main className="content">
          {uploadError && <ErrorBanner message={uploadError} onDismiss={() => setUploadError('')} />}
          {uploadProgress && <div className="upload-progress">
            <div className="upload-progress-copy"><span><Upload size={14} />{uploadProgress.fileName} · {uploadProgress.message}</span><strong>{uploadProgress.percent}%</strong></div>
            <div className="progress-track"><span style={{ width: `${uploadProgress.percent}%` }} /></div>
          </div>}
          <Outlet context={context} />
          <footer className="app-footer"><span>CloudVault <span className="footer-dot">·</span> Distributed storage MVP</span><span>PostgreSQL metadata <span className="footer-dot">·</span> SHA-256 <span className="footer-dot">·</span> 5 MiB chunks</span></footer>
        </main>
      </div>
    </div>
  )
}

function useAppContext() {
  return useOutletContext<AppContext>()
}

function useFileActions() {
  const navigate = useNavigate()
  const [error, setError] = useState('')
  async function remove(file: StoredFile) {
    if (!window.confirm(`Delete "${file.fileName}" and both stored copies?`)) return false
    setError('')
    try {
      await deleteFile(file.id)
      return true
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Delete failed.')
      return false
    }
  }
  return { error, setError, remove, navigate }
}

function DashboardPage() {
  const { refreshVersion, onChooseFiles } = useAppContext()
  const [data, setData] = useState<Dashboard | null>(null)
  const [health, setHealth] = useState<StorageHealth | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const { remove, error: actionError } = useFileActions()

  useEffect(() => {
    let active = true
    setLoading(true)
    Promise.all([getDashboard(), getStorageHealth()])
      .then(([dashboard, storage]) => {
        if (active) { setData(dashboard); setHealth(storage); setError('') }
      })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load dashboard data.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [refreshVersion])

  return (
    <>
      <section className="hero-panel">
        <div className="hero-copy">
          <div className="eyebrow">YOUR FILES, SAFELY REPLICATED</div>
          <h1>One vault.<br /><em>Two copies.</em></h1>
          <p>Upload, organize and retrieve files with chunked transfers, checksum verification and replicated storage.</p>
          <button className="button button-primary hero-upload" onClick={onChooseFiles}><Upload size={16} /> Upload files</button>
        </div>
        <div className="hero-diagram" aria-label="Files stored across primary and replica volumes on one host">
          <div className="hero-orbit orbit-a" /><div className="hero-orbit orbit-b" />
          <div className="hero-vault"><Cloud size={34} /><span>VAULT</span></div>
          <div className="hero-node node-primary"><HardDrive size={17} /><span><b>Primary</b><small>Local volume</small></span></div>
          <div className="hero-node node-replica"><HardDrive size={17} /><span><b>Replica</b><small>Local volume</small></span></div>
          <div className="hero-sync"><RefreshCw size={14} /></div>
          <div className="hero-host-note">Both volumes on this host</div>
        </div>
      </section>

      {error && <ErrorBanner message={error} onDismiss={() => setError('')} />}
      {actionError && <ErrorBanner message={actionError} />}
      {loading && !data ? <LoadingState label="Loading your storage summary…" /> : data && <>
        <section className="stats-grid">
          <StatCard label="Stored files" value={data.totalFiles.toLocaleString()} note="Current metadata records" icon={Database} />
          <StatCard label="Storage used" value={formatBytes(data.totalBytes)} note="Combined file sizes" icon={HardDrive} tone="violet" />
          <StatCard label="Replica health" value={`${data.fullyReplicatedFiles}/${data.totalFiles}`} note="Files present in both volumes" icon={RefreshCw} tone={data.fullyReplicatedFiles === data.totalFiles ? 'green' : 'amber'} />
          <StatCard label="SHA-256 recorded" value={`${data.checksumsRecorded}/${data.totalFiles}`} note="Checksums recorded for stored files" icon={ShieldCheck} tone="green" />
        </section>
        <section className="dashboard-grid">
          <article className="panel recent-panel">
            <div className="panel-heading">
              <div><h2>Recent files</h2><p>Your latest stored items</p></div>
              <Link to="/files" className="text-link">View all <ChevronRight size={14} /></Link>
            </div>
            {data.recentFiles.length
              ? <FileTable files={data.recentFiles} onDelete={async file => { if (await remove(file)) setData(await getDashboard()) }} compact />
              : <EmptyState title="Your vault is empty" description="Upload your first file to see it here." action={<button className="button button-primary" onClick={onChooseFiles}><Upload size={15} /> Upload a file</button>} />}
          </article>
          <div className="dashboard-side">
            <article className="panel storage-overview">
              <div className="panel-heading"><div><h2>Storage overview</h2><p>Current volume health</p></div><Link to="/storage" className="panel-icon-link" aria-label="Storage health"><ChevronRight size={16} /></Link></div>
              {health ? <>
                <StorageNodeRow node={health.primary} />
                <StorageNodeRow node={health.replica} />
                <div className="overview-footer"><span>Replication</span><strong className={health.replicationStatus === 'HEALTHY' ? 'text-green' : 'text-amber'}><i className={`status-dot ${health.replicationStatus === 'HEALTHY' ? '' : 'warning-dot'}`} />{health.replicationStatus === 'HEALTHY' ? 'Healthy' : 'Degraded'}</strong></div>
                <small className="muted-note">Separate Docker volumes · same host</small>
              </> : <LoadingState label="Checking volumes…" />}
            </article>
            <article className="panel activity-preview">
              <div className="panel-heading"><div><h2>Recent activity</h2><p>Completed upload records</p></div><Link to="/activity" className="panel-icon-link" aria-label="Upload history"><ChevronRight size={16} /></Link></div>
              {data.recentActivity.length ? <div className="activity-list">
                {data.recentActivity.map(activity => <ActivityItem key={activity.id} activity={activity} />)}
              </div> : <div className="compact-empty">No completed uploads yet.</div>}
            </article>
          </div>
        </section>
      </>}
    </>
  )
}

function StorageNodeRow({ node }: { node: StorageNode }) {
  return (
    <div className="node-row">
      <span className={`node-status ${node.status === 'HEALTHY' ? 'healthy' : 'unavailable'}`}><HardDrive size={16} /></span>
      <span className="node-row-copy"><strong>{node.label}</strong><small>{node.fileCount} {node.fileCount === 1 ? 'file' : 'files'}</small></span>
      <span className={`health-text ${node.status === 'HEALTHY' ? 'text-green' : 'text-amber'}`}><i className={`status-dot ${node.status === 'HEALTHY' ? '' : 'warning-dot'}`} />{node.status === 'HEALTHY' ? 'Online' : 'Unavailable'}</span>
    </div>
  )
}

function ActivityItem({ activity }: { activity: UploadActivity }) {
  return (
    <div className="activity-item">
      <div className="activity-check"><Check size={14} /></div>
      <div className="activity-copy"><strong title={activity.fileName}>{activity.fileName}</strong><small>{formatDate(activity.completedAt)}</small></div>
      <span className="activity-size">{formatBytes(activity.size)}</span>
    </div>
  )
}

function FilesPage() {
  const { refreshVersion, onChooseFiles } = useAppContext()
  const [files, setFiles] = useState<StoredFile[]>([])
  const [query, setQuery] = useState('')
  const [appliedQuery, setAppliedQuery] = useState('')
  const [sortBy, setSortBy] = useState('newest')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const { remove, error: actionError } = useFileActions()

  useEffect(() => {
    let active = true
    setLoading(true)
    getFiles(appliedQuery)
      .then(result => { if (active) { setFiles(result); setError('') } })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load files.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [appliedQuery, refreshVersion])

  const sortedFiles = useMemo(() => [...files].sort((a, b) => {
    if (sortBy === 'oldest') return a.createdAt.localeCompare(b.createdAt)
    if (sortBy === 'name') return a.fileName.localeCompare(b.fileName)
    if (sortBy === 'size') return b.size - a.size
    return b.createdAt.localeCompare(a.createdAt)
  }), [files, sortBy])

  function search(event: FormEvent) {
    event.preventDefault()
    setAppliedQuery(query.trim())
  }

  return (
    <>
      <PageHeading eyebrow="VAULT CONTENTS" title="My files" description="Browse, search and manage files in your CloudVault." action={<button className="button button-primary" onClick={onChooseFiles}><Upload size={16} /> Upload files</button>} />
      {error && <ErrorBanner message={error} onDismiss={() => setError('')} />}
      {actionError && <ErrorBanner message={actionError} />}
      <section className="panel files-panel">
        <div className="toolbar">
          <form className="search-field" onSubmit={search}>
            <Search size={16} />
            <input aria-label="Search files by name" placeholder="Search files by name…" value={query} onChange={event => setQuery(event.target.value)} />
            {query && <button className="icon-button search-clear" type="button" onClick={() => { setQuery(''); setAppliedQuery('') }} aria-label="Clear search"><X size={14} /></button>}
            <button className="search-submit" type="submit">Search</button>
          </form>
          <label className="sort-field"><ListFilter size={15} /><span>Sort by</span>
            <select value={sortBy} onChange={event => setSortBy(event.target.value)} aria-label="Sort files">
              <option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="name">Name</option><option value="size">Largest</option>
            </select>
          </label>
        </div>
        {loading ? <LoadingState label="Loading files…" /> : sortedFiles.length
          ? <FileTable files={sortedFiles} onDelete={async file => { if (await remove(file)) setFiles(current => current.filter(item => item.id !== file.id)) }} />
          : <EmptyState title={appliedQuery ? 'No matching files' : 'No files in your vault'} description={appliedQuery ? 'Try another filename or clear your search.' : 'Upload a file to start building your vault.'} action={!appliedQuery && <button className="button button-primary" onClick={onChooseFiles}><Upload size={15} /> Upload files</button>} />}
      </section>
      <div className="list-footnote"><span><Database size={14} /> Showing up to 100 most recent matching files</span><span>{files.length} {files.length === 1 ? 'file' : 'files'}</span></div>
    </>
  )
}

function DetailsPage() {
  const { id = '' } = useParams()
  const { refreshVersion } = useAppContext()
  const navigate = useNavigate()
  const [file, setFile] = useState<StoredFile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    getFile(id)
      .then(result => { if (active) { setFile(result); setError('') } })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load file details.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [id, refreshVersion])

  async function handleDelete() {
    if (!file || !window.confirm(`Delete "${file.fileName}" and both stored copies?`)) return
    setActionError('')
    try {
      await deleteFile(file.id)
      navigate('/files')
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Delete failed.')
    }
  }

  return (
    <>
      <div className="detail-back"><Link to="/files"><ArrowLeft size={15} /> Back to My Files</Link></div>
      {loading ? <LoadingState label="Loading file details…" /> : error ? <ErrorBanner message={error} /> : file && <>
        <PageHeading eyebrow="FILE METADATA" title="File details" description="Storage and integrity information for this file." action={<div className="heading-actions"><button className="button button-secondary" onClick={() => void downloadFile(file).catch(cause => setActionError(cause instanceof Error ? cause.message : 'Download failed.'))}><Download size={16} /> Download</button><button className="button button-danger" onClick={() => void handleDelete()}><Trash2 size={16} /> Delete</button></div>} />
        {actionError && <ErrorBanner message={actionError} onDismiss={() => setActionError('')} />}
        <section className="detail-file-card panel">
          <FileTypeIcon file={file} />
          <div><h2>{file.fileName}</h2><p>{file.contentType}</p></div>
          <span className={`replica-pill ${file.replicas === 2 ? 'healthy' : 'warning'}`}>{file.replicas === 2 ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}{file.replicas} of 2 replicas available</span>
        </section>
        <div className="detail-grid">
          <section className="panel detail-panel">
            <div className="panel-heading"><div><h2>File metadata</h2><p>Properties recorded in PostgreSQL</p></div><Database size={17} className="muted-icon" /></div>
            <dl className="metadata-list">
              <MetadataRow label="Filename" value={file.fileName} />
              <MetadataRow label="File type" value={file.contentType} />
              <MetadataRow label="File size" value={formatBytes(file.size)} />
              <MetadataRow label="Uploaded" value={formatDate(file.createdAt)} />
              <MetadataRow label="Replica count" value={`${file.replicas} / 2 available`} />
              <div className="metadata-row checksum-row"><dt>SHA-256 checksum</dt><dd><code>{file.sha256}</code><span className="verified-label"><ShieldCheck size={14} /> Checksum recorded</span></dd></div>
            </dl>
          </section>
          <section className="panel detail-panel">
            <div className="panel-heading"><div><h2>Storage locations</h2><p>Volumes configured for this installation</p></div><HardDrive size={17} className="muted-icon" /></div>
            <StorageLocationCard label="Primary storage" path={file.primaryStorage.path} available={file.primaryStorage.available} />
            <StorageLocationCard label="Replica storage" path={file.replicaStorage.path} available={file.replicaStorage.available} />
            <div className="host-note"><CircleHelp size={15} /><span>These are separate local Docker-backed volumes on the same host, not independent physical servers.</span></div>
          </section>
        </div>
      </>}
    </>
  )
}

function MetadataRow({ label, value }: { label: string; value: string }) {
  return <div className="metadata-row"><dt>{label}</dt><dd>{value}</dd></div>
}

function StorageLocationCard({ label, path, available }: { label: string; path: string; available: boolean }) {
  return (
    <div className="location-card">
      <div className={`location-icon ${available ? 'available' : 'unavailable'}`}><HardDrive size={17} /></div>
      <div className="location-copy"><strong>{label}</strong><code title={path}>{path}</code></div>
      <span className={`health-text ${available ? 'text-green' : 'text-amber'}`}><i className={`status-dot ${available ? '' : 'warning-dot'}`} />{available ? 'Available' : 'Missing'}</span>
    </div>
  )
}

function StoragePage() {
  const { refreshVersion } = useAppContext()
  const [health, setHealth] = useState<StorageHealth | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    getStorageHealth()
      .then(result => { if (active) { setHealth(result); setError('') } })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Could not check storage health.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [refreshVersion])

  return (
    <>
      <PageHeading eyebrow="INFRASTRUCTURE" title="Storage health" description="Live checks for the configured storage volumes and their replicas." />
      {error && <ErrorBanner message={error} onDismiss={() => setError('')} />}
      {loading && !health ? <LoadingState label="Checking storage volumes…" /> : health && <>
        <div className={`health-banner ${health.replicationStatus === 'HEALTHY' ? 'health-good' : 'health-warning'}`}>
          <span className="health-banner-icon">{health.replicationStatus === 'HEALTHY' ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />}</span>
          <div><strong>{health.replicationStatus === 'HEALTHY' ? 'Storage replication is healthy' : 'Storage replication needs attention'}</strong><p>{health.fullyReplicatedFiles} of {health.totalFiles} stored files are present in both volumes.</p></div>
          <span className="last-check"><Clock3 size={14} /> Checked {formatDate(health.lastHealthCheck)}</span>
        </div>

        <section className="node-grid">
          <StorageNodeCard node={health.primary} />
          <StorageNodeCard node={health.replica} />
        </section>

        <section className="panel storage-summary-panel">
          <div className="panel-heading"><div><h2>Storage summary</h2><p>Based on current file metadata and filesystem checks</p></div></div>
          <div className="storage-summary-grid">
            <div><span>Stored files</span><strong>{health.totalFiles.toLocaleString()}</strong></div>
            <div><span>Combined file size</span><strong>{formatBytes(health.totalBytes)}</strong></div>
            <div><span>Fully replicated</span><strong>{health.fullyReplicatedFiles} / {health.totalFiles}</strong></div>
          </div>
        </section>

        <section className="panel config-panel">
          <div className="panel-heading"><div><h2>Storage configuration</h2><p>Topology and health-check scope</p></div><CircleHelp size={17} className="muted-icon" /></div>
          <div className="config-row"><span>Replication model</span><strong>Primary + local replica</strong></div>
          <div className="config-row"><span>Host topology</span><strong>{health.sameHost ? 'Same Docker host' : 'Separate hosts'}</strong></div>
          <div className="config-row"><span>Health check</span><strong>Directory access and filesystem capacity</strong></div>
          <div className="topology-warning"><AlertCircle size={16} /><span>{health.topologyNote}</span></div>
        </section>
      </>}
    </>
  )
}

function StorageNodeCard({ node }: { node: StorageNode }) {
  const capacityPercent = node.capacityBytes && node.usedBytes !== null
    ? Math.min(100, (node.usedBytes / node.capacityBytes) * 100)
    : null
  return (
    <article className="panel node-card">
      <div className="node-card-head">
        <div className={`node-card-icon ${node.status === 'HEALTHY' ? 'available' : 'unavailable'}`}><HardDrive size={19} /></div>
        <span className={`health-chip ${node.status === 'HEALTHY' ? 'healthy' : 'unavailable'}`}><i className={`status-dot ${node.status === 'HEALTHY' ? '' : 'warning-dot'}`} />{node.status}</span>
      </div>
      <h2>{node.label}</h2>
      <code className="node-path" title={node.path}>{node.path}</code>
      <div className="node-metrics">
        <div><span>Files on volume</span><strong>{node.fileCount}</strong></div>
        <div><span>Filesystem used</span><strong>{formatBytes(node.usedBytes)}</strong></div>
      </div>
      {capacityPercent !== null && <div className="capacity-block">
        <div className="capacity-label"><span>Backing filesystem capacity</span><strong>{formatBytes(node.capacityBytes)}</strong></div>
        <div className="capacity-track"><span style={{ width: `${capacityPercent}%` }} /></div>
        <small>{formatBytes(node.freeBytes)} available</small>
      </div>}
      <div className={`node-detail ${node.status === 'HEALTHY' ? '' : 'warning'}`}>{node.detail}</div>
    </article>
  )
}

function ActivityPage() {
  const { refreshVersion } = useAppContext()
  const [entries, setEntries] = useState<UploadActivity[]>([])
  const [query, setQuery] = useState('')
  const [appliedQuery, setAppliedQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortBy, setSortBy] = useState('newest')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    getActivity(appliedQuery)
      .then(result => { if (active) { setEntries(result); setError('') } })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load upload history.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [appliedQuery, refreshVersion])

  const filteredEntries = useMemo(() => entries
    .filter(entry => {
      if (statusFilter === 'completed') return entry.status === 'COMPLETED'
      if (statusFilter === 'verified') return entry.checksumStatus === 'VERIFIED'
      if (statusFilter === 'attention') return entry.status !== 'COMPLETED' || entry.checksumStatus !== 'VERIFIED' || entry.replicas < 2
      return true
    })
    .sort((a, b) => {
      if (sortBy === 'oldest') return a.completedAt.localeCompare(b.completedAt)
      if (sortBy === 'name') return a.fileName.localeCompare(b.fileName)
      if (sortBy === 'size') return b.size - a.size
      return b.completedAt.localeCompare(a.completedAt)
    }), [entries, statusFilter, sortBy])

  function search(event: FormEvent) {
    event.preventDefault()
    setAppliedQuery(query.trim())
  }

  return (
    <>
      <PageHeading eyebrow="UPLOAD RECORDS" title="Upload history" description="A persistent record of completed uploads, checksum verification and replicas." />
      {error && <ErrorBanner message={error} onDismiss={() => setError('')} />}
      <section className="panel activity-panel">
        <div className="toolbar activity-toolbar">
          <form className="search-field" onSubmit={search}>
            <Search size={16} />
            <input aria-label="Search upload history by filename" placeholder="Search upload history…" value={query} onChange={event => setQuery(event.target.value)} />
            {query && <button className="icon-button search-clear" type="button" onClick={() => { setQuery(''); setAppliedQuery('') }} aria-label="Clear search"><X size={14} /></button>}
            <button className="search-submit" type="submit">Search</button>
          </form>
          <label className="sort-field"><ListFilter size={15} /><span>Status</span>
            <select value={statusFilter} onChange={event => setStatusFilter(event.target.value)} aria-label="Filter upload status">
              <option value="all">All activity</option><option value="completed">Completed</option><option value="verified">Checksum verified</option><option value="attention">Needs attention</option>
            </select>
          </label>
          <label className="sort-field sort-only"><span>Sort</span>
            <select value={sortBy} onChange={event => setSortBy(event.target.value)} aria-label="Sort upload history">
              <option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="name">Name</option><option value="size">Largest</option>
            </select>
          </label>
        </div>
        {loading ? <LoadingState label="Loading upload history…" /> : filteredEntries.length ? <div className="table-scroll">
          <table className="data-table activity-table">
            <thead><tr><th>FILE</th><th>UPLOADED</th><th>SIZE</th><th>STATUS</th><th>CHECKSUM</th><th>REPLICAS</th></tr></thead>
            <tbody>{filteredEntries.map(entry => <tr key={entry.id}>
              <td><div className="file-cell"><FileTypeIcon file={{ fileName: entry.fileName, contentType: '' }} /><span className="file-meta"><strong>{entry.fileName}</strong><small>Upload record</small></span></div></td>
              <td className="date-cell">{formatDate(entry.completedAt)}</td>
              <td className="nowrap">{formatBytes(entry.size)}</td>
              <td><span className="status-pill success"><CheckCircle2 size={13} />{entry.status}</span></td>
              <td><span className={`status-pill ${entry.checksumStatus === 'VERIFIED' ? 'success' : 'warning'}`}>{entry.checksumStatus === 'VERIFIED' ? <ShieldCheck size={13} /> : <AlertCircle size={13} />}{entry.checksumStatus}</span></td>
              <td><span className={`replica-pill ${entry.replicas === 2 ? 'healthy' : 'warning'}`}>{entry.replicas}/2</span></td>
            </tr>)}</tbody>
          </table>
        </div> : <EmptyState icon={Activity} title={appliedQuery || statusFilter !== 'all' ? 'No matching upload records' : 'No upload activity yet'} description={appliedQuery || statusFilter !== 'all' ? 'Change your search or filters to see other records.' : 'Completed uploads will be saved here, even if a file is later deleted.'} />}
      </section>
      <div className="list-footnote"><span><Clock3 size={14} /> Upload records are retained when a file is deleted</span><span>Latest {entries.length} records · max 500</span></div>
    </>
  )
}

function NotFoundPage() {
  return <section className="panel not-found"><EmptyState title="Page not found" description="The page you are looking for does not exist." action={<Link className="button button-primary" to="/">Return to dashboard</Link>} /></section>
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/files" element={<FilesPage />} />
          <Route path="/files/:id" element={<DetailsPage />} />
          <Route path="/storage" element={<StoragePage />} />
          <Route path="/activity" element={<ActivityPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App
