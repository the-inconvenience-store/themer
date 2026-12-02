import { Buffer } from 'node:buffer'
import { pointerPattern } from './pointer.ts'

const validPointer = new RegExp(pointerPattern)
const hex = /#[0-9a-f]{6}/iy
const control = /[\p{Cc}\p{Zl}\p{Zp}]/gu
const jsonNumber = /-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/y
const base64 = /[A-Za-z0-9+/]+={0,2}/y

interface Captured {
  expression: string
  raw: boolean
  value: unknown
}

interface Node {
  children: Map<string, Node>
  captured?: Captured
}

type LiteralPart =
  | { kind: 'text'; text: string }
  | { kind: 'line'; count: number; indented: boolean }
  | { kind: 'space' | 'tail' }

type Literal = LiteralPart[]

type Encoding = 'raw' | 'json' | 'base64-json'

interface Capture {
  expression: string
  encoding: Encoding
  node: Node
  after: Literal
  next?: Capture
}

interface Boundary {
  at: number
  end: number
}

interface Parsed extends Boundary {
  value: unknown
}

function compileLiteral(text: string, terminal: boolean): Literal {
  const parts: Literal = []
  for (const { 0: run, index } of text.matchAll(/[ \t\n]+|[^ \t\n]+/g)) {
    if (!horizontal(run, 0) && run[0] !== '\n') {
      parts.push({ kind: 'text', text: run })
      continue
    }
    if (terminal && index + run.length === text.length) {
      parts.push({ kind: 'tail' })
      continue
    }
    let count = 0
    for (let i = 0; i < run.length; i++) if (run[i] === '\n') count++
    parts.push(
      count
        ? { kind: 'line', count, indented: horizontal(run, run.length - 1) }
        : { kind: 'space' },
    )
  }
  return parts
}

function captureNode(root: Node, pointer: string): Node {
  let node = root
  if (!pointer) return node
  for (const part of pointer.slice(1).split('/')) {
    const key = part.replaceAll('~1', '/').replaceAll('~0', '~')
    let child = node.children.get(key)
    if (!child) {
      child = { children: new Map() }
      node.children.set(key, child)
    }
    node = child
  }
  return node
}

