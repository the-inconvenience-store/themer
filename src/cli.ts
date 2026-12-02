#!/usr/bin/env bun
import { extname } from 'node:path'
import { stringify } from 'yaml'
import { Crust } from '@crustjs/core'
import { help, version } from '@crustjs/extensions'
import importGuide from '../docs/import.md' with { type: 'text' }
import install from '../docs/install.md' with { type: 'text' }
import paletteGuide from '../docs/palette.md' with { type: 'text' }
import quickstart from '../docs/quickstart.md' with { type: 'text' }
import templateGuide from '../docs/templates.md' with { type: 'text' }
import metadata from '../package.json' with { type: 'json' }
import { buildJson, buildJsonErrors } from './build-json.ts'
import { compile } from './compiler.ts'
import { Diagnostic } from './diagnostic.ts'
import {
  listTemplates,
  loadTarget,
  loadTargets,
  loadTheme,
  readImportSource,
} from './documents.ts'
import { importTheme } from './import-theme.ts'
import { templateSchema, themeSchema } from './schema.ts'
import { writeArtifacts } from './writer.ts'
import { createTheme, exportTemplate, saveTheme } from './workspace.ts'

const app = new Crust('themer', {
  description: 'Compile semantic colors into native theme files.',
  version: metadata.version,
})
  .extend(help(), version())
  .extend(buildJsonErrors)
  .command(
    'new',
    {
      description:
        'Create an editable starter theme. Example: themer new twilight',
    },
    (command) =>
      command
        .args({
          name: 'name',
          type: 'string',
          required: true,
          description: 'Theme name',
        })
        .flags({
          out: {
            type: 'string',
            description: 'Destination YAML file; defaults to the Themer home',
          },
        })
        .action(async ({ args, flags, stdout }) => {
          stdout(await createTheme(args.name, flags.out))
        }),
  )
  .command(
    'import',
    {
      description:
        'Create a palette from a native theme. Example: themer import ./kitty.conf --from kitty --name dusk',
    },
    (command) =>
      command
        .args({
          name: 'source',
          type: 'string',
          required: true,
          description: 'Path to the native theme file',
        })
        .flags({
          from: {
            type: 'string',
            required: true,
            description: 'Template name or explicit template file',
          },
          name: {
            type: 'string',
            required: true,
            description: 'Name for the imported theme',
          },
          out: {
            type: 'string',
            description: 'Destination YAML file; defaults to the Themer home',
          },
        })
        .action(async ({ args, flags, stdout }) => {
          if (
            flags.out !== undefined &&
            !['.yaml', '.yml'].includes(extname(flags.out))
          ) {
            throw new Diagnostic(
              'OUTPUT_FORMAT',
              'Import destination must end in .yaml or .yml',
            )
          }
          const template = await loadTarget(flags.from)
          const source = await readImportSource(args.source, template)
          const theme = importTheme(source, template, flags.name)
          stdout(await saveTheme(theme.name, stringify(theme), flags.out))
        }),
  )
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
          json: {
            type: 'boolean',
            description: 'Print one versioned JSON build result',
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
          if (flags.json) {
            stdout(buildJson(written))
            return
          }
          for (const { path } of written) stdout(path)
        }),
  )
  .command(
    'template',
    {
      description: 'Manage target mappings. Example: themer template get kitty',
    },
    (command) =>
      command
        .command(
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
        )
        .command(
          'list',
          {
            description:
              'List active templates. Example: themer template list --json',
          },
          (list) =>
            list
              .flags({
                json: {
                  type: 'boolean',
                  description: 'Print a versioned JSON result',
                },
              })
              .action(async ({ flags, stdout }) => {
                const templates = await listTemplates()
                if (flags.json) {
                  stdout(JSON.stringify({ version: 1, templates }))
                  return
                }
                for (const { name, source, target, path } of templates) {
                  stdout(`${name}\t${source}\t${target}\t${path}`)
                }
              }),
        ),
  )
  .command(
    'docs',
    {
      description:
        'Read offline documentation. Example: themer docs quickstart',
    },
    (command) =>
      command
        .command(
          'quickstart',
          {
            description:
              'Create a theme and preview it. Example: themer docs quickstart',
          },
          (guide) =>
            guide.action(({ stdout }) => {
              stdout(quickstart.trimEnd())
            }),
        )
        .command(
          'install',
          {
            description:
              'Read app-specific install steps. Example: themer docs install',
          },
          (guide) =>
            guide.action(({ stdout }) => {
              stdout(install.trimEnd())
            }),
        )
        .command(
          'import',
          { description: 'Create a palette from an existing theme' },
          (guide) =>
            guide.action(({ stdout }) => stdout(importGuide.trimEnd())),
        )
        .command(
          'palette',
          { description: 'Write a palette and semantic tokens' },
          (guide) =>
            guide.action(({ stdout }) => stdout(paletteGuide.trimEnd())),
        )
        .command(
          'templates',
          { description: 'Write templates for native formats' },
          (guide) =>
            guide.action(({ stdout }) => stdout(templateGuide.trimEnd())),
        ),
  )
  .command(
    'schema',
    { description: 'Print input JSON Schema. Example: themer schema theme' },
    (command) =>
      command
        .command(
          'theme',
          {
            description: 'Print the theme schema. Example: themer schema theme',
          },
          (theme) =>
            theme.action(({ stdout }) => {
              stdout(JSON.stringify(themeSchema, null, 2))
            }),
        )
        .command(
          'template',
          {
            description:
              'Print the template schema. Example: themer schema template',
          },
          (template) =>
            template.action(({ stdout }) => {
              stdout(JSON.stringify(templateSchema, null, 2))
            }),
        ),
  )

await app.execute()
