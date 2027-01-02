import { toast } from '../stores/toast.svelte'

/** The clipboard's text; '' after a toast when there is none or it can't
 *  be read, which `otherwise` says what to do about. */
export async function pastedText(otherwise: string): Promise<string> {
  try {
    const text = await navigator.clipboard.readText()
    if (text.trim()) return text
    toast('There is no text on the clipboard', 'warn')
  } catch {
    toast(`The clipboard can't be read here: ${otherwise}`, 'warn')
  }
  return ''
}

/** Copy text and confirm with a toast; never throws. */
export async function copyText(text: string, what = 'Output'): Promise<void> {
  if (!text) {
    toast(`Nothing to copy`, 'warn')
    return
  }
  try {
    await navigator.clipboard.writeText(text)
    toast(`${what} copied`, 'ok')
  } catch {
    toast('Clipboard unavailable in this browser context', 'err')
  }
}
