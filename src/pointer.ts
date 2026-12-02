export const pointerPattern = '^(?:/(?:[^~/]|~[01])*)*(?![\\s\\S])'

function owns(value: object, key: string): value is Record<string, unknown> {
  return Object.hasOwn(value, key)
}

export function readPointer(value: unknown, pointer: string): unknown {
  if (!pointer) return value
  for (const part of pointer.slice(1).split('/')) {
    const key = part.replaceAll('~1', '/').replaceAll('~0', '~')
    if (Array.isArray(value)) {
      if (!/^(0|[1-9][0-9]*)$/.test(key)) return undefined
      const elements: readonly unknown[] = value
      value = elements[Number(key)]
    } else if (
      value !== null &&
      typeof value === 'object' &&
      owns(value, key)
    ) {
      value = value[key]
    } else {
      return undefined
    }
  }
  return value
}
