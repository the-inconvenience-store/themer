# Themer

Build matching themes for your terminal, editor, and CLI tools from one color palette. Themer generates each app’s native theme file. You decide when to install and activate it.

## Install

Themer requires Node.js 24 or later and supports Apple Silicon Macs and Linux (x64 and ARM64 with glibc).

Install globally to use the `themer` command:

```sh
npm install --global @the-inconvenience-store/themer
```

Or try Themer without a global install:

```sh
npx @the-inconvenience-store/themer docs quickstart
```

To run any example below with `npx`, replace `themer` with `npx @the-inconvenience-store/themer`.

## Build your first theme

Create a starter palette and generate themes for Kitty and OMP:

```sh
themer new twilight
themer build twilight --target kitty --target omp --out ./preview
```

`new` prints the path to your palette file. Edit its `palette` colors, then rebuild to see the changes in `preview/kitty/twilight.conf` and `preview/omp/twilight.json`. Use a different output directory or add `--overwrite` to replace an existing export.

Run `themer template list` to see which apps your version supports. Follow the [installation guide](docs/install.md) to apply the generated files.

## Make it yours

- [Import a theme](docs/import.md) to reuse its colors in other apps.
- [Write a palette](docs/palette.md) to define your colors and semantic tokens.
- [Write or customize a template](docs/templates.md) to change how an app uses those tokens.

Run `themer docs quickstart` for a walkthrough. For scripts and agents, `themer template list --json` and `themer build --json` return structured output. Use `themer schema theme` and `themer schema template` for the input schemas.

## License

[MIT](LICENSE).
