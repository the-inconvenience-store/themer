import { afterEach, expect, test } from 'bun:test'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { isMap, parseDocument } from 'yaml'

const cli = join(import.meta.dir, '../src/cli.ts')
const temporary: string[] = []

function workspace() {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'themer-import-')))
  temporary.push(dir)
  return dir
}

afterEach(() => {
  for (const dir of temporary.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

function input(dir: string, name: string, contents: string) {
  const path = join(dir, name)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, contents)
  return path
}

function run(dir: string, ...args: string[]) {
  return Bun.spawnSync([process.execPath, cli, ...args], {
    cwd: dir,
    env: { ...process.env, HOME: dir, XDG_CONFIG_HOME: join(dir, 'config') },
    stdout: 'pipe',
    stderr: 'pipe',
  })
}

const recipe = `version: 2
target: unfamiliar-editor
renderer: json
extension: json
fields:
  name: { metadata: name }
  foreground: { token: text.primary }
  background: { token: surface.default }
  selection: { token: selection.foreground, fallback: [text.primary] }
import:
  required: [text.primary, surface.default]
  tokens:
    text.primary: ['/style~0set/fg~1main/1']
    surface.default: ['/missing', '/colors/old', '/colors/empty', '/colors/primary', '/colors/fallback']
    selection.foreground: ['/colors/copy']
`

const styles = { 'style~set': { 'fg/main': ['#119933', '#0a0b0c'] } }

async function buildColors(
  dir: string,
  theme: string,
  template: string,
  filename: string,
) {
  const result = run(dir, 'build', theme, '--target', template, '--out', 'out')
  expect(result.stderr.toString()).toBe('')
  expect(result.exitCode).toBe(0)
  const artifact: unknown = await Bun.file(
    join(dir, 'out/unfamiliar-editor', filename),
  ).json()
  return artifact
}

test('imports nested native colors using a user recipe and builds the result', async () => {
  const dir = workspace()
  const template = input(dir, 'recipe.yaml', recipe)
  input(
    dir,
    'native.json',
    JSON.stringify({
      ...styles,
      colors: {
        old: null,
        empty: '',
        primary: 0,
        fallback: '#FFFFFF',
        copy: 0x0a0b0c,
      },
    }),
  )
  const destination = './exports/renamed.yaml'
  const result = run(
    dir,
    'import',
    'native.json',
    '--from',
    template,
    '--name',
    'borrowed',
    '--out',
    destination,
  )

  const path = join(dir, destination)
  expect(result.stderr.toString()).toBe('')
  expect(result.exitCode).toBe(0)
  expect(result.stdout.toString().trim()).toBe(path)
  expect(existsSync(join(dir, 'config'))).toBe(false)

  const theme = parseDocument(await Bun.file(path).text())
  const primary: unknown = theme.getIn(['tokens', 'text.primary'])
  expect(primary).toMatch(/^\{palette\.[^}]+\}$/)
  expect(theme.getIn(['tokens', 'selection.foreground'])).toBe(primary)
  const palette: unknown = theme.get('palette')
  if (!isMap(palette)) throw new Error('Expected a theme palette mapping')
  expect(palette.items).toHaveLength(2)

  expect(
    await buildColors(dir, destination, template, 'borrowed.json'),
  ).toEqual({
    name: 'borrowed',
    foreground: '#0A0B0C',
    background: '#000000',
    selection: '#0A0B0C',
  })
})

test('imports a YAML color map with a bundled recipe without exporting it', async () => {
  const dir = workspace()
  const source = input(
    dir,
    'native.yaml',
    `colors:
  text: '#ABCDEF'
  accent: '#AA8822'
  selectedBg: '#123456'
  statusLineBg: '#234567'
`,
  )
  const destination = './borrowed.yaml'
  const result = run(
    dir,
    'import',
    source,
    '--from',
    'omp',
    '--name',
    'borrowed',
    '--out',
    destination,
  )

  expect(result.stderr.toString()).toBe('')
  expect(result.exitCode).toBe(0)
  expect(existsSync(join(dir, 'config'))).toBe(false)

  const built = run(
    dir,
    'build',
    destination,
    '--target',
    'omp',
    '--out',
    'out',
  )
  expect(built.stderr.toString()).toBe('')
  expect(built.exitCode).toBe(0)
  const artifact: unknown = await Bun.file(
    join(dir, 'out/omp/borrowed.json'),
  ).json()
  expect(artifact).toMatchObject({
    name: 'borrowed',
    colors: { text: '#ABCDEF', accent: '#AA8822', selectedBg: '#123456' },
  })
})

test('imports TOML using a named local recipe and saves a buildable named theme', async () => {
  const dir = workspace()
  input(dir, 'config/themer/templates/editor.yaml', recipe)
  const source = input(
    dir,
    'native.toml',
    `["style~set"]
"fg/main" = ["#119933", "#ABCDEF"]
[colors]
primary = 0xffffff
`,
  )
  const result = run(
    dir,
    'import',
    source,
    '--from',
    'editor',
    '--name',
    'local',
  )

  expect(result.stderr.toString()).toBe('')
  expect(result.exitCode).toBe(0)
  expect(await buildColors(dir, 'local', 'editor', 'local.json')).toEqual({
    name: 'local',
    foreground: '#ABCDEF',
    background: '#FFFFFF',
    selection: '#ABCDEF',
  })
})

test('reuses a build-only TOML template to import a native theme into another app', async () => {
  const dir = workspace()
  const source = input(
    dir,
    'theme.conf',
    '[colors]\nforeground = "#aB12cD"\nbackground = "#101010"\n',
  )
  const from = input(
    dir,
    'from.yaml',
    `version: 2
target: toml-editor
renderer: toml
extension: conf
fields:
  colors:
    foreground: { token: text.primary, fallback: [accent.primary] }
    background: { token: surface.default }
`,
  )
  const to = input(
    dir,
    'to.yaml',
    `version: 2
target: unfamiliar-editor
renderer: json
extension: json
fields:
  color: { token: text.primary }
  canvas: { token: surface.default }
`,
  )
  const result = run(
    dir,
    'import',
    source,
    '--from',
    from,
    '--name',
    'borrowed',
  )
  expect(result.stderr.toString()).toBe('')
  expect(result.exitCode).toBe(0)
  expect(await buildColors(dir, 'borrowed', to, 'borrowed.json')).toEqual({
    color: '#AB12CD',
    canvas: '#101010',
  })
  const theme = parseDocument(
    await Bun.file(result.stdout.toString().trim()).text(),
  )
  expect(theme.hasIn(['tokens', 'accent.primary'])).toBe(false)
})

test('rejects two different native colors for one automatically reversed token', () => {
  const dir = workspace()
  const source = input(dir, 'theme.json', '{"a":"#102030","b":"#405060"}')
  const template = input(
    dir,
    'recipe.yaml',
    `version: 2
target: unfamiliar-editor
renderer: json
extension: json
fields:
  a: { token: accent.primary }
  b: { token: accent.primary }
`,
  )
  const result = run(
    dir,
    'import',
    source,
    '--from',
    template,
    '--name',
    'borrowed',
  )
  expect(result.exitCode).toBe(1)
  expect(result.stderr.toString()).toContain('IMPORT_CONFLICT')
  expect(result.stderr.toString()).toContain('/a')
  expect(result.stderr.toString()).toContain('/b')
  expect(existsSync(join(dir, 'config'))).toBe(false)
})

test('recovers a color from three native plist channels', async () => {
  const dir = workspace()
  const source = input(
    dir,
    'theme.itermcolors',
    `<?xml version="1.0"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Cursor Color</key><dict>
    <key>Green Component</key><real>0.5</real>
    <key>Blue Component</key><integer>1</integer>
    <key>Red Component</key><integer>0</integer>
  </dict>
</dict></plist>`,
  )
  const to = input(
    dir,
    'to.yaml',
    `version: 2
target: unfamiliar-editor
renderer: json
extension: json
fields:
  color: { token: accent.primary }
`,
  )
  const result = run(
    dir,
    'import',
    source,
    '--from',
    'iterm2',
    '--name',
    'borrowed',
  )
  expect(result.stderr.toString()).toBe('')
  expect(result.exitCode).toBe(0)
  expect(await buildColors(dir, 'borrowed', to, 'borrowed.json')).toEqual({
    color: '#0080FF',
  })
})

test('uses an alternate native text layout without duplicating token mappings', async () => {
  const dir = workspace()
  const source = input(dir, 'theme.opts', 'accent=#112233\n')
  const template = input(
    dir,
    'recipe.yaml',
    `version: 2
target: custom-text
renderer: text
extension: opts
layout: |
  --color={{/accent}}
fields:
  accent: { token: accent.primary }
import:
  layout: |
    accent={{/accent}}
`,
  )
  const imported = run(
    dir,
    'import',
    source,
    '--from',
    template,
    '--name',
    'borrowed',
  )
  expect(imported.stderr.toString()).toBe('')
  expect(imported.exitCode).toBe(0)
  const built = run(
    dir,
    'build',
    'borrowed',
    '--target',
    template,
    '--out',
    'out',
  )
  expect(built.stderr.toString()).toBe('')
  expect(built.exitCode).toBe(0)
  expect(
    await Bun.file(join(dir, 'out/custom-text/borrowed.opts')).text(),
  ).toBe('--color=#112233\n')
})

test.each([
  {
    kind: 'an invalid preferred color even when the next path has a color',
    contents: JSON.stringify({
      ...styles,
      colors: { primary: '#ABC', fallback: '#112233' },
    }),
    diagnostic: 'IMPORT_COLOR',
    detail: '/colors/primary',
  },
  {
    kind: 'a missing required role even when another role matches',
    contents: JSON.stringify(styles),
    diagnostic: 'IMPORT_REQUIRED',
    detail: 'surface.default',
  },
  {
    kind: 'a source that is valid YAML but malformed JSON',
    contents:
      '{style~set: {"fg/main": ["#119933", "#ABCDEF"]}, colors: {primary: 0}}',
    diagnostic: 'DOCUMENT_READ',
  },
])(
  'rejects $kind before creating output',
  ({ contents, diagnostic, detail }) => {
    const dir = workspace()
    const source = input(dir, 'native.json', contents)
    const template = input(dir, 'recipe.yaml', recipe)
    const result = run(
      dir,
      'import',
      source,
      '--from',
      template,
      '--name',
      'borrowed',
      '--out',
      './exports/borrowed.yaml',
    )

    expect(result.exitCode).toBe(1)
    const error = result.stderr.toString()
    expect(error).toContain(diagnostic)
    expect(error).toContain(detail ?? source)
    expect(existsSync(join(dir, 'exports'))).toBe(false)
    expect(existsSync(join(dir, 'config'))).toBe(false)
  },
)

test('a hex-only recipe rejects a terminal palette index instead of treating it as packed RGB', () => {
  const dir = workspace()
  const source = input(
    dir,
    'native.json',
    '{"colors":{"text":"#E5CCD8","accent":9}}',
  )
  const result = run(
    dir,
    'import',
    source,
    '--from',
    'omp',
    '--name',
    'borrowed',
  )
  expect(result.exitCode).toBe(1)
  expect(result.stderr.toString()).toContain('IMPORT_COLOR: omp accent.primary')
  expect(existsSync(join(dir, 'config'))).toBe(false)
})

test.each([
  {
    kind: 'an explicit destination file',
    existing: 'exports/borrowed.yaml',
    flags: ['--out', './exports/borrowed.yaml'],
  },
  {
    kind: 'a theme with the same name and a different extension',
    existing: 'config/themer/themes/borrowed.json',
    flags: [],
  },
])('refuses to replace $kind', async ({ existing, flags }) => {
  const dir = workspace()
  const source = input(
    dir,
    'native.json',
    JSON.stringify({ ...styles, colors: { primary: '#112233' } }),
  )
  const template = input(dir, 'recipe.yaml', recipe)
  const path = input(dir, existing, 'existing theme contents\n')
  const result = run(
    dir,
    'import',
    source,
    '--from',
    template,
    '--name',
    'borrowed',
    ...flags,
  )

  expect(result.exitCode).toBe(1)
  expect(result.stderr.toString()).toContain('OUTPUT_EXISTS')
  expect(result.stderr.toString()).toContain(path)
  expect(await Bun.file(path).text()).toBe('existing theme contents\n')
  expect(existsSync(join(dir, 'config/themer/themes/borrowed.yaml'))).toBe(
    false,
  )
})
