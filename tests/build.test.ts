import { afterEach, expect, test } from 'bun:test'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const cli = join(import.meta.dir, '../src/cli.ts')
const omp = join(import.meta.dir, '../templates/omp.yaml')
const temporary: string[] = []

afterEach(() => {
  for (const directory of temporary.splice(0)) {
    rmSync(directory, { recursive: true, force: true })
  }
})

function workspace() {
  const directory = mkdtempSync(join(tmpdir(), 'themer-test-'))
  temporary.push(directory)
  return directory
}

function input(directory: string, name: string, text: string) {
  const path = join(directory, name)
  writeFileSync(path, text)
  return path
}

function build(directory: string, theme: string, ...targets: string[]) {
  return Bun.spawnSync(
    [
      process.execPath,
      cli,
      'build',
      theme,
      ...targets.flatMap((target) => ['--target', target]),
      '--out',
      'out',
    ],
    { cwd: directory, stdout: 'pipe', stderr: 'pipe' },
  )
}

const themeYaml = `version: 1
name: charizard
palette:
  cream: '#FFF0D4'
  ember: '#F29C38'
tokens:
  text.primary: '{palette.cream}'
  accent.primary: '{tokens.accent.base}'
  surface.default: '#24212B'
  accent.base: '{palette.ember}'
`

const kittyYaml = `version: 1
target: kitty
renderer: key-value
artifact: theme.conf
fields:
  foreground: { token: text.primary }
  cursor: { token: missing.role, fallback: [accent.primary] }
`

test('build renders native Kitty colors from explicit paths and follows alias chains', async () => {
  const dir = workspace()
  input(dir, 'theme.yaml', themeYaml)
  const target = input(dir, 'kitty.yaml', kittyYaml)

  const result = build(dir, './theme.yaml', target)

  expect(result.stderr.toString()).toBe('')
  expect(result.exitCode).toBe(0)
  expect(await Bun.file(join(dir, 'out/kitty/theme.conf')).text()).toBe(
    'cursor #F29C38\nforeground #FFF0D4\n',
  )
})

test('bundled Ghostty uses repeated palette options with all 16 ANSI slots', async () => {
  const dir = workspace()
  const dusk = join(import.meta.dir, '../examples/dusk.yaml')
  const template = join(import.meta.dir, '../templates/ghostty.yaml')
  const result = build(dir, dusk, template)

  expect(result.stderr.toString()).toBe('')
  expect(result.exitCode).toBe(0)
  const artifact = await Bun.file(join(dir, 'out/ghostty/themer')).text()
  expect(
    artifact.split('\n').filter((line) => line.startsWith('palette = ')),
  ).toEqual(
    [
      '24212B',
      'E4777A',
      'A1C28F',
      'DFAE71',
      '8FAAF9',
      'C099E4',
      '85C7C9',
      'E5CCD8',
      '655B70',
      'FFA09D',
      'C1DFAC',
      'FBD094',
      'B6C6FF',
      'DFC0FF',
      'A9E2E4',
      'F5E7EB',
    ].map((value, index) => `palette = ${index}=#${value}`),
  )
})

test.each([
  [
    'key-equals-value',
    'palette: { "0": { literal: "safe\\nconfig-file = unexpected.conf" } }',
    'palette.0: expected a safe option name and a single-line scalar',
  ],
  ['toml', 'option: { literal: null }', 'TOML cannot represent null'],
  ['plist', 'option: { literal: null }', 'property lists cannot contain null'],
])(
  '%s rejects values its native format cannot represent before any writes',
  (renderer, field, message) => {
    const dir = workspace()
    const theme = input(dir, 'theme.yaml', themeYaml)
    const kitty = input(dir, 'kitty.yaml', kittyYaml)
    const incompatible = input(
      dir,
      'incompatible.yaml',
      `version: 1
target: incompatible
renderer: ${renderer}
artifact: theme.txt
fields:
  ${field}
`,
    )

    const result = build(dir, theme, kitty, incompatible)

    expect(result.exitCode).toBe(1)
    expect(result.stderr.toString()).toContain(message)
    expect(existsSync(join(dir, 'out'))).toBe(false)
  },
)

