import { Crust } from '@crustjs/core'
import { help } from '@crustjs/extensions'
import { compile } from './compiler.ts'
import { loadTargets, loadTheme } from './documents.ts'
import { writeArtifacts } from './writer.ts'
import { exportTemplate } from './workspace.ts'

const app = new Crust('themer', {
  description: 'Compile semantic colors into native theme files.',
})
  .extend(help())
  .command(
    'build',
    {
      description:
        'Build native themes. Example: themer build dusk --target kitty --out ./preview',
    },
    (command) =>
      command
        .args({
          name: 'theme',
          type: 'string',
          required: true,
          description: 'Theme name or an explicit YAML or JSON path',
        })
        .flags({
          target: {
            type: 'string',
            multiple: true,
            required: true,
            description:
              'Template name or explicit path; repeat for multiple targets',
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
          const targets = await loadTargets(flags.target)
          const artifacts = compile(theme, targets)
          const written = await writeArtifacts(
            artifacts,
            flags.out,
            flags.overwrite ?? false,
          )
          for (const path of written) stdout(path)
        }),
  )
  .command(
    'template',
    {
      description: 'Manage target mappings. Example: themer template get kitty',
    },
    (command) =>
      command.command(
        'get',
        {
          description:
            'Copy a bundled template. Example: themer template get kitty --out ./kitty.yaml',
        },
        (get) =>
          get
            .args({
              name: 'name',
              type: 'string',
              required: true,
              description: 'Bundled template name',
            })
            .flags({
              out: {
                type: 'string',
                description: 'Destination file; defaults to the Themer home',
              },
            })
            .action(async ({ args, flags, stdout }) => {
              stdout(await exportTemplate(args.name, flags.out))
            }),
      ),
  )

await app.execute()
