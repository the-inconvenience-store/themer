import { Crust } from '@crustjs/core'
import { help } from '@crustjs/extensions'
import { compile } from './compiler.ts'
import { loadTemplate, loadTheme } from './documents.ts'
import { writeArtifacts } from './writer.ts'

const app = new Crust('themer', {
  description: 'Compile semantic colors into native theme files.',
})
  .extend(help())
  .command(
    'build',
    {
      description:
        'Build native themes. Example: themer build ./theme.yaml --target ./kitty.yaml --out ./preview',
    },
    (command) =>
      command
        .args({
          name: 'theme',
          type: 'string',
          required: true,
          description: 'Theme YAML or JSON path',
        })
        .flags({
          target: {
            type: 'string',
            multiple: true,
            required: true,
            description: 'Template path; repeat for multiple targets',
          },
          out: {
            type: 'string',
            required: true,
            description: 'Output directory',
          },
          overwrite: {
            type: 'boolean',
            description: 'Replace existing artifacts',
          },
        })
        .action(async ({ args, flags, stdout }) => {
          const theme = await loadTheme(args.theme)
          const templates = await Promise.all(flags.target.map(loadTemplate))
          const artifacts = compile(theme, templates)
          const written = await writeArtifacts(
            artifacts,
            flags.out,
            flags.overwrite ?? false,
          )
          for (const path of written) stdout(path)
        }),
  )

await app.execute()
