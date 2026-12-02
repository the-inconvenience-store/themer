import { Diagnostic } from './diagnostic.ts'
import { type NativeObject, type NativeValue } from './native.ts'

// OMP 19.4.1: docs/theme.md and packages/tui/src/theme/schema.ts.
const requiredColors = [
  'accent',
  'border',
  'borderAccent',
  'borderMuted',
  'success',
  'error',
  'warning',
  'muted',
  'dim',
  'text',
  'thinkingText',
  'selectedBg',
  'userMessageBg',
  'customMessageBg',
  'toolPendingBg',
  'toolSuccessBg',
  'toolErrorBg',
  'statusLineBg',
  'userMessageText',
  'customMessageText',
  'customMessageLabel',
  'toolTitle',
  'toolOutput',
  'mdHeading',
  'mdLink',
  'mdLinkUrl',
  'mdCode',
  'mdCodeBlock',
  'mdCodeBlockBorder',
  'mdQuote',
  'mdQuoteBorder',
  'mdHr',
  'mdListBullet',
  'toolDiffAdded',
  'toolDiffRemoved',
  'toolDiffContext',
  'syntaxComment',
  'syntaxKeyword',
  'syntaxFunction',
  'syntaxVariable',
  'syntaxString',
  'syntaxNumber',
  'syntaxType',
  'syntaxOperator',
  'syntaxPunctuation',
  'thinkingOff',
  'thinkingMinimal',
  'thinkingLow',
  'thinkingMedium',
  'thinkingHigh',
  'thinkingXhigh',
  'bashMode',
  'pythonMode',
  'statusLineSep',
  'statusLineModel',
  'statusLinePath',
  'statusLineGitClean',
  'statusLineGitDirty',
  'statusLineContext',
  'statusLineSpend',
  'statusLineStaged',
  'statusLineDirty',
  'statusLineUntracked',
  'statusLineOutput',
  'statusLineCost',
  'statusLineSubagents',
]
const knownColors = Object.fromEntries(
  [
    ...requiredColors,
    'assistantMessageText',
    'btwMode',
    'mdExtensionLink',
    'thinkingMax',
    'subagent1',
    'subagent2',
    'subagent3',
    'subagent4',
    'subagent5',
    'subagent6',
  ].map((key) => [key, true]),
)
const exportColors = { pageBg: true, cardBg: true, infoBg: true }
const terminalColors = {
  background: true,
  foreground: true,
  chrome: true,
  widget: true,
}
const knownFields = {
  name: true,
  colors: true,
  vars: true,
  export: true,
  terminal: true,
}

function object(value: NativeValue | undefined, path: string): NativeObject {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Diagnostic('NATIVE_VALUE', `omp ${path}: expected an object`)
  }
  return value
}

function field(section: string, key: string, known: object) {
  if (!Object.hasOwn(known, key)) {
    throw new Diagnostic(
      'NATIVE_FIELD',
      `omp ${section}${key}: not a supported theme field`,
    )
  }
}

function color(value: NativeValue, path: string, vars?: NativeObject) {
  if (typeof value === 'string') {
    if (
      value === '' ||
      /^#[\da-f]{6}$/i.test(value) ||
      (vars && Object.hasOwn(vars, value))
    )
      return
  } else if (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 255
  ) {
    return
  }
  throw new Diagnostic(
    'NATIVE_VALUE',
    `omp ${path}: expected a hex color, ANSI index, terminal default, or defined variable`,
  )
}

function checkExport(value: NativeValue, vars: NativeObject | undefined) {
  for (const [key, entry] of Object.entries(object(value, 'export'))) {
    field('export.', key, exportColors)
    color(entry, `export.${key}`, vars)
  }
}

function checkTerminal(value: NativeValue, vars: NativeObject | undefined) {
  for (const [key, entry] of Object.entries(object(value, 'terminal'))) {
    if (key === 'ansi') {
      if (!Array.isArray(entry) || entry.length !== 16) {
        throw new Diagnostic(
          'NATIVE_VALUE',
          'omp terminal.ansi: expected exactly 16 colors',
        )
      }
      for (const [index, slot] of entry.entries())
        color(slot, `terminal.ansi.${index}`, vars)
    } else {
      field('terminal.', key, terminalColors)
      color(entry, `terminal.${key}`, vars)
    }
  }
}

export function canResetOmp(path: readonly string[]): boolean {
  const [section, key, index] = path
  if (!key) return false
  if (path.length === 2) {
    if (section === 'colors') return Object.hasOwn(knownColors, key)
    if (section === 'export') return Object.hasOwn(exportColors, key)
    if (section === 'terminal') return Object.hasOwn(terminalColors, key)
    return section === 'vars'
  }
  return (
    path.length === 3 &&
    section === 'terminal' &&
    key === 'ansi' &&
    index !== undefined &&
    /^\d+$/.test(index)
  )
}

export function checkOmp(fields: NativeObject) {
  for (const key of Object.keys(fields)) field('', key, knownFields)
  if (typeof fields.name !== 'string' || !fields.name.trim()) {
    throw new Diagnostic(
      'NATIVE_VALUE',
      'omp name: expected a non-empty string',
    )
  }
  const colors = object(fields.colors, 'colors')
  const vars =
    fields.vars === undefined ? undefined : object(fields.vars, 'vars')
  if (vars) {
    for (const [key, value] of Object.entries(vars)) color(value, `vars.${key}`)
  }
  for (const key of requiredColors) {
    if (!Object.hasOwn(colors, key))
      throw new Diagnostic(
        'NATIVE_REQUIRED',
        `omp colors.${key}: required color is missing`,
      )
  }
  for (const [key, value] of Object.entries(colors)) {
    field('colors.', key, knownColors)
    color(value, `colors.${key}`, vars)
  }
  if (fields.export !== undefined) checkExport(fields.export, vars)
  if (fields.terminal !== undefined) checkTerminal(fields.terminal, vars)
}
