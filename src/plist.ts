import { Diagnostic } from './diagnostic.ts'
import { type NativeObject, type NativeValue } from './native.ts'

function invalid(target: string, field: string, message: string): never {
  throw new Diagnostic('NATIVE_VALUE', `${target} ${field}: ${message}`, {
    target,
    field,
  })
}

function escapeXml(text: string, target: string, field: string): string {
  return text.replace(/[&<>"'\uD800-\uDFFF\uFFFE\uFFFF]|\p{Cc}/gu, (char) => {
    switch (char) {
      case '&':
        return '&amp;'
      case '<':
        return '&lt;'
      case '>':
        return '&gt;'
      case '"':
        return '&quot;'
      case "'":
        return '&apos;'
      case '\r':
        return '&#13;'
      case '\n':
      case '\t':
        return char
      default:
        // XML 1.0 permits DEL and C1 controls, but not other matched characters.
        if (char >= '\x7F' && char <= '\x9F') return char
        return invalid(target, field, 'character is not allowed in XML 1.0')
    }
  })
}

export function plist(fields: NativeObject, target: string): string {
  let text = '<?xml version="1.0" encoding="UTF-8"?>\n'
  text +=
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n'
  text += '<plist version="1.0">\n'

  function write(value: NativeValue, indent: string, field: string) {
    if (value === null)
      invalid(target, field, 'property lists cannot contain null')
    if (typeof value === 'string') {
      text += `${indent}<string>${escapeXml(value, target, field)}</string>\n`
      return
    }
    if (typeof value === 'boolean') {
      text += `${indent}<${value}/>\n`
      return
    }
    if (typeof value === 'number') {
      if (!Number.isFinite(value))
        invalid(target, field, 'expected a finite number')
      const tag = Number.isSafeInteger(value) ? 'integer' : 'real'
      text += `${indent}<${tag}>${value}</${tag}>\n`
      return
    }
    const inner = `${indent}  `
    if (Array.isArray(value)) {
      text += `${indent}<array>\n`
      for (const [index, child] of value.entries()) {
        write(child, inner, `${field}.${index}`)
      }
      text += `${indent}</array>\n`
      return
    }
    text += `${indent}<dict>\n`
    for (const [key, child] of Object.entries(value)) {
      const path = field ? `${field}.${key}` : key
      text += `${inner}<key>${escapeXml(key, target, path)}</key>\n`
      write(child, inner, path)
    }
    text += `${indent}</dict>\n`
  }

  write(fields, '', '')
  return `${text}</plist>\n`
}
