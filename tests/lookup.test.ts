import { afterEach, expect, test } from 'bun:test'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

const cli = join(import.meta.dir, '../src/cli.ts')
const temporary: string[] = []

afterEach(() => {
  for (const path of temporary.splice(0)) {
    rmSync(path, { recursive: true, force: true })
  }
})

function workspace() {
  const dir = mkdtempSync(join(tmpdir(), 'themer-lookup-'))
  temporary.push(dir)
  return dir
}

function run(dir: string, args: string[], config = join(dir, 'config')) {
  return Bun.spawnSync([process.execPath, cli, ...args], {
    cwd: dir,
    env: { ...process.env, HOME: dir, XDG_CONFIG_HOME: config },
    stdout: 'pipe',
    stderr: 'pipe',
  })
}

function input(path: string, source: string) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, source)
}

const theme = `version: 1
name: dusk
palette: { ink: '#F1DAB3' }
tokens: { text.primary: '{palette.ink}' }
`

const localKitty = `version: 1
target: kitty
renderer: key-value
artifact: local.conf
fields:
  foreground: { token: text.primary }
`

test('build resolves both theme and template names from the Themer home', async () => {
  const dir = workspace()
  input(join(dir, 'config/themer/themes/dusk.yaml'), theme)
  input(join(dir, 'config/themer/templates/kitty.yml'), localKitty)
  input(join(dir, 'dusk.yaml'), 'not a theme')

  const result = run(dir, [
    'build',
    'dusk',
    '--target',
    'kitty',
    '--out',
    'out',
  ])

  expect(result.stderr.toString()).toBe('')
  expect(result.exitCode).toBe(0)
  expect(await Bun.file(join(dir, 'out/kitty/local.conf')).text()).toBe(
    'foreground #F1DAB3\n',
  )
})

test.each(['', 'relative-config'])(
  'uses ~/.config when XDG_CONFIG_HOME is %j',
  async (config) => {
    const dir = workspace()
    input(join(dir, '.config/themer/themes/dusk.yaml'), theme)
    input(join(dir, '.config/themer/templates/kitty.yaml'), localKitty)

    const result = run(
      dir,
      ['build', 'dusk', '--target', 'kitty', '--out', 'out'],
      config,
    )

    expect(result.stderr.toString()).toBe('')
    expect(result.exitCode).toBe(0)
    expect(await Bun.file(join(dir, 'out/kitty/local.conf')).text()).toBe(
      'foreground #F1DAB3\n',
    )
  },
)

test.each([
  ['themes', 'dusk'],
  ['templates', 'kitty'],
])('rejects ambiguous %s and allows an explicit path', async (kind, name) => {
  const dir = workspace()
  const local = join(dir, 'config/themer')
  const themeFile = join(local, 'themes/dusk.yaml')
  const templateFile = join(local, 'templates/kitty.yaml')
  input(themeFile, theme)
  input(templateFile, localKitty)
  input(join(local, kind, `${name}.json`), '{}')

  const ambiguous = run(dir, [
    'build',
    'dusk',
    '--target',
    'kitty',
    '--out',
    'out',
  ])
  expect(ambiguous.exitCode).toBe(1)
  expect(ambiguous.stderr.toString()).toContain('DOCUMENT_AMBIGUOUS')
  expect(existsSync(join(dir, 'out'))).toBe(false)

  const explicit = run(dir, [
    'build',
    themeFile,
    '--target',
    templateFile,
    '--out',
    'out',
  ])
  expect(explicit.stderr.toString()).toBe('')
  expect(explicit.exitCode).toBe(0)
  expect(await Bun.file(join(dir, 'out/kitty/local.conf')).text()).toBe(
    'foreground #F1DAB3\n',
  )
})

test('named lookup does not discover a theme in the current directory', () => {
  const dir = workspace()
  input(join(dir, 'dusk.yaml'), theme)

  const result = run(dir, [
    'build',
    'dusk',
    '--target',
    'kitty',
    '--out',
    'out',
  ])

  expect(result.exitCode).toBe(1)
  expect(result.stderr.toString()).toContain('No theme named dusk')
  expect(existsSync(join(dir, 'out'))).toBe(false)
})

