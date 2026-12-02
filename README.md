# Themer

Build matching themes for your terminal, editor, and CLI tools from one color palette. Themer generates each app’s native theme file. You decide when to install and activate it.

## Run Themer

The published `0.2.0` npm package supports Apple Silicon macOS and requires Node.js 24 or newer. Run `npx` outside this source checkout:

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

- **Start with a theme you already use.** [Import colors from Neovim or OMP](docs/quickstart.md#start-from-an-existing-theme), then use that palette to build themes for other apps.
- **Change how an app uses your colors.** Run `themer template get kitty --out ./kitty.yaml`, edit the mappings, then build with `--target ./kitty.yaml`.

Run `themer docs quickstart` for a walkthrough. For scripts and agents, `themer template list --json` and `themer build --json` return structured output. Use `themer schema theme` and `themer schema template` for the input schemas.

## License

[MIT](LICENSE).
