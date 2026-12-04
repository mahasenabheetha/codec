// Workspace state shared by the explorer, file tabs, Go to file and the
// status bar: the open folder, its file list, and live change events.

import { SvelteMap, SvelteSet } from 'svelte/reactivity'
import { ApiError, eventStream, request } from '../../lib/api/client'
import {
  getGitHead,
  getTree,
  getWorkspace,
  openSampleWorkspace,
  openWorkspace,
  type FileChange,
  type FileEntry,
  type GitHead,
  type WorkspaceInfo,
} from '../../lib/api/workspace'
import { layout } from '../../lib/stores/layout.svelte'
import { persisted } from '../../lib/stores/persist.svelte'
import { routeFile, router } from '../../lib/stores/router.svelte'
import { toast } from '../../lib/stores/toast.svelte'
import { pickFolder } from '../../lib/platform'
import { ancestors } from './tree'

// The folder the persisted file tabs and expanded folders belong to.
const lastRoot = persisted('workspaceRoot', '')
const lastSample = persisted('workspaceSample', false)
const expandedStore = persisted<string[]>('explorerExpanded', [])

class Workspace {
  info = $state<WorkspaceInfo | null>(null)
  files = $state.raw<FileEntry[]>([])
  truncated = $state(false)
  treeLoading = $state(false)
  treeError = $state<string | null>(null)
  /** The open folder's Git branch (Explorer header, file bar); empty
   *  outside a repository. */
  git = $state<GitHead>({})
  /** The server restarted or went away; the page needs a reload. */
  disconnected = $state(false)

  dialogOpen = $state(false)
  quickOpen = $state(false)
  /** When set, Go to file picks a file for a caller (e.g. Compare)
   *  instead of opening it. */
  picker = $state<{ title: string; pick: (path: string) => void } | null>(null)

  /** Let the user choose a file with the Go to file dialog. */
  pickFile(title: string, pick: (path: string) => void) {
    this.picker = { title, pick }
    this.quickOpen = true
  }

  /** Folders open in the explorer. */
  expanded = new SvelteSet<string>(expandedStore.value)
  /** Bumped per path when the file changes on disk; file views reload. */
  versions = new SvelteMap<string, number>()
  /** Paths deleted on disk while open in a tab. */
  deleted = new SvelteSet<string>()
  /** Open files with what-if edits (tab dot). */
  dirty = new SvelteSet<string>()
  /** Recently opened files this session, newest first (Go to file). */
  recentFiles = $state<string[]>([])
  /** When each of them was opened (ms), for Home; never persisted. */
  openedAt = new SvelteMap<string, number>()

  byPath = $derived(new Map(this.files.map((f) => [f.path, f])))

  private events: EventSource | null = null
  private reloadTimer: ReturnType<typeof setTimeout> | undefined

