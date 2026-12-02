# Themer quickstart

Create one color palette and preview native Kitty and OMP themes. Themer generates files; you choose whether to install them.

If you're running from a source checkout, replace `themer` in the commands below with `bun /path/to/themer/src/cli.ts`.

## 1. Create and edit a theme

```sh
themer new twilight
```

Edit the YAML file printed by `new`. Change a hex color in `palette`; the entries under `tokens` give the colors reusable names. For example, `accent.primary` can point to the same palette color in several templates. Keep hex values quoted in YAML.

## 2. Build a preview

```sh
themer template list
themer build twilight --target kitty --target omp --out ./preview
```

Inspect `preview/kitty/theme.conf` and `preview/omp/theme.json`. A build writes only to the output directory and refuses to replace files unless you pass `--overwrite`.

## 3. Customize a mapping

```sh
themer template get kitty --out ./kitty.yaml
```

In `kitty.yaml`, change the `cursor` binding under `fields` to `{ token: text.primary }`. Build with the explicit path to change Kitty's cursor without changing the palette:

```sh
themer build twilight --target ./kitty.yaml --target omp --out ./preview-custom
```

Without `--out`, `template get kitty` saves a local template under `$XDG_CONFIG_HOME/themer/templates/` (default `~/.config/themer/templates/`). A local template with the same name replaces the bundled one when you pass `--target kitty`.

## 4. Install manually

Review the generated files before installing them. Themer does not edit app config or reload apps.

- **Kitty:** Add `include /absolute/path/to/theme.conf` to `kitty.conf`, pointing at the generated file you want to use.
- **OMP:** Copy the generated JSON to `~/.omp/agent/themes/twilight.json` or the `themes/` directory of your active profile. In `/settings`, select `twilight` for the dark or light theme slot your terminal uses.
- **Yazi:** Merge `preview/yazi/flavor.toml` into `theme.toml` in your Yazi config directory, then reopen Yazi. This changes the interface, not code-preview syntax colors. To use it as a named flavor instead, place it in `flavors/themer.yazi/`, supply a `tmtheme.xml` for syntax previews, and select `themer` in `[flavor]`.
- **Herdr:** Merge `[theme.custom]` from `preview/herdr/theme.toml` into your Herdr config. Any existing `[theme.custom.light]` or `[theme.custom.dark]` palette can take precedence in its matching mode. Reload with `herdr server reload-config`.
- **Hermes Agent:** Copy `preview/hermes/themer.yaml` to `skins/themer.yaml` under `$HERMES_HOME` (default `~/.hermes`), then run `/skin themer` in the CLI.
- **Neovim:** Copy `preview/nvim/themer.lua` to `colors/themer.lua` under `stdpath('config')`. Enable `termguicolors` and run `:colorscheme themer`.

Build any of these previews by replacing the `--target` flags in step 2 with the targets you want: `yazi`, `herdr`, `hermes`, or `nvim`.

## Schema reference

```sh
themer schema theme
themer schema template
```

Both commands print the draft-07 JSON Schema for version-1 YAML and JSON inputs. They check document shape. `build` also resolves tokens and checks any optional output `validation` in the template. Passing validation does not prove an app will load the result.
