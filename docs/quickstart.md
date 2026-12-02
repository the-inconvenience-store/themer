# Themer quickstart

Create one color palette and preview native Kitty and OMP themes. Themer generates files; you choose whether to install them.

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

Inspect `preview/kitty/twilight.conf` and `preview/omp/twilight.json`. Themer names exports from the theme's `name`: `Midnight Blue` becomes `midnight-blue` plus the template's extension. A build writes only to the output directory and refuses to replace files unless you pass `--overwrite`.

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

Run `themer docs install` or read the [installation guide](install.md) for each app. Themer writes the files; you choose when to install and activate them.

## Next steps

- [Import an existing theme](import.md) (`themer docs import`)
- [Write a palette](palette.md) (`themer docs palette`)
- [Write a template](templates.md) (`themer docs templates`)
