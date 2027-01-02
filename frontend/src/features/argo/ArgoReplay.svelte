<script lang="ts">
  import type { ArgoSource } from '../../lib/api/argo'
  import { layout } from '../../lib/stores/layout.svelte'
  import { toast } from '../../lib/stores/toast.svelte'
  import { readText } from '../../lib/utils/readtext'
  import HostedReplay from '../logs/HostedReplay.svelte'
  import { runChoices } from '../logs/runs'
  import { headSize, isArgoText } from '../logs/runtext'
  import { logTabs, LogViewer } from '../logs/viewer.svelte'
  import LoadRun from '../replay/LoadRun.svelte'
  import type { ReplayStep } from '../replay/run'
  import type { WorkflowRuns } from './runs.svelte'

  // A run of this workflow played back, by the Log viewer's own Replay.
  // The run is one of its tabs', or is given here and then has a tab
  // there too, which is where its log is.
  interface Props {
    runs: WorkflowRuns
    active: boolean
    path: string
    onopen: (s: ArgoSource) => void
  }

  let { runs, active, path, onopen }: Props = $props()

  let another = $state(false) // asking for one while a run is shown
  const shown = $derived(another ? null : runs.played)
  const loaded = $derived(shown ? [] : runChoices(runs.played ?? undefined))

  // A Workflow has the run's name; a template's runs have one each.
  const named = $derived(runs.result?.workflow)
  const workflow = $derived(named?.kind === 'Workflow' && named.name ? named.name : undefined)

  // Reads what is given, then goes to the Log viewer as a tab.
  let reader = $state.raw(new LogViewer())
  async function read(text: string, name = '') {
    const v = reader
    if (!(await v.readStatus(text, name))) {
      if (shown && v.problem) {
        toast(`${v.problem.title}. ${v.problem.detail}`.replaceAll('`', ''), 'err')
        v.problem = null
      }
      return
    }
    reader = new LogViewer()
    runs.show(logTabs.adopt(v))
    another = false
  }
  function choose(v: LogViewer) {
    runs.show(v)
    another = false
  }

  // Beside a run, a dropped log is that run's. All else is read as a run,
  // so a wrong file says what it is.
  let dropping = $state(false)
  const hasFile = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
  function ondragover(e: DragEvent) {
    if (!hasFile(e)) return
    e.preventDefault()
    e.stopPropagation() // see AnsibleTool: the desktop runtime listens at the root
    e.dataTransfer!.dropEffect = 'copy'
    dropping = true
  }
  async function ondrop(e: DragEvent) {
    dropping = false
    if (!hasFile(e)) return
    e.preventDefault()
    e.stopPropagation()
    const files = [...e.dataTransfer!.files]
    const at = shown
    const isRun = await Promise.all(files.map(async (f) => !at || /\.ya?ml$/i.test(f.name) || (!/\.(gz|zip)$/i.test(f.name) && isArgoText(await readText(f.slice(0, headSize))))))
    const logs = files.filter((_, i) => !isRun[i])
    if (at && logs.length) at.open(logs.map((file) => ({ kind: 'file', file })), true)
    const run = files.find((_, i) => isRun[i])
    if (run) read(await readText(run), run.name)
  }

  function showLog() {
    const v = shown!
    v.tab = 'entries'
    logTabs.select(v)
    layout.openTool('logs')
  }

  function template(s: ReplayStep) {
    const n = runs.node(s.name, s.template)
    if (!n?.def) return undefined
    const def = n.def
    return { text: `${n.template || s.template || n.name} · ${(def.file ?? path).split('/').pop()}:${def.line}`, open: () => onopen(def) }
  }
</script>

<div
  class="replaying"
  role="region"
  aria-label="Replay"
  ondragovercapture={ondragover}
  ondragleave={(e) => {
    if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) dropping = false
  }}
  ondropcapture={ondrop}
>
  {#if shown}
    {#key shown}
      <HostedReplay viewer={shown} {active} players={runs.players} onshow={showLog} onchoose={choose} onother={() => (another = true)} {template} />
    {/key}
  {:else}
    <LoadRun {workflow} {loaded} onpick={(key) => {
      const v = logTabs.list.find((x) => x.key === key)
      if (v) choose(v)
    }} reading={reader.reading} problem={reader.problem} onread={read}>
      {#snippet hint()}The run opens in the <b>Log viewer</b> too. Only have its log? Open that there, and it is listed here with its times estimated. With both, you get exact times and each step's log.{/snippet}
    </LoadRun>
  {/if}
  {#if dropping}
    <div class="drop" aria-hidden="true">{shown ? "Drop this run's log, or another run's status" : "Drop the run's status"}</div>
  {/if}
</div>

<style>
  .replaying {
    position: relative;
    height: 100%;
    min-height: 0;
    padding: var(--s-3) var(--s-4) var(--s-4);
    background: var(--bg-1);
  }
  .drop {
    position: absolute;
    inset: var(--s-2);
    display: grid;
    place-items: center;
    font-size: var(--fs-lg);
    color: var(--accent);
    background: color-mix(in srgb, var(--bg-0) 85%, transparent);
    border: 2px dashed var(--accent);
    border-radius: var(--r-lg);
    pointer-events: none;
  }
</style>
