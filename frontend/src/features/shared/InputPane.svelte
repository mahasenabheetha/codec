<script lang="ts">
  import ClipboardPaste from '@lucide/svelte/icons/clipboard-paste'
  import Eraser from '@lucide/svelte/icons/eraser'
  import Search from '@lucide/svelte/icons/search'
  import CodeView, { type Language } from '../../lib/components/CodeView.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import Badge from '../../lib/components/Badge.svelte'
  import { toast } from '../../lib/stores/toast.svelte'
  import type { Snippet } from 'svelte'
  import FindBar from './FindBar.svelte'
  import { findShortcut } from './find.svelte'
  import Pane from './Pane.svelte'
  import { displayLanguage, sizeLabel } from './detect'

  // Any session with an input: TransformState, or a tool's own state.
  type Session = { input: string; clear(): void }

  interface Props {
    session: Session
    placeholder: string
    /** 'auto' colours the input by what it holds (JSON, else plain text). */
    language?: Language | 'auto'
    onpaste?: () => void
    onclear?: () => void
    editor?: CodeView
    /** What the input was read as (Valid JSON), before its size. */
    badges?: Snippet
    /** Under the editor: options that act on the input (a key, a value to compare). */
    footer?: Snippet
  }

  let { session, placeholder, language = 'text', onpaste, onclear, editor = $bindable(), badges, footer }: Props = $props()

  const shown = $derived<Language>(language === 'auto' ? displayLanguage(session.input) : language)

  async function pasteFromClipboard() {
    try {
      session.input = await navigator.clipboard.readText()
      onpaste?.()
    } catch {
      toast('Clipboard access was blocked — paste with Ctrl+V instead', 'warn')
    }
  }

  // Find in the input: the button, or Ctrl+F over or inside the pane.
  // Always on, even while empty, so Ctrl+F in the editor never opens the
  // editor's own search panel instead.
  let finding = $state(false)
  let over = $state(false)
  let pane = $state<HTMLDivElement>()
  findShortcut(
    {
      get pane() {
        return pane
      },
      get over() {
        return over
      },
      enabled: true,
    },
    () => (finding = true),
  )
  function closeFind() {
    finding = false
    editor?.focus()
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="in" bind:this={pane} onpointerenter={() => (over = true)} onpointerleave={() => (over = false)}>
  <Pane title="Input">
    {#snippet meta()}
      {#if badges}{@render badges()}{/if}
      {#if session.input}<Badge>{sizeLabel(session.input)}</Badge>{/if}
    {/snippet}
    {#snippet actions()}
      <IconButton icon={Search} label="Find in the input" shortcut="Ctrl+F" size="sm" active={finding} onclick={() => (finding = !finding)} />
      <IconButton icon={ClipboardPaste} tone="open" label="Paste from clipboard" size="sm" onclick={pasteFromClipboard} />
      <IconButton
        icon={Eraser}
        tone="clear"
        label="Clear the input"
        shortcut="Escape"
        aria-keyshortcuts="Escape"
        size="sm"
        disabled={!session.input}
        onclick={() => (onclear ? onclear() : session.clear())}
      />
    {/snippet}
    {#if finding}
      <FindBar find={(q, d) => editor?.find(q, d) ?? { count: 0, index: 0 }} text={session.input} what="input" stay onclose={closeFind} />
    {/if}
    <CodeView bind:this={editor} bind:value={session.input} label="Input" language={shown} {placeholder} {onpaste} wrap />
    {#if footer}<div class="footer">{@render footer()}</div>{/if}
  </Pane>
</div>

<style>
  .in {
    display: contents;
  }
  .footer {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    padding: var(--s-3);
    border-top: 1px solid var(--border);
  }
</style>
