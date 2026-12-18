// A clock that keeps "now" current (3.13.2): fn runs at once, at the
// start of every minute after, and when the window or tab comes back
// (browsers slow timers down in the background). Returns a stop.
export function onMinute(fn: () => void): () => void {
  let timer: ReturnType<typeof setTimeout>
  const next = () => {
    // A little after the minute turns, so the time read is the new one.
    timer = setTimeout(tick, 60_000 - (Date.now() % 60_000) + 20)
  }
  const tick = () => {
    fn()
    next()
  }
  const back = () => {
    if (document.visibilityState !== 'visible') return
    clearTimeout(timer)
    tick()
  }
  document.addEventListener('visibilitychange', back)
  window.addEventListener('focus', back)
  tick()
  return () => {
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', back)
    window.removeEventListener('focus', back)
  }
}