test('a custom layout composes native text without a registered target', async () => {
  const dir = workspace()
  const theme = input(dir, 'theme.yaml', themeYaml)
  const template = input(
    dir,
    'layout.json',
    JSON.stringify({
      version: 1,
      target: 'unknown-editor',
      renderer: 'text',
      artifact: 'interface.txt',
      layout:
        'color={{/styles/foreground~1primary}}\nlabel={{json:/labels/0}}\nencoded={{base64-json:/labels}}\n',
      fields: {
        styles: { 'foreground/primary': { token: 'text.primary' } },
        labels: [{ literal: '"a\\b"' }],
      },
    }),
  )

  const result = build(dir, theme, template)
  expect(result.stderr.toString()).toBe('')
  expect(result.exitCode).toBe(0)
  const [color, label, encoded] = (
    await Bun.file(join(dir, 'out/unknown-editor/interface.txt')).text()
  ).split('\n')
  expect(color).toBe('color=#FFF0D4')
  expect(label).toBe('label="\\"a\\\\b\\""')
  expect(
    Buffer.from(encoded?.slice('encoded='.length) ?? '', 'base64').toString(),
  ).toBe('["\\"a\\\\b\\""]')
})

test.each([
  ['{{/missing}}', 'field does not exist'],
  ['{{/__proto__}}', 'field does not exist'],
  ['{{/note}}', 'expected a single-line scalar'],
  ['{{/note', 'unclosed interpolation'],
])(
  'a malformed layout %s prevents the entire build from writing',
  (layout, message) => {
    const dir = workspace()
    const theme = input(dir, 'theme.yaml', themeYaml)
    const kitty = input(dir, 'kitty.yaml', kittyYaml)
    const template = input(
      dir,
      'layout.json',
      JSON.stringify({
        version: 1,
        target: 'unknown-editor',
        renderer: 'text',
        artifact: 'interface.txt',
        layout,
        fields: { note: { literal: 'first\nsecond' } },
      }),
    )
    const result = build(dir, theme, kitty, template)
    expect(result.exitCode).toBe(1)
    expect(result.stderr.toString()).toContain(message)
    expect(existsSync(join(dir, 'out'))).toBe(false)
  },
)

test('an unknown target writes nested XML plist values and normalized color channels', async () => {
  const dir = workspace()
  const theme = input(dir, 'theme.yaml', themeYaml)
  const template = input(
    dir,
    'palette.yaml',
    `version: 1
target: unknown-plist
renderer: plist
artifact: colors.plist
fields:
  'key<&':
    - { token: absent.role, fallback: [accent.primary], channel: green }
    - { literal: 'text<&' }
    - { literal: true }
`,
  )
  expect(build(dir, theme, template).exitCode).toBe(0)
  expect(
    await Bun.file(join(dir, 'out/unknown-plist/colors.plist')).text(),
  ).toContain(
    '<key>key&lt;&amp;</key>\n  <array>\n    <real>0.611764705882353</real>\n    <string>text&lt;&amp;</string>\n    <true/>\n  </array>',
  )
})

test('one theme builds Kitty and OMP, and editing Kitty only changes its artifact', async () => {
  const dir = workspace()
  const theme = input(dir, 'theme.yaml', themeYaml)
  const kitty = input(dir, 'kitty.yaml', kittyYaml)
  const output = join(dir, 'out')
  const ompArtifact = Bun.file(join(output, 'omp/theme.json'))
  const kittyArtifact = Bun.file(join(output, 'kitty/theme.conf'))

  const first = build(dir, theme, kitty, omp)
  expect(first.stderr.toString()).toBe('')
  expect(first.exitCode).toBe(0)
  const originalOmp = await ompArtifact.text()
  const native: unknown = JSON.parse(originalOmp)
  expect(native).toMatchObject({
    name: 'charizard',
    colors: { accent: '#F29C38', toolPendingBg: '' },
  })

  rmSync(output, { recursive: true })
  writeFileSync(
    kitty,
    kittyYaml.replace('fallback: [accent.primary]', 'fallback: [text.primary]'),
  )
  const second = build(dir, theme, kitty, omp)
  expect(second.stderr.toString()).toBe('')
  expect(second.exitCode).toBe(0)
  expect(await kittyArtifact.text()).toContain('cursor #FFF0D4\n')
  expect(await ompArtifact.text()).toBe(originalOmp)
})

test('a missing required OMP field prevents writing any target', async () => {
  const dir = workspace()
  const theme = input(dir, 'theme.yaml', themeYaml)
  const kitty = input(dir, 'kitty.yaml', kittyYaml)
  const original = await Bun.file(omp).text()
  const invalid = input(
    dir,
    'invalid-omp.yaml',
    original.replace(/^\s*toolTitle:.*\n/m, ''),
  )

  const result = build(dir, theme, kitty, invalid)

  expect(result.stderr.toString()).toContain('omp colors.toolTitle')
  expect(result.exitCode).toBe(1)
  expect(existsSync(join(dir, 'out'))).toBe(false)
})

