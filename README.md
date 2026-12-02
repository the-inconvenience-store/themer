# Themer

Create one color palette and generate matching themes for **Kitty**, **Oh My Pi (OMP)**, **Yazi**, **Herdr**, **Hermes Agent**, and **Neovim**. Themer maps reusable color roles to each app’s native settings. It never installs a theme, changes app config, or reloads an app.

## Run Themer

The first npm release is planned for `@the-inconvenience-store/themer`. Once it is published, use Node.js 24 or newer on a supported platform:

```sh
npx @the-inconvenience-store/themer docs quickstart
```

To use the CLI before publication, run it from the checkout with Bun 1.4.4:

```sh
bun install --frozen-lockfile
bun src/cli.ts docs quickstart
```

## Build a theme

From the checkout, create a starter and build both targets into a fresh output directory:

```sh
bun src/cli.ts new twilight
bun src/cli.ts build twilight --target kitty --target omp --out ./preview
```

If you’re using the npm package, replace `bun src/cli.ts` in these examples with `npx @the-inconvenience-store/themer`.

`new` prints the path to the editable theme. Change its `palette` values and rebuild to preview new colors in `preview/kitty/theme.conf` and `preview/omp/theme.json`. Use a new output directory or pass `--overwrite` to replace existing artifacts.

To change how Kitty uses the colors, export its template with `bun src/cli.ts template get kitty --out ./kitty.yaml`, edit the field mappings, and build with `--target ./kitty.yaml`. The exported file contains everything needed for that target, including any output validation.

Run `template list` to see the bundled targets and `docs quickstart` for manual installation steps. For scripts and agents, `template list --json` and `build --json` produce versioned JSON; `schema theme` and `schema template` print the input schemas.

## Release development

The local package smoke test is verified on Apple Silicon macOS. See the [release checklist](https://github.com/the-inconvenience-store/themer/blob/main/docs/RELEASE.md) for packaging, platform verification, and npm publication.

## License

[MIT](LICENSE).
