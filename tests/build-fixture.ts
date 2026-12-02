import { afterEach } from 'bun:test'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const cli = join(import.meta.dir, '../src/cli.ts')
export const omp = join(import.meta.dir, '../templates/omp.yaml')

export function buildWorkspace() {
  const temporary: string[] = []
  afterEach(() => {
    for (const directory of temporary.splice(0)) {
      rmSync(directory, { recursive: true, force: true })
    }
  })
  return () => {
    const directory = mkdtempSync(join(tmpdir(), 'themer-test-'))
    temporary.push(directory)
    return directory
  }
}

export function input(directory: string, name: string, text: string) {
  const path = join(directory, name)
  writeFileSync(path, text)
  return path
}

export function buildCommand(theme: string, ...targets: string[]) {
  return [
    process.execPath,
    cli,
    'build',
    theme,
    ...targets.flatMap((target) => ['--target', target]),
    '--out',
    'out',
  ]
}

export function build(directory: string, theme: string, ...targets: string[]) {
  return Bun.spawnSync(buildCommand(theme, ...targets), {
    cwd: directory,
    stdout: 'pipe',
    stderr: 'pipe',
  })
}

export const themeYaml = `version: 1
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

export const kittyYaml = `version: 2
target: kitty
renderer: key-value
extension: conf
fields:
  foreground: { token: text.primary }
  cursor: { token: missing.role, fallback: [accent.primary] }
`