test('equivalent YAML and JSON themes render byte-identical artifacts', async () => {
  const yamlDir = workspace()
  const jsonDir = workspace()
  const kitty = input(yamlDir, 'kitty.yaml', kittyYaml)
  const yaml = input(yamlDir, 'theme.yaml', themeYaml)
  const json = input(
    jsonDir,
    'theme.json',
    JSON.stringify({
      tokens: {
        'accent.base': '{palette.ember}',
        'accent.primary': '{tokens.accent.base}',
        'text.primary': '{palette.cream}',
        'surface.default': '#24212B',
      },
      palette: { ember: '#F29C38', cream: '#FFF0D4' },
      name: 'charizard',
      version: 1,
    }),
  )

  expect(build(yamlDir, yaml, kitty).exitCode).toBe(0)
  expect(build(jsonDir, json, kitty).exitCode).toBe(0)
  expect(await Bun.file(join(jsonDir, 'out/kitty/theme.conf')).text()).toBe(
    await Bun.file(join(yamlDir, 'out/kitty/theme.conf')).text(),
  )
})

test.each([
  [
    'cycle.yaml',
    themeYaml.replace('{palette.ember}', '{tokens.accent.primary}'),
    'tokens.accent.primary -> tokens.accent.base -> tokens.accent.primary',
  ],
  [
    'missing.yaml',
    themeYaml.replace('{palette.ember}', '{palette.missing}'),
    'tokens.accent.primary -> tokens.accent.base -> palette.missing',
  ],
  [
    'duplicate.yaml',
    `${themeYaml}name: duplicate\n`,
    'Map keys must be unique',
  ],
  [
    'duplicate.json',
    '{"name":"one","name":"two","version":1,"palette":{},"tokens":{}}',
    'Map keys must be unique',
  ],
])('rejects %s before writing any artifacts', (name, source, diagnostic) => {
  const dir = workspace()
  const theme = input(dir, name, source)
  const kitty = input(dir, 'kitty.yaml', kittyYaml)

  const result = build(dir, theme, kitty)

  expect(result.exitCode).toBe(1)
  expect(result.stderr.toString()).toContain(diagnostic)
  expect(existsSync(join(dir, 'out'))).toBe(false)
})

test('JSON templates can bind native field names that also name binding operators', async () => {
  const dir = workspace()
  const theme = input(dir, 'theme.yaml', themeYaml)
  const target = input(
    dir,
    'custom.yaml',
    `version: 1
target: custom
renderer: json
artifact: config.json
fields:
  metadata:
    literal: { metadata: name }
    unused: { action: omit }
  slots:
    - { token: text.primary }
    - { literal: 7 }
`,
  )

  const result = build(dir, theme, target)

  expect(result.stderr.toString()).toBe('')
  expect(result.exitCode).toBe(0)
  const native: unknown = JSON.parse(
    await Bun.file(join(dir, 'out/custom/config.json')).text(),
  )
  expect(native).toEqual({
    metadata: { literal: 'charizard' },
    slots: ['#FFF0D4', 7],
  })
})

test('rejects omitting array entries instead of shifting later slots', () => {
  const dir = workspace()
  const theme = input(dir, 'theme.yaml', themeYaml)
  const target = input(
    dir,
    'bad-array.json',
    JSON.stringify({
      version: 1,
      target: 'custom',
      renderer: 'json',
      artifact: 'config.json',
      fields: { slots: [{ action: 'omit' }, { literal: 7 }] },
    }),
  )

  const result = build(dir, theme, target)

  expect(result.exitCode).toBe(1)
  expect(result.stderr.toString()).toContain(
    'custom slots.0: cannot omit an array entry',
  )
  expect(existsSync(join(dir, 'out'))).toBe(false)
})

test('an existing artifact blocks the whole build unless overwrite is explicit', async () => {
  const dir = workspace()
  const theme = input(dir, 'theme.yaml', themeYaml)
  const kitty = input(dir, 'kitty.yaml', kittyYaml)
  expect(build(dir, theme, kitty).exitCode).toBe(0)
  const artifact = Bun.file(join(dir, 'out/kitty/theme.conf'))
  writeFileSync(
    kitty,
    kittyYaml.replace('fallback: [accent.primary]', 'fallback: [text.primary]'),
  )

  const conflict = build(dir, theme, omp, kitty)
  expect(conflict.exitCode).toBe(1)
  expect(conflict.stderr.toString()).toContain('OUTPUT_EXISTS')
  expect(existsSync(join(dir, 'out/omp'))).toBe(false)
  expect(await artifact.text()).toContain('cursor #F29C38\n')

  const overwrite = Bun.spawnSync(
    [
      process.execPath,
      cli,
      'build',
      theme,
      '--target',
      kitty,
      '--out',
      'out',
      '--overwrite',
    ],
    { cwd: dir, stdout: 'pipe', stderr: 'pipe' },
  )
  expect(overwrite.stderr.toString()).toBe('')
  expect(overwrite.exitCode).toBe(0)
  expect(await artifact.text()).toContain('cursor #FFF0D4\n')
})

