import type { Component } from 'svelte'
import Check from '@lucide/svelte/icons/check'
import Circle from '@lucide/svelte/icons/circle'
import Hourglass from '@lucide/svelte/icons/hourglass'
import List from '@lucide/svelte/icons/list'
import LoaderCircle from '@lucide/svelte/icons/loader-circle'
import Minus from '@lucide/svelte/icons/minus'
import Pause from '@lucide/svelte/icons/pause'
import RefreshCw from '@lucide/svelte/icons/refresh-cw'
import SkipForward from '@lucide/svelte/icons/skip-forward'
import TriangleAlert from '@lucide/svelte/icons/triangle-alert'
import X from '@lucide/svelte/icons/x'
import type { State } from './state'

/** How each state looks: an icon and a colour, never the colour alone. */
export const stateLook: Record<State, { icon: Component; colour: string }> = {
  idle: { icon: Circle, colour: 'var(--fg-2)' },
  wait: { icon: Hourglass, colour: 'var(--fg-1)' },
  run: { icon: LoaderCircle, colour: 'var(--info)' },
  retry: { icon: RefreshCw, colour: 'var(--warn)' },
  hold: { icon: Pause, colour: 'var(--replay-hold)' },
  ok: { icon: Check, colour: 'var(--ok)' },
  fail: { icon: X, colour: 'var(--err)' },
  error: { icon: TriangleAlert, colour: 'var(--err)' },
  skip: { icon: SkipForward, colour: 'var(--fg-2)' },
  omit: { icon: Minus, colour: 'var(--fg-2)' },
  unseen: { icon: Circle, colour: 'var(--fg-2)' },
  logging: { icon: LoaderCircle, colour: 'var(--accent)' },
  logged: { icon: List, colour: 'var(--accent)' },
  logerr: { icon: TriangleAlert, colour: 'var(--err)' },
}
