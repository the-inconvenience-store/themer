import { Ajv } from 'ajv'
import { expect, test } from 'bun:test'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse } from 'yaml'

const cli = join(import.meta.dir, '../src/cli.ts')

const documents = [
  {
    kind: 'theme',
    example: '../examples/dusk.yaml',
    invalid: {
      version: 1,
      name: 'dusk',
      palette: { ink: 'black' },
      tokens: {},
    },
  },
  {
    kind: 'template',
    example: '../templates/kitty.yaml',
    invalid: {
      version: 1,
      target: 'kitty',
      renderer: 'key-value',
      artifact: 'theme.conf',
      fields: { cursor: { action: 'reset' } },
    },
  },
]

test.each(documents)(
  'published $kind schema validates work outside Themer',
  async ({ kind, example, invalid }) => {
    const result = Bun.spawnSync([process.execPath, cli, 'schema', kind], {
      cwd: tmpdir(),
      stdout: 'pipe',
      stderr: 'pipe',
    })
    expect(result.stderr.toString()).toBe('')
    expect(result.exitCode).toBe(0)
    const schema: unknown = JSON.parse(result.stdout.toString())
    if (!schema || typeof schema !== 'object')
      throw new Error('Expected a JSON Schema object')

    const validate = new Ajv({ strict: true }).compile(schema)
    const sample: unknown = parse(
      await Bun.file(join(import.meta.dir, example)).text(),
    )
    expect(validate(sample)).toBe(true)
    expect(validate(invalid)).toBe(false)
  },
)