test('duplicate artifact destinations are rejected before the first write', () => {
  const dir = workspace()
  const theme = input(dir, 'theme.yaml', themeYaml)
  const kitty = input(dir, 'kitty.yaml', kittyYaml)

  const result = build(dir, theme, kitty, kitty)

  expect(result.exitCode).toBe(1)
  expect(result.stderr.toString()).toContain('DUPLICATE_OUTPUT')
  expect(existsSync(join(dir, 'out'))).toBe(false)
})

test('templates can write a native reset literal without validation', async () => {
  const dir = workspace()
  const theme = input(dir, 'theme.yaml', themeYaml)
  const kitty = input(
    dir,
    'kitty.yaml',
    `${kittyYaml}  tab_bar_background: { literal: 'none' }\n`,
  )

  const result = build(dir, theme, kitty)

  expect(result.stderr.toString()).toBe('')
  expect(result.exitCode).toBe(0)
  expect(await Bun.file(join(dir, 'out/kitty/theme.conf')).text()).toContain(
    'tab_bar_background none\n',
  )
})

test('JSON output fields may use names reserved by YAML syntax', async () => {
  const dir = workspace()
  const theme = input(dir, 'theme.yaml', themeYaml)
  const target = input(
    dir,
    'custom.json',
    JSON.stringify({
      version: 1,
      target: 'custom',
      renderer: 'json',
      artifact: 'config.json',
      fields: { '<<': { literal: 7 } },
    }),
  )

  const result = build(dir, theme, target)

  expect(result.stderr.toString()).toBe('')
  expect(result.exitCode).toBe(0)
  expect(await Bun.file(join(dir, 'out/custom/config.json')).text()).toBe(
    '{\n  "<<": 7\n}\n',
  )
})

test('inline validation checks resolved data and does not attach to other templates with the same target', async () => {
  const dir = workspace()
  const theme = input(dir, 'theme.yaml', themeYaml)
  const recipe = {
    version: 1,
    target: 'custom',
    renderer: 'json',
    artifact: 'config.json',
    fields: {
      foreground: { token: 'text.primary' },
      mode: { literal: 'auto' },
    },
  }
  const validation = {
    type: 'object',
    properties: { foreground: { const: '#FFF0D4' }, mode: { const: 'manual' } },
  }
  const strict = input(
    dir,
    'strict.json',
    JSON.stringify({ ...recipe, validation }),
  )
  const fail = build(dir, theme, strict)
  expect(fail.exitCode).toBe(1)
  expect(fail.stderr.toString()).toContain('NATIVE_VALUE: custom mode')
  expect(existsSync(join(dir, 'out'))).toBe(false)

  const plain = input(dir, 'plain.json', JSON.stringify(recipe))
  const result = build(dir, theme, plain)
  expect(result.stderr.toString()).toBe('')
  expect(result.exitCode).toBe(0)
  const output: unknown = JSON.parse(
    await Bun.file(join(dir, 'out/custom/config.json')).text(),
  )
  expect(output).toEqual({ foreground: '#FFF0D4', mode: 'auto' })
})

test.each([
  { $async: true, type: 'object' },
  { $ref: 'https://example.invalid/schema.json' },
])(
  'rejects unsupported inline output validation before writing: %j',
  (validation) => {
    const dir = workspace()
    const theme = input(dir, 'theme.yaml', themeYaml)
    const target = input(
      dir,
      'invalid-schema.json',
      JSON.stringify({
        version: 1,
        target: 'custom',
        renderer: 'json',
        artifact: 'config.json',
        fields: { foreground: { token: 'text.primary' } },
        validation,
      }),
    )
    const result = build(dir, theme, target)
    expect(result.exitCode).toBe(1)
    expect(result.stderr.toString()).toContain('OUTPUT_VALIDATION_SCHEMA')
    expect(existsSync(join(dir, 'out'))).toBe(false)
  },
)
