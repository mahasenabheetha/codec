import type { Component } from 'svelte'
import Eye from '@lucide/svelte/icons/eye'
import PersonStanding from '@lucide/svelte/icons/person-standing'
import GlassWater from '@lucide/svelte/icons/glass-water'
import Armchair from '@lucide/svelte/icons/armchair'
import Bell from '@lucide/svelte/icons/bell'
import type { Hue } from '../../lib/tools'
import type { Kind } from './reminders.svelte'

/** The icon for each kind of reminder. */
export const kindIcon: Record<Kind, Component> = {
  eye: Eye,
  stretch: PersonStanding,
  water: GlassWater,
  posture: Armchair,
  custom: Bell,
}

/** Each kind's colour (Spectrum, 3.12.0): its card's top line, its
 *  countdown and tile, and its break on screen. */
export const kindHue: Record<Kind, Hue> = {
  eye: 'cyan',
  stretch: 'peach',
  water: 'teal',
  posture: 'pink',
  custom: 'indigo',
}
