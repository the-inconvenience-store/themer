# Import an existing theme

Use the same template to import a native theme and to build one. Pass a name from `themer template list` or the path to your own template YAML. The template selects the native format, so a TOML theme can have a `.conf` extension.

```sh
themer import ./kitty.conf --from kitty --name borrowed
themer build borrowed --target omp --out ./preview
```

`import` prints the path to an editable [palette](palette.md). The source file and your app settings are unchanged. Add `--out ./borrowed.yaml` to put it anywhere, then pass that path to `build`.

Themer reads the color fields exposed by the template. It records each color under its primary token, not the fallback tokens used during a build. Imports may be partial: if another template needs a color that was not in the source, add the missing token before building. Themer reports conflicting colors instead of choosing between them. Export or edit the [template](templates.md) to select a preferred native field when an app uses separate colors for roles that Themer treats as one.

JSON, YAML, TOML, XML property lists, and the two key/value formats are read as data. Text templates read the native layout declared in the template. If a file uses a different layout, supply `import.layout` or import a resolved snapshot from the app. Themer does not follow config includes or execute theme scripts.

## Neovim colorschemes

A Themer-generated `.lua` theme can be read directly with `--from nvim`. For other colorschemes, export the highlights Neovim resolves. Load only a scheme you trust: Neovim executes colorscheme code. Replace `habamax` with the scheme name:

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

The bundled snapshot mapping needs a resolved `Normal` foreground and background. If the scheme is transparent, supply the background you use. When Neovim does not define an ANSI palette, the snapshot mapping borrows colors from highlights; review those colors before applying a terminal theme.

## OMP themes

```sh
themer import ./theme.json --from omp --name from-omp
```

Resolve variables, named colors, or terminal color indices to hex first. If the OMP theme does not specify a `terminal` palette, add background and ANSI tokens before building a target that requires them.