test('bundled Kitty and OMP templates build the example with no local mappings', async () => {
  const dir = workspace()
  const sample = join(import.meta.dir, '../examples/dusk.yaml')
  input(join(dir, 'kitty.yaml'), 'not a template')

  const result = run(dir, [
    'build',
    sample,
    '--target',
    'kitty',
    '--target',
    'omp',
    '--out',
    'out',
  ])

  expect(result.stderr.toString()).toBe('')
  expect(result.exitCode).toBe(0)
  const kitty = await Bun.file(join(dir, 'out/kitty/theme.conf')).text()
  expect(kitty).toContain('color1 #E4777A\n')
  expect(kitty).toContain('color9 #FFA09D\n')
  const omp: unknown = JSON.parse(
    await Bun.file(join(dir, 'out/omp/theme.json')).text(),
  )
  expect(omp).toMatchObject({
    name: 'dusk',
    colors: { accent: '#C099E4', success: '#A1C28F' },
  })
})

test('template get copies the bundle, refuses overwrite, and honors an explicit destination', async () => {
  const dir = workspace()
  const path = join(dir, 'config/themer/templates/kitty.yaml')
  const bundle = await Bun.file(
    join(import.meta.dir, '../templates/kitty.yaml'),
  ).text()

  const first = run(dir, ['template', 'get', 'kitty'])
  expect(first.stderr.toString()).toBe('')
  expect(first.exitCode).toBe(0)
  expect(await Bun.file(path).text()).toBe(bundle)
  writeFileSync(path, localKitty)

  const repeat = run(dir, ['template', 'get', 'kitty'])
  expect(repeat.exitCode).toBe(1)
  expect(repeat.stderr.toString()).toContain('OUTPUT_EXISTS')
  expect(await Bun.file(path).text()).toBe(localKitty)

  const explicit = run(dir, [
    'template',
    'get',
    'kitty',
    '--out',
    './copies/kitty.yaml',
  ])
  expect(explicit.stderr.toString()).toBe('')
  expect(explicit.exitCode).toBe(0)
  expect(await Bun.file(join(dir, 'copies/kitty.yaml')).text()).toBe(bundle)
})

test('default export refuses to make an existing YAML alias ambiguous', () => {
  const dir = workspace()
  input(join(dir, 'config/themer/templates/kitty.yml'), localKitty)

  const result = run(dir, ['template', 'get', 'kitty'])

  expect(result.exitCode).toBe(1)
  expect(result.stderr.toString()).toContain('OUTPUT_EXISTS')
  expect(existsSync(join(dir, 'config/themer/templates/kitty.yaml'))).toBe(
    false,
  )
})

test('a malformed local template is never replaced with the bundled mapping', () => {
  const dir = workspace()
  input(join(dir, 'config/themer/templates/kitty.yaml'), 'not a template')
  const sample = join(import.meta.dir, '../examples/dusk.yaml')

  const result = run(dir, [
    'build',
    sample,
    '--target',
    'kitty',
    '--out',
    'out',
  ])

  expect(result.exitCode).toBe(1)
  expect(result.stderr.toString()).toContain('DOCUMENT_SCHEMA')
  expect(existsSync(join(dir, 'out'))).toBe(false)
})

test('new writes an editable theme that builds both bundled targets by name', async () => {
  const dir = workspace()
  const created = run(dir, ['new', 'twilight'])
  const path = join(dir, 'config/themer/themes/twilight.yaml')

  expect(created.stderr.toString()).toBe('')
  expect(created.exitCode).toBe(0)
  expect(created.stdout.toString().trim()).toBe(path)
  expect(await Bun.file(path).text()).toContain('name: twilight\n')

  const built = run(dir, [
    'build',
    'twilight',
    '--target',
    'kitty',
    '--target',
    'omp',
    '--out',
    'out',
  ])
  expect(built.stderr.toString()).toBe('')
  expect(built.exitCode).toBe(0)
  const omp: unknown = JSON.parse(
    await Bun.file(join(dir, 'out/omp/theme.json')).text(),
  )
  expect(omp).toMatchObject({ name: 'twilight', colors: { accent: '#C099E4' } })
  expect(await Bun.file(join(dir, 'out/kitty/theme.conf')).text()).toContain(
    'color9 #FFA09D\n',
  )
})

