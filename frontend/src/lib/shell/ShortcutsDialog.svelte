<script lang="ts">
  import Dialog from '../components/Dialog.svelte'
  import Kbd from '../components/Kbd.svelte'
  import { layout } from '../stores/layout.svelte'

  const sections: { title: string; items: [string, string][] }[] = [
    {
      title: 'Everywhere',
      items: [
        ['Mod+K', 'Search tools and actions'],
        ['Mod+P', 'Go to file'],
        ['Mod+O', 'Open folder'],
        ['Mod+Shift+E', 'Toggle explorer'],
        ['Mod+Shift+F', 'Find in files'],
        ['Mod+B', 'Toggle sidebar'],
        ['Mod+,', 'Settings'],
        ['Alt+]', 'Next tab'],
        ['Alt+[', 'Previous tab'],
        ['Alt+Shift+W', 'Close the current tab'],
        ['?', 'Show keyboard shortcuts'],
      ],
    },
    {
      title: 'In a tool',
      items: [
        ['Mod+Enter', 'Run the transform'],
        ['Alt+C', 'Copy output'],
        ['Alt+S', 'Use output as input'],
        ['Escape', 'Clear input and output'],
      ],
    },
    {
      title: 'In the palette',
      items: [['Mod+Enter', 'Open a tool on a fresh tab (where it keeps several)']],
    },
    {
      title: 'Focus timer',
      items: [['Space', 'Start, pause or resume']],
    },
    {
      title: 'In a replay',
      items: [
        ['Space', 'Play or pause'],
        ['Shift+ArrowLeft', 'Previous event'],
        ['Shift+ArrowRight', 'Next event'],
        ['N', 'Next failure'],
        ['C', 'Critical path'],
        ['F', 'Follow the step that is running'],
        ['G', 'Show or hide the graph'],
        ['L', 'Enlarge the log'],
        ['Q', 'Skip quiet time'],
        ['R', 'Choose another run'],
        ['+', 'Zoom in'],
        ['-', 'Zoom out'],
        ['0', 'Fit the whole run'],
        ['Escape', 'Back: normal size, or out of a group'],
      ],
    },
    {
      title: 'In the explorer',
      items: [
        ['Ctrl+Space', 'Select a file (also Mod+click)'],
        ['Shift+F10', 'File menu: open, compare'],
        ['Escape', 'Clear the selection'],
      ],
    },
    {
      title: 'In an editor',
      items: [
        ['Mod+F', 'Find'],
        ['Mod+G', 'Go to line'],
        ['F12', 'Go to definition (also Mod+click)'],
        ['Ctrl+Space', 'Suggest (after *)'],
        ['Mod+Z', 'Undo'],
        ['Mod+Shift+Z', 'Redo'],
      ],
    },
  ]
</script>

<Dialog bind:open={layout.shortcutsOpen} title="Keyboard shortcuts" width="460px">
  {#each sections as s (s.title)}
    <h3>{s.title}</h3>
    <dl>
      {#each s.items as [combo, what] (combo)}
        <dt>{what}</dt>
        <dd><Kbd {combo} /></dd>
      {/each}
    </dl>
  {/each}
</Dialog>

<style>
  h3 {
    margin: var(--s-4) 0 var(--s-2);
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    color: var(--fg-2);
    text-transform: uppercase;
    letter-spacing: 0.07em;
  }
  h3:first-child {
    margin-top: 0;
  }
  dl {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: var(--s-2) var(--s-4);
    margin: 0;
  }
  dt {
    color: var(--fg-1);
  }
  dd {
    margin: 0;
  }
</style>
