import { Ajv } from 'ajv'
import { expect, test } from 'bun:test'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse } from 'yaml'

const cli = join(import.meta.dir, '../src/cli.ts')

const template = {
  version: 2,
  target: 'custom',
  renderer: 'json',
  fields: { slug: { metadata: 'slug' } },
}

const documents = [
  {
    kind: 'theme',
    example: '../examples/dusk.yaml',
    valid: [],
    invalid: [
      {
        version: 1,
        name: 'dusk',
        palette: { ink: 'black' },
        tokens: {},
      },
    ],
  },
  {
    kind: 'template',
    example: '../templates/kitty.yaml',
    valid: [
      { ...template, extension: '' },
      { ...template, extension: 'Tm9' },
    ],
    invalid: [
      template,
      { ...template, version: 1, extension: 'json' },
      { ...template, extension: 'json', artifact: 'theme.json' },
      {
        ...template,
        extension: 'json',
        fields: { cursor: { action: 'reset' } },
      },
      ...['.json', 'tar.gz', '../json', '\\json', 'a-b', 'json ', 9].map(
        (extension) => Object.assign({ extension }, template),
      ),
    ],
  },
]

test.each(documents)(
  'published $kind schema validates work outside Themer',
  async ({ kind, example, valid, invalid }) => {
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
    for (const document of valid) expect(validate(document)).toBe(true)
    for (const document of invalid) expect(validate(document)).toBe(false)
  },
)
