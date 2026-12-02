import { ok } from 'node:assert'
import { SaxesParser } from 'saxes'
import { isBinding, type Fields } from './schema.ts'

type DataRecord = Record<string, unknown>

type AtomTag =
  | 'key'
  | 'string'
  | 'integer'
  | 'real'
  | 'true'
  | 'false'
  | 'data'
  | 'date'

type PlistNode =
  | { tag: 'plist'; value?: unknown }
  | { tag: 'dict'; value: DataRecord; key?: string }
  | { tag: 'array'; value: unknown[] }
  | { tag: AtomTag; text: string }

function record<T = unknown>(): Record<string, T> {
  const result: Record<string, T> = {}
  Object.setPrototypeOf(result, null)
  return result
}

function plistElement(name: string): PlistNode {
  switch (name) {
    case 'dict':
      return { tag: name, value: record() }
    case 'array':
      return { tag: name, value: [] }
    case 'key':
    case 'string':
    case 'integer':
    case 'real':
    case 'true':
    case 'false':
    case 'data':
    case 'date':
      return { tag: name, text: '' }
    default:
      throw new Error(`Unsupported plist element: <${name}>`)
  }
}

function atom(tag: AtomTag, text: string): unknown {
  if (tag === 'integer' || tag === 'real') {
    const input = text.trim()
    const syntax =
      tag === 'integer'
        ? /^[+-]?\d+$/
        : /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/
    const number = Number(input)
    if (!syntax.test(input) || !Number.isFinite(number)) {
      throw new Error(`Invalid plist ${tag}: ${input}`)
    }
    return number
  }
  if (tag === 'true' || tag === 'false') {
    if (/[^\t\n\r ]/.test(text)) throw new Error(`Expected empty <${tag}>`)
    return tag === 'true'
  }
  return text
}

// The standard Apple declaration is accepted as metadata only; saxes does not
// fetch DTDs or expand custom entities. Internal subsets are not accepted.
const appleDoctype =
  /^\s+plist\s+PUBLIC\s+(["'])-\/\/Apple(?: Computer)?\/\/DTD PLIST 1\.0\/\/EN\1\s+(["'])https?:\/\/www\.apple\.com\/DTDs\/PropertyList-1\.0\.dtd\2\s*$/

export function readPlist(text: string): unknown {
  const xml = new SaxesParser()
  const stack: PlistNode[] = []
  let document: unknown

  xml.on('doctype', (declaration) => {
    if (!appleDoctype.test(declaration)) {
      throw new Error('Only the standard Apple plist DOCTYPE is supported')
    }
  })
  xml.on('attribute', ({ name, value }) => {
    if (stack.length || name !== 'version' || value !== '1.0') {
      throw new Error(`Unexpected plist attribute: ${name}`)
    }
  })
  xml.on('opentag', ({ name }) => {
    const parent = stack.at(-1)
    if (!parent) {
      if (name !== 'plist') throw new Error('Expected a <plist> root')
      stack.push({ tag: 'plist' })
      return
    }

    if ('text' in parent)
      throw new Error(`Unexpected element in <${parent.tag}>`)
    if (
      parent.tag === 'dict' &&
      (parent.key === undefined) !== (name === 'key')
    ) {
      throw new Error('Expected alternating plist dictionary keys and values')
    }
    if (name === 'key' && parent.tag !== 'dict') {
      throw new Error('Unexpected plist <key>')
    }
    stack.push(plistElement(name))
  })

  function appendText(content: string) {
    const current = stack.at(-1)
    if (current && 'text' in current) current.text += content
    else if (/[^\t\n\r ]/.test(content))
      throw new Error('Unexpected plist text')
  }
  xml.on('text', appendText)
  xml.on('cdata', appendText)
  xml.on('closetag', () => {
    const node = stack.pop()
    ok(node, 'An XML close event follows an open event')
    if (node.tag === 'plist') {
      if (node.value === undefined) throw new Error('Expected a plist value')
      document = node.value
      return
    }
    if (node.tag === 'dict' && node.key !== undefined) {
      throw new Error(`Missing plist value for key ${JSON.stringify(node.key)}`)
    }

    const parent = stack.at(-1)
    ok(parent, 'Every plist value has a parent')
    const value = 'text' in node ? atom(node.tag, node.text) : node.value
    if (parent.tag === 'array') parent.value.push(value)
    if (parent.tag === 'plist') {
      if (parent.value !== undefined)
        throw new Error('Expected one plist value')
      parent.value = value
    }
    if (parent.tag === 'dict') {
      if (node.tag === 'key') {
        if (Object.hasOwn(parent.value, node.text)) {
          throw new Error(`Duplicate plist key: ${JSON.stringify(node.text)}`)
        }
        parent.key = node.text
      } else {
        ok(parent.key !== undefined, 'Every dictionary value has a key')
        parent.value[parent.key] = value
        delete parent.key
      }
    }
  })

  xml.write(text).close()
  return document
}

const option = /^[\w.-]+$/
const subOption = /^[\w-]+$/
type AssignmentRecord = Record<
  string,
  string | string[] | Record<string, string>
>

function assignNested(
  document: AssignmentRecord,
  key: string,
  value: string,
): boolean {
  const separator = value.indexOf('=')
  if (separator < 0) return false
  const subkey = value.slice(0, separator).trimEnd()
  if (!subOption.test(subkey)) return false

  const previous = document[key]
  const group =
    typeof previous === 'object' && !Array.isArray(previous)
      ? previous
      : (document[key] = record<string>())
  group[subkey] = value.slice(separator + 1).trimStart()
  return true
}

function assignRepeated(
  document: AssignmentRecord,
  key: string,
  value: string,
  array: boolean,
) {
  const previous = document[key]
  if (Array.isArray(previous)) previous.push(value)
  else if (typeof previous === 'string') document[key] = [previous, value]
  else document[key] = array ? [value] : value
}

export function readAssignments(
  text: string,
  format: 'key-value' | 'key-equals-value',
  fields: Fields,
): DataRecord {
  const document: AssignmentRecord = record()
  const equals = format === 'key-equals-value'

  function assignOption(key: string, value: string) {
    const field = Object.hasOwn(fields, key) ? fields[key] : undefined
    if (Array.isArray(field)) {
      assignRepeated(document, key, value, true)
      return
    }
    if (
      equals &&
      (field === undefined || !isBinding(field)) &&
      assignNested(document, key, value)
    ) {
      return
    }
    if (field === undefined) assignRepeated(document, key, value, false)
    else document[key] = value
  }

  const lines = text.split(/\r\n?|\n/)
  for (const [index, input] of lines.entries()) {
    const source = input.trimStart()
    if (!source || /^(?:#|;|\/\/)/.test(source)) continue

    const separator = equals ? source.indexOf('=') : source.search(/\s/)
    const key = separator < 0 ? '' : source.slice(0, separator).trimEnd()
    if (!option.test(key)) {
      throw new Error(`Invalid ${format} assignment at line ${index + 1}`)
    }

    const value = source.slice(separator + 1).trim()
    assignOption(key, value)
  }
  return document
}
