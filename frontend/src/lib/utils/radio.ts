// Arrow keys in a group of radio buttons (role="radio" in a
// role="radiogroup"): the next or previous one is chosen and takes the
// focus, wrapping round, as in SegmentedControl and the theme grid. The
// chosen button has tabindex 0 and the others -1, so Tab enters the
// group once.

/** For a radiogroup's onkeydown: `choose(i)` picks the i-th radio. */
export function radioKeys(e: KeyboardEvent, choose: (i: number) => void) {
  const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
  if (!step) return
  const radios = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role="radio"]')]
  const at = radios.findIndex((r) => r === document.activeElement || r.contains(document.activeElement))
  if (at < 0) return
  e.preventDefault()
  const next = (at + step + radios.length) % radios.length
  choose(next)
  radios[next].focus()
}
