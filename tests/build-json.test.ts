import { afterEach, expect, test } from 'bun:test'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const cli = join(import.meta.dir, '../src/cli.ts')
const sample = join(import.meta.dir, '../examples/dusk.yaml')
const bundledOmp = join(import.meta.dir, '../templates/omp.yaml')
const temporary: string[] = []

afterEach(() => {
  for (const dir of temporary.splice(0))
    rmSync(dir, { force: true, recursive: true })
})

function workspace() {
  const dir = mkdtempSync(join(tmpdir(), 'themer-build-json-'))
  temporary.push(dir)
  return dir
}

function run(dir: string, args: readonly string[]) {
  return Bun.spawnSync([process.execPath, cli, 'build', '--json', ...args], {
    cwd: dir,
    env: { ...process.env, HOME: dir, XDG_CONFIG_HOME: join(dir, 'config') },
    stdout: 'pipe',
    stderr: 'pipe',
  })
}

function build(dir: string, ...targets: string[]) {
  return run(dir, [
    sample,
    '--out',
    join(dir, 'out'),
    ...targets.flatMap((target) => ['--target', target]),
  ])
}

test('build --json reports files and which validation actually ran', async () => {
  const dir = workspace()
  const custom = join(dir, 'custom.json')
  writeFileSync(
    custom,
    JSON.stringify({
      version: 1,
      target: 'custom',
      renderer: 'json',
      artifact: 'theme.json',
      fields: { accent: { token: 'accent.primary' } },
    }),
  )

  const result = build(dir, custom, 'kitty')

  expect(result.exitCode).toBe(0)
  expect(result.stderr.toString()).toBe('')
  const report: unknown = JSON.parse(result.stdout.toString())
  const customPath = join(dir, 'out/custom/theme.json')
  const kittyPath = join(dir, 'out/kitty/theme.conf')
  expect(report).toEqual({
    version: 1,
    ok: true,
    diagnostics: [],
    written: [
      { target: 'custom', path: customPath, validation: 'renderer' },
      { target: 'kitty', path: kittyPath, validation: 'renderer-and-schema' },
    ],
  })
  expect(await Bun.file(customPath).text()).toContain('"accent": "#C099E4"')
  expect(await Bun.file(kittyPath).text()).toContain('cursor #C099E4\n')
})

test('build --json reports a native validation failure before any files are published', async () => {
  const dir = workspace()
  const invalid = join(dir, 'omp.yaml')
  const mapping = await Bun.file(bundledOmp).text()
  writeFileSync(invalid, mapping.replace(/^\s*toolTitle:.*\n/m, ''))

  const result = build(dir, 'kitty', invalid)

  expect(result.exitCode).toBe(1)
  expect(result.stderr.toString()).toBe('')
  const report: unknown = JSON.parse(result.stdout.toString())
  expect(report).toMatchObject({
    version: 1,
    ok: false,
    written: [],
    diagnostics: [
      { code: 'NATIVE_REQUIRED', target: 'omp', field: 'colors.toolTitle' },
    ],
  })
  expect(existsSync(join(dir, 'out'))).toBe(false)
})

test.each([
  { label: 'missing required input', args: [] },
  { label: 'unknown flag', args: ['--unknown-flag'] },
])('build --json reports CLI_USAGE for $label', ({ args }) => {
  const dir = workspace()

  const result = run(dir, args)

  expect(result.exitCode).toBe(1)
  expect(result.stderr.toString()).toBe('')
  const report: unknown = JSON.parse(result.stdout.toString())
  expect(report).toMatchObject({
    version: 1,
    ok: false,
    written: [],
    diagnostics: [{ code: 'CLI_USAGE' }],
  })
})

test('build --json reports a destination conflict with no published files', () => {
  const dir = workspace()
  const path = join(dir, 'out/omp/theme.json')
  mkdirSync(join(dir, 'out/omp'), { recursive: true })
  writeFileSync(path, 'existing file')

  const result = build(dir, 'kitty', 'omp')

  expect(result.exitCode).toBe(1)
  expect(result.stderr.toString()).toBe('')
  const report: unknown = JSON.parse(result.stdout.toString())
  expect(report).toMatchObject({
    version: 1,
    ok: false,
    written: [],
    diagnostics: [{ code: 'OUTPUT_EXISTS', target: 'omp', path }],
  })
  expect(existsSync(join(dir, 'out/kitty'))).toBe(false)
})

test.skipIf(process.platform === 'win32' || process.getuid?.() === 0)(
  'build --json reports exactly the files published before a write failure',
  async () => {
    const dir = workspace()
    const blocked = join(dir, 'out/omp')
    mkdirSync(blocked, { recursive: true })
    chmodSync(blocked, 0o555)

    try {
      const result = build(dir, 'kitty', 'omp')

      expect(result.exitCode).toBe(1)
      expect(result.stderr.toString()).toBe('')
      const report: unknown = JSON.parse(result.stdout.toString())
      const written = join(dir, 'out/kitty/theme.conf')
      const failed = join(blocked, 'theme.json')
      expect(report).toMatchObject({
        version: 1,
        ok: false,
        written: [
          { target: 'kitty', path: written, validation: 'renderer-and-schema' },
        ],
        diagnostics: [{ code: 'OUTPUT_WRITE', target: 'omp', path: failed }],
      })
      expect(await Bun.file(written).text()).toContain('cursor #C099E4\n')
      expect(existsSync(failed)).toBe(false)
    } finally {
      chmodSync(blocked, 0o755)
    }
  },
)