  constructor() {
    $effect.root(() => {
      $effect(() => {
        expandedStore.value = [...this.expanded]
      })
    })
    // A branch switch in a terminal makes no file event: read HEAD again
    // when the user comes back to codec.
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', () => this.loadGit())
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && this.loadGit())
    }
  }

  /** Read the open folder's Git HEAD again (cheap: one small file). */
  async loadGit() {
    const root = this.info?.open ? this.info.root : undefined
    if (!root) {
      this.git = {}
      return
    }
    try {
      const head = await getGitHead()
      if (this.info?.root !== root) return // another folder was opened meanwhile
      if (head.branch !== this.git.branch || head.commit !== this.git.commit) this.git = head
    } catch {
      // The status bar reports a server that went away.
    }
  }

  /** Load state at startup; reopen the last folder after a server restart. */
  async init() {
    try {
      this.info = await getWorkspace()
    } catch {
      return // server unreachable: the status bar shows it on the next call
    }
    this.connect()
    if (!this.info.open && lastRoot.value && this.info.recent.includes(lastRoot.value)) {
      try {
        this.info = await openWorkspace(lastRoot.value)
      } catch {
        // Moved or deleted since; the user picks another folder.
      }
    } else if (!this.info.open && lastSample.value) {
      // The sample isn't a recent folder; bring it back all the same.
      this.info = await openSampleWorkspace().catch(() => this.info!)
    }
    // A file the page was opened on (the desktop app launched with a
    // file) survives the folder switch, which closes the old folder's
    // file tabs.
    const launched = routeFile(router.path)
    this.rootChanged()
    if (this.info.open) await this.loadTree()
    if (launched && this.byPath.has(launched) && routeFile(router.path) !== launched) layout.openFile(launched)
  }

  private picking = false

  /** Ask for a folder to open: the system dialog in the desktop app,
   *  codec's folder browser in a browser, or when the dialog can't be
   *  shown. A second request while the dialog is up is ignored. */
  async chooseFolder() {
    if (this.picking) return
    const picked = pickFolder('Open folder', this.info?.root ?? '')
    if (!picked) {
      this.dialogOpen = true
      return
    }
    this.picking = true
    let path: string
    try {
      path = await picked
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'err')
      this.dialogOpen = true
      return
    } finally {
      this.picking = false
    }
    if (path) await openFolder(path) // reports its own failure
  }

  async open(path: string) {
    this.info = await openWorkspace(path)
    this.dialogOpen = false
    this.rootChanged()
    await this.loadTree()
  }

  async openSample() {
    this.info = await openSampleWorkspace()
    this.dialogOpen = false
    this.rootChanged()
    await this.loadTree()
  }

  async loadTree() {
    void this.loadGit()
    if (!this.info?.open) {
      this.files = []
      return
    }
    this.treeLoading = true
    try {
      const t = await getTree()
      if (t.root !== this.info.root) return // a newer folder was opened meanwhile
      this.files = t.files
      this.truncated = !!t.truncated
      this.treeError = null
    } catch (e) {
      this.treeError = e instanceof Error ? e.message : String(e)
      if (e instanceof ApiError && e.status === 401) this.disconnected = true
    } finally {
      this.treeLoading = false
    }
  }

  /** Expand the folders above path so the explorer shows it. */
  reveal(path: string) {
    for (const a of ancestors(path)) this.expanded.add(a)
  }

  noteOpened(path: string) {
    this.recentFiles = [path, ...this.recentFiles.filter((p) => p !== path)].slice(0, 20)
    this.openedAt.set(path, Date.now())
  }

  // A different folder than the tabs and expanded folders were saved
  // for: they no longer mean anything, so start clean.
  private rootChanged() {
    const root = this.info?.open ? this.info.root! : ''
    lastSample.value = !!this.info?.sample
    if (root === lastRoot.value) return
    const first = lastRoot.value === ''
    lastRoot.value = root
    // Nothing was saved for another folder yet (first visit): keep a
    // file tab the URL opened, e.g. a shared link.
    if (first) return
    layout.closeWhere((r) => routeFile(r) !== null)
    this.expanded.clear()
    this.versions.clear()
    this.deleted.clear()
    this.recentFiles = []
    this.openedAt.clear()
  }

  private connect() {
    this.events?.close()
    const es = eventStream('/api/v2/events')
    this.events = es
    let opened = false

    es.addEventListener('open', () => {
      // After a reconnect, events may have been missed: resync.
      if (opened) this.loadTree()
      opened = true
      this.disconnected = false
    })
    es.addEventListener('error', () => {
      // EventSource retries by itself; CLOSED means it gave up, usually
      // because a restarted server rejects the old token. Any request
      // confirms that (and raises the reload banner); if the server
      // answers fine, the close was a hiccup, so connect again.
      if (es.readyState !== EventSource.CLOSED) return
      this.disconnected = true
      request('GET', '/api/v2/workspace').then(
        () => setTimeout(() => this.events === es && this.connect(), 3000),
        () => {},
      )
    })
    es.addEventListener('workspace', (e) => {
      this.info = JSON.parse((e as MessageEvent).data)
      this.rootChanged()
      this.loadTree()
    })
    // The desktop app was launched again with a file (internal/web/desktop.go).
    es.addEventListener('open-file', (e) => {
      layout.openFile(JSON.parse((e as MessageEvent).data).path)
    })
    // The desktop tray asks for a Wellness action; the status-bar widget
    // listens (features/wellness/WellnessWidget.svelte).
    es.addEventListener('wellness', (e) => {
      window.dispatchEvent(new CustomEvent('codec:wellness', { detail: JSON.parse((e as MessageEvent).data).action }))
    })
    es.addEventListener('tree', () => this.scheduleReload())
    es.addEventListener('files', (e) => {
      const { root, changes } = JSON.parse((e as MessageEvent).data) as {
        root: string
        changes: FileChange[]
      }
      if (root !== this.info?.root) return
      for (const c of changes) {
        if (c.op === 'removed') this.deleted.add(c.path)
        else this.deleted.delete(c.path)
        this.versions.set(c.path, (this.versions.get(c.path) ?? 0) + 1)
      }
      this.scheduleReload()
    })
  }

  // Coalesce bursts of events into one tree request.
  private scheduleReload() {
    clearTimeout(this.reloadTimer)
    this.reloadTimer = setTimeout(() => this.loadTree(), 50)
  }
}

export const workspace = new Workspace()

/** The chart the sample opens on. */
export const sampleChart = 'charts/shop'

/** Open the sample workspace and show its chart rendered: the quickest
 *  way to see what codec does. */
export async function openSample(): Promise<boolean> {
  try {
    await workspace.openSample()
    layout.openHelm(sampleChart)
    return true
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e), 'err')
    return false
  }
}

/** Open a folder, reporting failures as a toast. Returns success. */
export async function openFolder(path: string): Promise<boolean> {
  try {
    await workspace.open(path)
    return true
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e), 'err')
    return false
  }
}
