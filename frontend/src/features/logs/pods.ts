/** The pod in a log's source: "pod/name/container" from kubectl, else itself. */
export const podOf = (source: string) => source.replace(/^pods?\//, '').split('/')[0]
