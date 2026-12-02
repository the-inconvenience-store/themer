import { expect, test } from 'bun:test'
import { existsSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  build,
  buildCommand,
  buildWorkspace,
  cli,
  input,
  kittyYaml,
  omp,
  themeYaml,
} from './build-fixture.ts'

const workspace = buildWorkspace()

test('build renders native Kitty colors from explicit paths and follows alias chains', async () => {
  const dir = workspace()
  input(dir, 'theme.yaml', themeYaml)
  const target = input(dir, 'kitty.yaml', kittyYaml)

  const result = build(dir, './theme.yaml', target)

  expect(result.stderr.toString()).toBe('')
  expect(result.exitCode).toBe(0)
  expect(await Bun.file(join(dir, 'out/kitty/charizard.conf')).text()).toBe(
    'cursor #F29C38\nforeground #FFF0D4\n',
  )
})

test('one theme builds Kitty and OMP, and editing Kitty only changes its artifact', async () => {
  const dir = workspace()
  const theme = input(dir, 'theme.yaml', themeYaml)
  const kitty = input(dir, 'kitty.yaml', kittyYaml)
  const output = join(dir, 'out')
  const ompArtifact = Bun.file(join(output, 'omp/charizard.json'))
  const kittyArtifact = Bun.file(join(output, 'kitty/charizard.conf'))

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

test.each([
  {
    label: 'an extension containing a path',
    source: kittyYaml.replace('extension: conf', "extension: '../escape'"),
  },
  {
    label: 'an unknown renderer',
    source: kittyYaml.replace('renderer: key-value', 'renderer: native-kitty'),
  },
  {
    label: 'a legacy v1 template',
    source: kittyYaml
      .replace('version: 2', 'version: 1')
      .replace('extension: conf', 'artifact: theme.conf'),
  },
])('rejects $label before writing any artifacts', ({ source }) => {
  const dir = workspace()
  const theme = input(dir, 'theme.yaml', themeYaml)
  const target = input(dir, 'invalid.yaml', source)

  const result = build(dir, theme, omp, target)

  expect(result.exitCode).toBe(1)
  expect(result.stderr.toString()).toContain('DOCUMENT_SCHEMA')
  expect(result.stderr.toString()).toContain(target)
  expect(existsSync(join(dir, 'out'))).toBe(false)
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
  expect(await Bun.file(join(jsonDir, 'out/kitty/charizard.conf')).text()).toBe(
    await Bun.file(join(yamlDir, 'out/kitty/charizard.conf')).text(),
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
    `version: 2
target: custom
renderer: json
extension: json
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
    await Bun.file(join(dir, 'out/custom/charizard.json')).text(),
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
      version: 2,
      target: 'custom',
      renderer: 'json',
      extension: 'json',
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

test('concurrent builds of different themes share an output directory', async () => {
  const dir = workspace()
  const charizard = input(dir, 'red.yaml', themeYaml)
  const blastoise = input(
    dir,
    'blue.yaml',
    themeYaml.replace('charizard', 'blastoise').replace('#F29C38', '#5599EE'),
  )
  const kitty = input(dir, 'kitty.yaml', kittyYaml)

  const results = await Promise.all(
    [charizard, blastoise].map((theme) => {
      const process = Bun.spawn(buildCommand(theme, kitty), {
        cwd: dir,
        stdout: 'ignore',
        stderr: 'pipe',
      })
      return Promise.all([process.exited, new Response(process.stderr).text()])
    }),
  )

  expect(results).toEqual([
    [0, ''],
    [0, ''],
  ])
  expect(
    await Bun.file(join(dir, 'out/kitty/charizard.conf')).text(),
  ).toContain('cursor #F29C38\n')
  expect(
    await Bun.file(join(dir, 'out/kitty/blastoise.conf')).text(),
  ).toContain('cursor #5599EE\n')
})

test('an existing artifact blocks the whole build unless overwrite is explicit', async () => {
  const dir = workspace()
  const theme = input(dir, 'theme.yaml', themeYaml)
  const kitty = input(dir, 'kitty.yaml', kittyYaml)
  expect(build(dir, theme, kitty).exitCode).toBe(0)
  const artifact = Bun.file(join(dir, 'out/kitty/charizard.conf'))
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

test.each(['conf', 'CONF'])(
  'duplicate destinations with extension %s fail before writing',
  (extension) => {
    const dir = workspace()
    const theme = input(dir, 'theme.yaml', themeYaml)
    const kitty = input(dir, 'kitty.yaml', kittyYaml)

    const second = input(
      dir,
      'second.yaml',
      kittyYaml.replace('extension: conf', `extension: ${extension}`),
    )
    const result = build(dir, theme, kitty, second)

    expect(result.exitCode).toBe(1)
    expect(result.stderr.toString()).toContain('DUPLICATE_OUTPUT')
    expect(existsSync(join(dir, 'out'))).toBe(false)
  },
)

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
  expect(
    await Bun.file(join(dir, 'out/kitty/charizard.conf')).text(),
  ).toContain('tab_bar_background none\n')
})

test('JSON output fields may use names reserved by YAML syntax', async () => {
  const dir = workspace()
  const theme = input(dir, 'theme.yaml', themeYaml)
  const target = input(
    dir,
    'custom.json',
    JSON.stringify({
      version: 2,
      target: 'custom',
      renderer: 'json',
      extension: 'json',
      fields: { '<<': { literal: 7 } },
    }),
  )

  const result = build(dir, theme, target)

  expect(result.stderr.toString()).toBe('')
  expect(result.exitCode).toBe(0)
  expect(await Bun.file(join(dir, 'out/custom/charizard.json')).text()).toBe(
    '{\n  "<<": 7\n}\n',
  )
})

test('inline validation checks resolved data and does not attach to other templates with the same target', async () => {
  const dir = workspace()
  const theme = input(dir, 'theme.yaml', themeYaml)
  const recipe = {
    version: 2,
    target: 'custom',
    renderer: 'json',
    extension: 'json',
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
    await Bun.file(join(dir, 'out/custom/charizard.json')).text(),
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
        version: 2,
        target: 'custom',
        renderer: 'json',
        extension: 'json',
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
