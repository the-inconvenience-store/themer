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

## Start from an existing theme

Neovim colorschemes can execute Lua or Vimscript. Run only a scheme you trust **in Neovim** and export the colors it actually resolved. Themer reads the snapshot, not the scheme code. Replace `habamax` with your colorscheme name and run this from a scratch directory:

```sh
cat > capture-colors.lua <<'LUA'
local highlights, ansi = {}, vim.empty_dict()
for group in pairs(vim.api.nvim_get_hl(0, {})) do
  highlights[group] = vim.api.nvim_get_hl(0, { name = group, link = false, create = false })
end
for i = 0, 15 do
  local color = vim.g["terminal_color_" .. i]
  if type(color) == "string" then color = vim.api.nvim_get_color_by_name(color) end
  if type(color) == "number" and color >= 0 then ansi[tostring(i)] = color end
end
vim.fn.writefile({ vim.json.encode({ highlights = highlights, ansi = ansi }) }, "nvim-colors.json")
LUA
nvim --headless -i NONE '+colorscheme habamax' '+luafile capture-colors.lua' '+qa!'
themer import ./nvim-colors.json --from nvim --name from-nvim
themer build from-nvim --target kitty --target omp --out ./preview-imported
```

`import` prints the editable YAML path. It leaves the source and your app settings untouched. For transparent schemes, the mapping needs a usable foreground and background to build a standalone palette. When Neovim has no explicit terminal colors, the bundled mapping infers ANSI slots from UI and syntax colors. Review those slots before installing generated terminal themes.

To import an OMP theme, run `themer import ./theme.json --from omp --name from-omp`. Resolve any variables, named colors, or terminal color indices to hex first. If the file has no `terminal` palette, add a background and the ANSI roles before building targets that require them. Use `--out ./theme.yaml` to keep the imported theme outside the Themer home.

## Schema reference

```sh
themer schema theme
themer schema template
```

The commands print the draft-07 JSON Schemas for version-1 themes and version-2 templates. To migrate a custom v1 template, set `version: 2` and replace `artifact` with `extension` (for example, `artifact: theme.conf` becomes `extension: conf`). `build` also resolves tokens and checks any optional output `validation`. Passing validation does not prove an app will load the result.
