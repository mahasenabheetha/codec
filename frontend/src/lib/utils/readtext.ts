// A text file as text. Windows PowerShell's ">" writes UTF-16, which
// File.text() would read as UTF-8 and turn into NULs and garbage; the
// byte order mark says which it is.

export function decodeText(bytes: Uint8Array): string {
  const [a, b] = bytes
  const label = a === 0xff && b === 0xfe ? 'utf-16le' : a === 0xfe && b === 0xff ? 'utf-16be' : 'utf-8'
  return new TextDecoder(label).decode(bytes) // drops the mark
}

export const readText = async (file: Blob) => decodeText(new Uint8Array(await file.arrayBuffer()))
