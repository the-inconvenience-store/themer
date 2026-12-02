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

Review the generated files before installing them. Themer does not edit app config or reload apps.

- **Kitty:** Add `include /absolute/path/to/preview/kitty/twilight.conf` to `kitty.conf`.
- **OMP:** Copy `preview/omp/twilight.json` into `~/.omp/agent/themes/` or the `themes/` directory of your active profile. In `/settings`, select the filename stem (`twilight`) for the dark or light slot your terminal uses.
- **Yazi:** Merge `preview/yazi/twilight.toml` into `theme.toml` in your Yazi config directory, then reopen Yazi. To use it as a named flavor instead, copy it to `flavors/twilight.yazi/flavor.toml`, supply a sibling `tmtheme.xml` for syntax previews, and select `twilight` in `[flavor]`.
- **Herdr:** Merge `[theme.custom]` from `preview/herdr/twilight.toml` into your Herdr config. Any existing `[theme.custom.light]` or `[theme.custom.dark]` palette can take precedence in its matching mode. Reload with `herdr server reload-config`.
- **Hermes Agent:** Copy `preview/hermes/twilight.yaml` into `$HERMES_HOME/skins/` (default `~/.hermes/skins/`), then run `/skin twilight`. Keep the filename: its stem matches the skin ID inside the file.
- **Neovim:** Copy `preview/nvim/twilight.lua` into `colors/` under `stdpath('config')`. Enable `termguicolors` and run `:colorscheme twilight`.
- **Ghostty:** Set `theme = /absolute/path/to/preview/ghostty/twilight` in your [Ghostty config](https://ghostty.org/docs/features/theme), then reload it. Existing color settings in that config override the theme.
- **Helix:** Copy `preview/helix/twilight.toml` into `themes/` in your [Helix config directory](https://docs.helix-editor.com/themes.html). Run `:theme twilight`, or set `theme = "twilight"` in `config.toml`.
- **Starship:** Merge `palette = "themer"` and `[palettes.themer]` from `preview/starship/twilight.toml` into your [Starship config](https://starship.rs/config/#color-palettes). The selector is a top-level key. Set `style = "fg:accent bg:background"` under `[directory]` or reference palette names in other module styles. Hard-coded colors stay unchanged.
- **Alacritty:** Add the absolute path to `preview/alacritty/twilight.toml` to the `import` array under `[general]` in `alacritty.toml`. Existing `[colors]` entries in your main config take precedence.
- **WezTerm:** Copy `preview/wezterm/twilight.toml` into `colors/` in your [WezTerm config directory](https://wezterm.org/config/appearance.html). Set `config.color_scheme = 'twilight'` in your Lua config. Use the original theme name if it differs from the filename stem.
- **Zed:** Copy `preview/zed/twilight.json` into `themes/` in your [Zed config directory](https://zed.dev/docs/themes). Reopen Zed and choose the original theme name from the Theme Selector. The bundled mapping declares a dark theme; export it and change `appearance` for a light palette.
- **LazyGit:** Pass `--use-config-file="/absolute/path/to/preview/lazygit/twilight.yml"`. To keep a base config, pass a comma-separated list with the theme last. `lazygit --print-config-dir` shows the default location.
- **eza:** Copy `preview/eza/twilight.yml` to your eza config directory (or a directory named by `EZA_CONFIG_DIR`) as `theme.yml`. Keep color output enabled and unset `EZA_COLORS` if it overrides the settings you want.
- **K9s:** Copy `preview/k9s/twilight.yaml` to the skins directory reported by `k9s info`. Launch with `K9S_SKIN=twilight`, or set `k9s.ui.skin: twilight` in your config.
- **fzf:** Point `FZF_DEFAULT_OPTS_FILE` at the absolute path to `preview/fzf/twilight.opts`, or copy its `--color` line into your existing options file. Later options can override these colors.
- **tmux:** Run `tmux source-file /absolute/path/to/preview/tmux/twilight.conf`. For persistent colors, add a `source-file` line after your theme plugin runs. The fragment sets styles, not bindings.
- **btop:** Copy `preview/btop/twilight.theme` into `btop/themes/` under your config directory, then select `twilight` under Options → General → Color theme.
- **bat and delta:** Copy either `preview/bat/twilight.tmTheme` or `preview/delta/twilight.tmTheme` into `$(bat --config-dir)/themes/` and run `bat cache --build`. The files are interchangeable. Use `bat --theme=twilight` or `delta --syntax-theme=twilight`. If Delta cannot find the theme, check that it reads the same Bat cache and uses a compatible cache version.
- **iTerm2:** In Settings → Profiles → Colors → Color Presets… → Import…, choose `preview/iterm2/twilight.itermcolors`. Then select **twilight** for the profile you want to recolor.

Build any of these previews by replacing the `--target` flags in step 2 with the lookup names from `themer template list`.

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