test('new --out writes only to the requested file and never replaces it', async () => {
  const dir = workspace()
  const path = join(dir, 'scratch/42.yaml')
  const created = run(dir, ['new', '42', '--out', './scratch/42.yaml'])

  expect(created.stderr.toString()).toBe('')
  expect(created.exitCode).toBe(0)
  expect(existsSync(join(dir, 'config'))).toBe(false)
  const build = run(dir, [
    'build',
    './scratch/42.yaml',
    '--target',
    'omp',
    '--out',
    'out',
  ])
  expect(build.stderr.toString()).toBe('')
  expect(build.exitCode).toBe(0)
  const omp: unknown = JSON.parse(
    await Bun.file(join(dir, 'out/omp/theme.json')).text(),
  )
  expect(omp).toMatchObject({ name: '42' })
  writeFileSync(path, 'edited by the user')

  const repeat = run(dir, ['new', '42', '--out', './scratch/42.yaml'])
  expect(repeat.exitCode).toBe(1)
  expect(repeat.stderr.toString()).toContain('OUTPUT_EXISTS')
  expect(await Bun.file(path).text()).toBe('edited by the user')
})

test('new refuses to introduce an ambiguous named theme', async () => {
  const dir = workspace()
  const path = join(dir, 'config/themer/themes/twilight.json')
  input(path, '{}')

  const result = run(dir, ['new', 'twilight'])

  expect(result.exitCode).toBe(1)
  expect(result.stderr.toString()).toContain('OUTPUT_EXISTS')
  expect(await Bun.file(path).text()).toBe('{}')
  expect(existsSync(join(dirname(path), 'twilight.yaml'))).toBe(false)
})

test('template list shows active local overrides and bundled defaults by lookup name', () => {
  const dir = workspace()
  const local = join(dir, 'config/themer/templates')
  input(join(local, 'kitty.yml'), localKitty)
  input(
    join(local, 'custom.json'),
    JSON.stringify({
      version: 1,
      target: 'editor',
      renderer: 'json',
      artifact: 'theme.json',
      fields: { foreground: { token: 'text.primary' } },
    }),
  )
  input(join(local, 'README.txt'), 'ignored')

  const result = run(dir, ['template', 'list', '--json'])

  expect(result.stderr.toString()).toBe('')
  expect(result.exitCode).toBe(0)
  const listing: unknown = JSON.parse(result.stdout.toString())
  if (
    !listing ||
    typeof listing !== 'object' ||
    !('version' in listing) ||
    !('templates' in listing) ||
    !Array.isArray(listing.templates)
  ) {
    throw new Error('expected a versioned template listing')
  }
  const entries: readonly unknown[] = listing.templates
  expect(listing.version).toBe(1)
  expect(entries).toContainEqual({
    name: 'custom',
    target: 'editor',
    source: 'local',
    path: join(local, 'custom.json'),
  })
  expect(entries).toContainEqual({
    name: 'kitty',
    target: 'kitty',
    source: 'local',
    path: join(local, 'kitty.yml'),
  })
  expect(entries).toContainEqual({
    name: 'omp',
    target: 'omp',
    source: 'bundled',
    path: join(import.meta.dir, '../templates/omp.yaml'),
  })
})

test('template list refuses to advertise an ambiguous override as active', () => {
  const dir = workspace()
  const local = join(dir, 'config/themer/templates')
  input(join(local, 'kitty.yaml'), localKitty)
  input(join(local, 'kitty.json'), '{}')

  const result = run(dir, ['template', 'list'])

  expect(result.exitCode).toBe(1)
  expect(result.stdout.toString()).toBe('')
  expect(result.stderr.toString()).toContain('DOCUMENT_AMBIGUOUS')
})

test('an exported Kitty template keeps its color-only output validation', async () => {
  const dir = workspace()
  const newTheme = run(dir, ['new', 'dusk'])
  const exported = run(dir, ['template', 'get', 'kitty'])
  expect(newTheme.exitCode).toBe(0)
  expect(exported.exitCode).toBe(0)
  const path = join(dir, 'config/themer/templates/kitty.yaml')
  const template = await Bun.file(path).text()
  writeFileSync(
    path,
    template.replace('fields:\n', 'fields:\n  font_size: { literal: 14 }\n'),
  )
  const result = run(dir, [
    'build',
    'dusk',
    '--target',
    'kitty',
    '--out',
    'out',
  ])
  expect(result.exitCode).toBe(1)
  expect(result.stderr.toString()).toContain('NATIVE_VALUE: kitty font_size')
  expect(existsSync(join(dir, 'out'))).toBe(false)
})
