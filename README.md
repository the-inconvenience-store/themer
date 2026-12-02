# Themer

Create one color palette and generate matching themes for terminals, editors, shell prompts, and other tools. Themer maps reusable color roles to each app’s native settings. It never installs a theme, changes app config, or reloads an app.

## Run Themer

The published `0.2.0` npm package supports Apple Silicon macOS and requires Node.js 24 or newer. Run `npx` outside this source checkout:

```sh
npx @the-inconvenience-store/themer docs quickstart
```

To use templates not yet in the published release, run from the checkout with the Bun version pinned in `package.json`:

```sh
bun install --frozen-lockfile
bun src/cli.ts docs quickstart
bun src/cli.ts docs install
```

## Build a theme

From the checkout, create a starter and build both targets into a fresh output directory:

```sh
bun src/cli.ts new twilight
bun src/cli.ts build twilight --target kitty --target omp --out ./preview
```

Outside the checkout, use `npx @the-inconvenience-store/themer` in place of `bun src/cli.ts`.

`new` prints the path to the editable theme. Change its `palette` values and rebuild to preview new colors in `preview/kitty/twilight.conf` and `preview/omp/twilight.json`. Filenames come from the theme's `name`. Use a new output directory or pass `--overwrite` to replace existing artifacts.

Already have a theme you like? [Import colors from Neovim or OMP](docs/quickstart.md#start-from-an-existing-theme), then use the resulting Themer YAML to build other targets.

To change how Kitty uses the colors, export its template with `bun src/cli.ts template get kitty --out ./kitty.yaml`, edit the field mappings, and build with `--target ./kitty.yaml`. The exported file contains everything needed for that target, including any output validation.

Run `template list` to see the bundled targets. From the checkout, use `docs install` for [manual installation steps](docs/install.md); in the published `0.2.0` CLI, those steps are part of `docs quickstart`. For scripts and agents, `template list --json` and `build --json` produce versioned JSON; `schema theme` and `schema template` print the input schemas.

## Release development

The next npm release is configured for Apple Silicon macOS and glibc Linux (x64 and ARM64). See the [release checklist](https://github.com/the-inconvenience-store/themer/blob/main/docs/RELEASE.md) for host smoke tests and publication.

## License

[MIT](LICENSE).
