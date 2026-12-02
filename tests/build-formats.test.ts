import { expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'yaml'
import {
  build,
  buildWorkspace,
  input,
  kittyYaml,
  omp,
  themeYaml,
} from './build-fixture.ts'

const workspace = buildWorkspace()

test('bundled Ghostty uses repeated palette options with all 16 ANSI slots', async () => {
  const dir = workspace()
  const dusk = join(import.meta.dir, '../examples/dusk.yaml')
  const template = join(import.meta.dir, '../templates/ghostty.yaml')
  const result = build(dir, dusk, template)

  expect(result.stderr.toString()).toBe('')
  expect(result.exitCode).toBe(0)
  const artifact = await Bun.file(join(dir, 'out/ghostty/dusk')).text()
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
      `version: 2
target: incompatible
renderer: ${renderer}
extension: txt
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

test('a custom layout writes extensionless native text for an unknown target', async () => {
  const dir = workspace()
  const theme = input(dir, 'theme.yaml', themeYaml)
  const template = input(
    dir,
    'layout.json',
    JSON.stringify({
      version: 2,
      target: 'unknown-editor',
      renderer: 'text',
      extension: '',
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
    await Bun.file(join(dir, 'out/unknown-editor/charizard')).text()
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
        version: 2,
        target: 'unknown-editor',
        renderer: 'text',
        extension: 'txt',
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
    `version: 2
target: unknown-plist
renderer: plist
extension: plist
fields:
  'key<&':
    - { token: absent.role, fallback: [accent.primary], channel: green }
    - { literal: 'text<&' }
    - { literal: true }
`,
  )
  expect(build(dir, theme, template).exitCode).toBe(0)
  expect(
    await Bun.file(join(dir, 'out/unknown-plist/charizard.plist')).text(),
  ).toContain(
    '<key>key&lt;&amp;</key>\n  <array>\n    <real>0.611764705882353</real>\n    <string>text&lt;&amp;</string>\n    <true/>\n  </array>',
  )
})

test.each([
  { name: ' ../Crème\\ＤＵＳＫ__  ２?! ', slug: 'creme-dusk-2' },
  { name: 'CON', slug: 'theme-con' },
  { name: 'lPt９', slug: 'theme-lpt9' },
])(
  'build preserves the display name $name while exporting as $slug',
  async ({ name, slug }) => {
    const dir = workspace()
    const theme = input(
      dir,
      'unrelated.yaml',
      themeYaml.replace('name: charizard', `name: ${JSON.stringify(name)}`),
    )
    const target = input(
      dir,
      'recipe.yaml',
      `version: 2
target: custom
renderer: json
extension: JSON9
fields:
  name: { metadata: name }
  slug: { metadata: slug }
`,
    )

    const result = build(dir, theme, target)

    expect(result.stderr.toString()).toBe('')
    expect(result.exitCode).toBe(0)
    const native: unknown = await Bun.file(
      join(dir, 'out/custom', `${slug}.JSON9`),
    ).json()
    expect(native).toEqual({ name, slug })
  },
)

test('Hermes keeps a slug that looks like a YAML 1.1 boolean as a string', async () => {
  const dir = workspace()
  const theme = input(
    dir,
    'theme.yaml',
    themeYaml.replace('name: charizard', "name: 'Yes'"),
  )
  const hermes = join(import.meta.dir, '../templates/hermes.yaml')

  const result = build(dir, theme, hermes)

  expect(result.stderr.toString()).toBe('')
  expect(result.exitCode).toBe(0)
  const text = await Bun.file(join(dir, 'out/hermes/yes.yaml')).text()
  const native: unknown = parse(text, { version: '1.1' })
  expect(native).toMatchObject({ name: 'yes' })
})

test.each(['../冬🌘', 'a'.repeat(201)])(
  'an unusable slug prevents any writes: %s',
  (name) => {
    const dir = workspace()
    const theme = input(
      dir,
      'theme.yaml',
      themeYaml.replace('name: charizard', `name: ${JSON.stringify(name)}`),
    )
    const kitty = input(dir, 'kitty.yaml', kittyYaml)

    const result = build(dir, theme, kitty, omp)

    expect(result.exitCode).toBe(1)
    expect(result.stderr.toString()).toContain('OUTPUT_NAME')
    expect(existsSync(join(dir, 'out'))).toBe(false)
  },
)