function compileLayout(layout: string) {
  const root: Node = { children: new Map() }
  let first: Capture | undefined
  let before: Literal = []
  let previous: Capture | undefined
  let start = 0
  for (const match of layout.matchAll(/\{\{([^{}]*)\}\}|\{\{/g)) {
    const [marker, expression] = match
    if (expression === undefined)
      throw new Error('invalid text layout: unclosed interpolation')
    const encoding = expression.startsWith('base64-json:')
      ? 'base64-json'
      : expression.startsWith('json:')
        ? 'json'
        : 'raw'
    const pointer =
      encoding === 'raw' ? expression : expression.slice(encoding.length + 1)
    if (!validPointer.test(pointer))
      throw new Error(
        `invalid text layout {{${expression}}}: expected a JSON Pointer`,
      )
    const literal = compileLiteral(layout.slice(start, match.index), false)
    const capture: Capture = {
      expression,
      encoding,
      node: captureNode(root, pointer),
      after: [],
    }
    if (previous) {
      previous.after = literal
      previous.next = capture
    } else {
      before = literal
      first = capture
    }
    previous = capture
    start = match.index + marker.length
  }
  const tail = compileLiteral(layout.slice(start), true)
  if (previous) previous.after = tail
  else before = tail
  return { root, before, first }
}

function horizontal(text: string, at: number): boolean {
  return text[at] === ' ' || text[at] === '\t'
}

function skipHorizontal(text: string, at: number): number {
  while (horizontal(text, at)) at++
  return at
}

function skipSpace(text: string, at: number): number {
  while (horizontal(text, at) || text[at] === '\n') at++
  return at
}

function matchLine(
  text: string,
  at: number,
  part: Extract<LiteralPart, { kind: 'line' }>,
  anchored: boolean,
): number | undefined {
  // A following literal anchors additional or missing blank lines. If a
  // capture follows instead, keep its line and any intentional leading spaces.
  const count = anchored ? 1 : part.count
  for (let line = 0; line < count; line++) {
    at = skipHorizontal(text, at)
    if (text[at] !== '\n') return undefined
    at++
  }
  if (anchored) return skipSpace(text, at)
  return part.indented ? skipHorizontal(text, at) : at
}

class LayoutInput {
  readonly end: number
  private scalarEnd = -1

  constructor(readonly text: string) {
    let end = text.length
    while (horizontal(text, end - 1) || text[end - 1] === '\n') end--
    this.end = end
  }

  match(literal: Literal, at: number, terminal: boolean): number | undefined {
    const { text } = this
    for (const [index, part] of literal.entries()) {
      switch (part.kind) {
        case 'text':
          if (!text.startsWith(part.text, at)) return undefined
          at += part.text.length
          break
        case 'space':
          if (!horizontal(text, at)) return undefined
          at = skipHorizontal(text, at)
          break
        case 'line': {
          const end = matchLine(
            text,
            at,
            part,
            literal[index + 1]?.kind === 'text',
          )
          if (end === undefined) return undefined
          at = end
          break
        }
        case 'tail':
          break
      }
    }
    return !terminal || at >= this.end ? at : undefined
  }

  limit(at: number): number {
    if (at > this.scalarEnd) {
      control.lastIndex = at
      this.scalarEnd = control.exec(this.text)?.index ?? this.text.length
    }
    return this.scalarEnd
  }

  seek(
    literal: Literal,
    from: number,
    limit: number,
    terminal: boolean,
  ): Boundary | undefined {
    if (from > limit) return undefined
    const first = literal[0]
    if (!first || first.kind === 'tail') {
      let at = limit
      if (first) while (at > from && horizontal(this.text, at - 1)) at--
      const end = this.match(literal, at, terminal)
      return end === undefined ? undefined : { at, end }
    }
    const { text } = this
    for (let at = from; at <= limit; at++) {
      if (!literalStartsAt(first, text, at)) continue
      const end = this.match(literal, at, terminal)
      if (end !== undefined) return { at, end }
      // Try a whitespace run once, not once per character in the run.
      if (horizontal(text, at)) at = skipHorizontal(text, at) - 1
    }
    return undefined
  }
}

function literalStartsAt(part: LiteralPart, text: string, at: number): boolean {
  if (part.kind === 'text') return text.startsWith(part.text, at)
  return horizontal(text, at) || (part.kind === 'line' && text[at] === '\n')
}

function hexAt(text: string, at: number): boolean {
  hex.lastIndex = at
  return hex.test(text)
}

function jsonStringEnd(text: string, start: number): number | undefined {
  for (let at = start + 1; at < text.length; at++) {
    if (text[at] === '"') return at + 1
    if (text[at] === '\\') at++
  }
  return undefined
}

function jsonCompositeEnd(text: string, start: number): number | undefined {
  let depth = 1
  for (let at = start + 1; at < text.length; at++) {
    const char = text[at]
    if (char === '"') {
      const end = jsonStringEnd(text, at)
      if (end === undefined) return undefined
      at = end - 1
    } else if (char === '[' || char === '{') {
      depth++
    } else if (char === ']' || char === '}') {
      if (--depth === 0) return at + 1
    }
  }
  return undefined
}

function jsonEnd(text: string, start: number): number | undefined {
  const first = text[start]
  if (first === '"') return jsonStringEnd(text, start)
  if (first === '[' || first === '{') return jsonCompositeEnd(text, start)
  for (const word of ['true', 'false', 'null']) {
    if (text.startsWith(word, start)) return start + word.length
  }
  jsonNumber.lastIndex = start
  return jsonNumber.test(text) ? jsonNumber.lastIndex : undefined
}

function mismatch(at: number, message: string, capture?: Capture): never {
  const expression = capture ? ` at {{${capture.expression}}}` : ''
  throw new Error(
    `text layout mismatch${expression} (offset ${at}): ${message}`,
  )
}

function ambiguous(at: number, capture: Capture): never {
  return mismatch(
    at,
    'ambiguous capture boundary; add an unambiguous literal separator in import.layout',
    capture,
  )
}

function parseJson(text: string, start: number, capture: Capture): unknown {
  try {
    return JSON.parse(text) as unknown
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    return mismatch(
      start,
      `expected valid ${capture.encoding === 'json' ? 'JSON' : 'base64-encoded JSON'}`,
      capture,
    )
  }
}

function decodeBase64(text: string, start: number, capture: Capture): unknown {
  const bytes = Buffer.from(text, 'base64')
  if (!text || bytes.toString('base64') !== text)
    return mismatch(start, 'expected valid base64-encoded JSON', capture)
  let json: string
  try {
    json = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
      bytes,
    )
  } catch (error) {
    if (!(error instanceof TypeError)) throw error
    return mismatch(start, 'expected UTF-8 in base64-encoded JSON', capture)
  }
  return parseJson(json, start, capture)
}

function sameHex(a: unknown, b: unknown): boolean {
  return (
    typeof a === 'string' &&
    typeof b === 'string' &&
    a.length === 7 &&
    b.length === 7 &&
    hexAt(a, 0) &&
    a.toUpperCase() === b.toUpperCase()
  )
}

type ValuePair = [unknown, unknown]

function compareMembers(a: object, b: object, pending: ValuePair[]): boolean {
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const entries: [string, unknown][] = Object.entries(a)
  if (entries.length !== Object.keys(b).length) return false
  for (const [key, value] of entries) {
    const other = Object.getOwnPropertyDescriptor(b, key)
    if (!other) return false
    pending.push([value, other.value as unknown])
  }
  return true
}

function sameValue(first: unknown, second: unknown): boolean {
  if (first === second) return true
  const pending: ValuePair[] = [[first, second]]
  while (pending.length) {
    const pair = pending.pop()
    if (!pair) break
    const [a, b] = pair
    if (a === b || sameHex(a, b)) continue
    if (
      a === null ||
      b === null ||
      typeof a !== 'object' ||
      typeof b !== 'object'
    )
      return false
    if (!compareMembers(a, b, pending)) return false
  }
  return true
}

function agrees(a: Captured, value: unknown, raw: boolean): boolean {
  if (a.raw !== raw) {
    const typed = a.raw ? value : a.value
    if (typeof typed === 'number' || typeof typed === 'boolean')
      return (a.raw ? a.value : value) === String(typed)
  }
  return sameValue(a.value, value)
}

function setCapture(capture: Capture, value: unknown) {
  const { node, expression, encoding } = capture
  const next = { expression, raw: encoding === 'raw', value }
  if (node.captured && !agrees(node.captured, value, next.raw))
    throw new Error(
      `text layout mismatch at {{${expression}}}: conflicting captures for the same JSON Pointer`,
    )
  if (!node.captured || node.captured.raw) node.captured = next
}

const indexKey = /^(0|[1-9][0-9]*)$/

function container(node: Node, root: boolean): object {
  if (!root) {
    const indices = node.children
      .keys()
      .every((key) => indexKey.test(key) && Number(key) < 0xffffffff)
    if (indices) return []
  }
  return {}
}

function capturedMember(
  value: unknown,
  key: string,
  owner: Captured,
  child: Node,
): unknown {
  const property =
    value !== null &&
    typeof value === 'object' &&
    (!Array.isArray(value) || indexKey.test(key))
      ? Object.getOwnPropertyDescriptor(value, key)
      : undefined
  const member: unknown = property?.value
  if (!property || (child.captured && !agrees(child.captured, member, false)))
    throw new Error(
      `text layout mismatch at {{${owner.expression}}}: conflicting capture for member ${JSON.stringify(key)}`,
    )
  return member
}

function materialize(root: Node): unknown {
  const result = root.captured ? root.captured.value : container(root, true)
  const pending = [{ node: root, value: result, owner: root.captured }]
  while (pending.length) {
    const entry = pending.pop()
    if (!entry) break
    const { node, owner, value } = entry
    for (const [key, child] of node.children) {
      const member = owner
        ? capturedMember(value, key, owner, child)
        : child.captured
          ? child.captured.value
          : container(child, false)
      if (!owner)
        // Unlike direct assignment, this treats "__proto__" as an own key.
        Object.defineProperty(value, key, {
          value: member,
          enumerable: true,
          configurable: true,
          writable: true,
        })
      if (child.children.size)
        pending.push({
          node: child,
          value: member,
          owner: owner ?? child.captured,
        })
    }
  }
  return result
}

function adjacentRawEnd(
  input: LayoutInput,
  start: number,
  capture: Capture,
  next: Capture,
): number {
  const boundary = hexAt(input.text, start) ? start + 7 : undefined
  if (next.encoding === 'raw' && (next.after.length || !next.next)) {
    const following = input.seek(
      next.after,
      boundary ?? start,
      input.limit(start),
      !next.next,
    )
    const suffix = (following?.at ?? -1) - 7
    if (suffix < start || !hexAt(input.text, suffix))
      return boundary ?? ambiguous(start, capture)
    if (boundary !== undefined && boundary !== suffix)
      return ambiguous(start, capture)
    return suffix
  }
  return boundary ?? ambiguous(start, capture)
}

function readRaw(input: LayoutInput, start: number, capture: Capture): Parsed {
  const { next } = capture
  if (next && !capture.after.length) {
    const end = adjacentRawEnd(input, start, capture, next)
    return { at: end, end, value: input.text.slice(start, end) }
  }
  const boundary = input.seek(
    capture.after,
    start,
    input.limit(start),
    next === undefined,
  )
  if (!boundary)
    return mismatch(
      start,
      'expected a single-line scalar followed by the layout literal',
      capture,
    )
  return { ...boundary, value: input.text.slice(start, boundary.at) }
}

function checkAdjacentNumber(
  input: LayoutInput,
  start: number,
  end: number,
  capture: Capture,
) {
  const next = capture.next
  const { text } = input
  const sign = text[start] === '-' ? 1 : 0
  if (next?.encoding === 'raw' && !hexAt(text, end) && end - start > sign + 1)
    ambiguous(end, capture)
  if (next?.encoding === 'json' && skipSpace(text, end) >= input.end)
    ambiguous(end, capture)
}

function jsonBoundary(
  input: LayoutInput,
  capture: Capture,
  start: number,
  end: number,
): Boundary | undefined {
  const { after, next } = capture
  const terminal = next === undefined
  const boundary = input.match(after, end, terminal)
  if (boundary !== undefined) return { at: end, end: boundary }
  if (after[0]?.kind !== 'text') return undefined
  const spaced = input.match(after, skipHorizontal(input.text, end), terminal)
  if (spaced !== undefined) return { at: end, end: spaced }
  if (!numberAt(input.text, start)) return undefined
  // A digit or exponent marker may be the literal, not part of the number.
  const prefix = input.seek(after, start + 1, end - 1, terminal)
  return prefix && /[0-9]/.test(input.text[prefix.at - 1] ?? '')
    ? prefix
    : undefined
}

function numberAt(text: string, start: number): boolean {
  return text[start] === '-' || /[0-9]/.test(text[start] ?? '')
}

function readJson(
  input: LayoutInput,
  cursor: number,
  capture: Capture,
): Parsed {
  const { text } = input
  const start = skipSpace(text, cursor)
  const end = jsonEnd(text, start)
  if (end === undefined) return mismatch(start, 'expected valid JSON', capture)
  if (!capture.after.length && numberAt(text, start))
    checkAdjacentNumber(input, start, end, capture)
  const boundary = jsonBoundary(input, capture, start, end)
  if (!boundary) return mismatch(end, 'expected literal after JSON', capture)
  const value = parseJson(text.slice(start, boundary.at), start, capture)
  return { ...boundary, value }
}

function readBase64(
  input: LayoutInput,
  start: number,
  capture: Capture,
): Parsed {
  const terminal = capture.next === undefined
  const { text } = input
  base64.lastIndex = start
  const end = base64.test(text) ? base64.lastIndex : start
  const matched = input.match(capture.after, end, terminal)
  const boundary =
    matched === undefined
      ? input.seek(capture.after, start, input.limit(start), terminal)
      : { at: end, end: matched }
  if (!boundary)
    return mismatch(end, 'expected literal after base64-encoded JSON', capture)
  const value = decodeBase64(text.slice(start, boundary.at), start, capture)
  return { ...boundary, value }
}

function readCapture(
  input: LayoutInput,
  start: number,
  capture: Capture,
): Parsed {
  if (capture.encoding === 'raw') return readRaw(input, start, capture)
  if (capture.encoding === 'json') return readJson(input, start, capture)
  return readBase64(input, start, capture)
}

export function readTextLayout(layout: string, text: string): unknown {
  const { root, before, first } = compileLayout(
    layout.replaceAll(/\r\n?/g, '\n'),
  )
  const normalized = text.replaceAll(/\r\n?/g, '\n')
  const input = new LayoutInput(normalized)
  const start =
    normalized.startsWith('\uFEFF') && !layout.startsWith('\uFEFF') ? 1 : 0
  const opening = input.match(before, start, first === undefined)
  if (opening === undefined) return mismatch(start, 'expected opening literal')
  let cursor = opening
  let previousRaw: Capture | undefined
  for (let capture = first; capture; capture = capture.next) {
    const { encoding, after, next } = capture
    const parsed = readCapture(input, cursor, capture)
    const delimited = encoding === 'raw' && (after.length || !next)
    if (delimited && previousRaw) {
      const prior = input.seek(previousRaw.after, cursor, parsed.at, false)
      if (prior && prior.end <= parsed.at)
        return ambiguous(prior.at, previousRaw)
    }
    setCapture(capture, parsed.value)
    cursor = parsed.end
    previousRaw =
      delimited && !after.some((part) => part.kind === 'line')
        ? capture
        : undefined
  }
  return materialize(root)
}
