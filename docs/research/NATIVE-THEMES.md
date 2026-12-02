# Native theme formats

The versions below pin the source contracts and verification routes. They are not minimum-version claims. Themer's templates contain data only; the Neovim renderer wraps that data in the Lua calls Neovim needs to apply it. Themer does not install or activate any artifact.

| Consumer | Source baseline | Generated file | Native activation |
| --- | --- | --- | --- |
| Yazi | [26.9.1](https://github.com/sxyazi/yazi/releases/tag/v26.9.1) | `yazi/flavor.toml` | Select `flavors/themer.yazi` in `[flavor]`, or load the same TOML as `theme.toml`. |
| Herdr | [0.9.5](https://github.com/herdrdev/herdr/releases/tag/v0.9.5) | `herdr/theme.toml` | Merge `[theme.custom]` into `config.toml`. |
| Hermes Agent (Nous Research) | [0.23.5](https://github.com/NousResearch/hermes-agent/releases/tag/v0.23.5) | `hermes/themer.yaml` | Copy to `$HERMES_HOME/skins/themer.yaml`; select `/skin themer` or set `display.skin: themer`. |
| Neovim | [0.12.5](https://github.com/neovim/neovim/releases/tag/v0.12.5) | `nvim/themer.lua` | Put it in `colors/` on `runtimepath` and run `:colorscheme themer`. |

## Isolate the run

From a checkout with dependencies installed, build the starter with a clean config root so local Themer templates cannot shadow bundled ones. Use a disposable true-color terminal or a private PTY for the TUIs. Keep evidence outside the scratch directory if needed. These commands use a POSIX shell on macOS or Linux.

```sh
scratch=$(mktemp -d /tmp/themer-native.XXXXXX)
mkdir -p "$scratch/home" "$scratch/config" "$scratch/cache" "$scratch/data" \
  "$scratch/state" "$scratch/runtime" "$scratch/tmp" "$scratch/empty"

in_scratch() {
  env -i PATH="$PATH" HOME="$scratch/home" TMPDIR="$scratch/tmp" \
    TERM=xterm-256color COLORTERM=truecolor \
    XDG_CONFIG_HOME="$scratch/config" XDG_CONFIG_DIRS="$scratch/empty" \
    XDG_CACHE_HOME="$scratch/cache" XDG_DATA_HOME="$scratch/data" \
    XDG_DATA_DIRS="$scratch/empty" XDG_STATE_HOME="$scratch/state" \
    XDG_RUNTIME_DIR="$scratch/runtime" "$@"
}

in_scratch bun src/cli.ts build ./examples/dusk.yaml \
  --target yazi --target herdr --target hermes --target nvim --out "$scratch/out"
```

Stop the named Herdr server below before removing `"$scratch"`. Do not point any of these commands at a real app profile. A successful parse, process exit, or theme names list is not evidence that the requested colors took effect.

## Yazi

The [26.9.1 dark preset](https://github.com/sxyazi/yazi/blob/v26.9.1/yazi-config/preset/theme-dark.toml) is the reference for native sections such as `[mgr]`, `[indicator]`, `[mode]`, and `[status]`. Styles are tables with `fg`, `bg`, and optional boolean attributes such as `bold`, `italic`, and `underline`. `[mgr.cwd]` with `fg = "#C099E4"` and `[mgr]` with `cwd = { fg = "#C099E4" }` express the same style. Modern `[indicator]` entries style the hovered row; terminal-wide `[app].overall.bg` depends on OSC 11 support. The [tagged loader](https://github.com/sxyazi/yazi/blob/v26.9.1/yazi-config/src/lib.rs) overlays the selected flavor over the light/dark preset and then overlays the user's `theme.toml`. The [tagged path resolver](https://github.com/sxyazi/yazi/blob/v26.9.1/yazi-fs/src/xdg.rs) accepts an absolute `YAZI_CONFIG_HOME`.

The generated `flavor.toml` covers file-manager chrome, not preview syntax. For flavor installation, use `flavors/themer.yazi/flavor.toml` and a sibling `tmtheme.xml` for code highlighting; the [26.9.1 flavor loader](https://github.com/sxyazi/yazi/blob/v26.9.1/yazi-config/src/theme/flavor.rs) resolves these paths. The [official flavor template](https://github.com/yazi-rs/flavor-template/tree/0aeb3b2e78dee6c63771a9bedb03977f1fccb356) provides a sample XML sidecar to use in scratch, not a matching Themer preview palette. For a direct UI theme without a sidecar, copy the generated TOML to your isolated `theme.toml` instead.

**Verify the UI styles:**

```sh
mkdir -p "$scratch/yazi" "$scratch/files"
printf 'sample preview\n' > "$scratch/files/sample.txt"
cp "$scratch/out/yazi/flavor.toml" "$scratch/yazi/theme.toml"
in_scratch YAZI_CONFIG_HOME="$scratch/yazi" yazi "$scratch/files"
```

Wait for `sample.txt` and check that the current path foreground and `Normal` mode background use `#C099E4` (`192;153;228` in RGB terminal output). Quit with `q`. Treat a config warning followed by a preset fallback as a failure.

To verify flavor selection instead, put the generated file in `flavors/themer.yazi/` with `tmtheme.xml`. Replace the scratch `theme.toml` with a `[flavor]` table containing both `dark = "themer"` and `light = "themer"`. Use a terminal that answers appearance queries. A bare PTY that never replies can show preset colors even when both slots are set. For an automated PTY, reply to `ESC [ ?996n` with `ESC [ ?997;1n` and to `ESC ] 11;? BEL` with `ESC ] 11;rgb:2424/2121/2b2b ESC \` (notation spaces are not bytes).

## Herdr

The [0.9.5 TOML model](https://github.com/herdrdev/herdr/blob/v0.9.5/src/config/theme.rs) defines `[theme].name` as a built-in base (default `catppuccin`) and `[theme.custom]` as partial UI-palette overrides. It reads fields such as `accent`, `sidebar_bg`, `panel_bg`, `active_row_bg`, `text`, and `overlay0`. The input parser accepts `#RRGGBB`, short hex, named colors, `rgb(r,g,b)`, and reset aliases; Themer uses six-digit hex. Shared overrides apply on top of the base. With `auto_switch` enabled, `[theme.custom.light]` and `[theme.custom.dark]` can override the shared values. This colors Herdr's own chrome, not the terminal palette of applications in its panes.

Herdr does not discover a standalone `theme.toml`; merge the generated section into its active `config.toml`. Keep existing keys and settings, and replace matching table entries rather than appending a duplicate `[theme.custom]`. See the [tagged config loader](https://github.com/herdrdev/herdr/blob/v0.9.5/src/config/io.rs) and [named session paths](https://github.com/herdrdev/herdr/blob/v0.9.5/src/session.rs). An explicit `--session` uses sockets under the selected config root, taking precedence over `HERDR_SOCKET_PATH`.

**Verify config and UI:**

```sh
{
  printf '%s\n' 'onboarding = false' '' '[terminal]' \
    'default_shell = "/bin/sh"' 'shell_mode = "non_login"' ''
  cat "$scratch/out/herdr/theme.toml"
} > "$scratch/herdr.toml"

in_scratch HERDR_CONFIG_PATH="$scratch/herdr.toml" herdr config check
(cd "$scratch/home" && in_scratch HERDR_CONFIG_PATH="$scratch/herdr.toml" \
  herdr --session verify-theme)
in_scratch HERDR_CONFIG_PATH="$scratch/herdr.toml" herdr --session verify-theme server stop
```

Expect `config: ok`. In the attached UI, check the sidebar background `#24212B` and text `#E5CCD8` (RGB `36;33;43` and `229;204;216`). Detach with `Ctrl-b`, then `q`, so the last command can stop the isolated server. `config check` alone does not exercise the client palette.

## Hermes Agent

The [0.23.5 skin loader](https://github.com/NousResearch/hermes-agent/blob/v0.23.5/hermes_cli/skin_engine.py) reads `$HERMES_HOME/skins/<name>.yaml`; it requires a `name` in the YAML mapping. Discovery uses that internal name, but activation opens the filename, so match both (`themer.yaml` and `name: themer`). The `colors` map uses quoted hex strings. Missing base colors inherit `default`; missing or unreadable skins can fall back to the built-in `default`, so check actual active colors. The [tagged YAML loader](https://github.com/NousResearch/hermes-agent/blob/v0.23.5/hermes_yaml.py) uses ruamel.yaml with YAML 1.1 rules. The [tagged home resolver](https://github.com/NousResearch/hermes-agent/blob/v0.23.5/hermes_constants.py) honors `HERMES_HOME`.

This is a [terminal skin](https://hermes-agent.nousresearch.com/docs/user-guide/features/skins), not the [dashboard theme format](https://hermes-agent.nousresearch.com/docs/user-guide/features/extending-the-dashboard#themes) under `dashboard-themes/`. The [tagged TUI color mapping](https://github.com/NousResearch/hermes-agent/blob/v0.23.5/ui-tui/src/theme.ts) consumes keys such as `background` and `diff_added_word` that are not classic CLI prompt styles, and can adapt colors for contrast and terminal capabilities.

**Verify in a working installation:**

```sh
mkdir -p "$scratch/hermes/skins"
cp "$scratch/out/hermes/themer.yaml" "$scratch/hermes/skins/themer.yaml"
printf 'display:\n  skin: themer\n' > "$scratch/hermes/config.yaml"
in_scratch HERMES_HOME="$scratch/hermes" hermes chat
```

Check `/skin` for `themer`, then switch away and run `/skin themer`. Observe the banner or prompt accent change without sending a model request. A clean profile may be stopped by first-run setup; do not copy real credentials or repair a local installation for this check.

**Verify the native loader without the launcher:** Use a [0.23.5 source archive](https://codeload.github.com/NousResearch/hermes-agent/tar.gz/refs/tags/v0.23.5) extracted into scratch, Python 3.14, `uv`, and the [tagged ruamel.yaml pin](https://github.com/NousResearch/hermes-agent/blob/v0.23.5/pyproject.toml). With the same scratch skin and config as above, run:

```sh
in_scratch HERMES_HOME="$scratch/hermes" UV_CACHE_DIR="$scratch/uv" \
  PYTHONPATH="$scratch/hermes-agent-0.23.5" \
  uv run --isolated --no-project --no-python-downloads --python "$(command -v python3.14)" \
  --with 'ruamel.yaml==0.18.16' python - <<'PY'
from hermes_cli.skin_engine import (
    get_active_skin, get_prompt_toolkit_style_overrides, init_skin_from_config, list_skins,
)
from hermes_constants import get_hermes_home
from hermes_yaml import safe_load

assert any(s['name'] == 'themer' and s['source'] == 'user' for s in list_skins())
init_skin_from_config(safe_load((get_hermes_home() / 'config.yaml').read_text()))
skin = get_active_skin()
assert skin.name == 'themer' and skin.get_color('banner_title').upper() == '#C099E4'
styles = get_prompt_toolkit_style_overrides()
assert styles['prompt'].upper() == '#C099E4'
assert styles['status-bar'].split()[0].upper() == 'BG:#353141'
print('Hermes skin loaded and prompt/status styles resolved')
PY
```

This exercises the upstream loader, selector, and classic CLI style mapping, not an interactive CLI or TUI render. Use it when the local launcher cannot start.

## Neovim

[:colorscheme in 0.12.5](https://github.com/neovim/neovim/blob/v0.12.5/runtime/doc/syntax.txt#L4844-L4872) searches `runtimepath` for `colors/{name}.vim` or `.lua`. A Lua file returning a table does not apply it. The [bundled `vim.lua` scheme](https://github.com/neovim/neovim/blob/v0.12.5/runtime/colors/vim.lua) clears highlights, sets `vim.g.colors_name`, and calls [`nvim_set_hl`](https://github.com/neovim/neovim/blob/v0.12.5/src/nvim/api/vim.c#L120-L170) in global namespace `0`. The generated file follows that pattern and needs no adapter. Highlight definitions take hex `fg`, `bg` or `sp`, boolean attributes such as `italic`, or `link`, which takes precedence over color and style attributes in the same group. Legacy groups and [Tree-sitter captures](https://github.com/neovim/neovim/blob/v0.12.5/runtime/doc/treesitter.txt#L342-L372) use the same API. Use `termguicolors` in the terminal to display RGB values. Neovim's [embedded terminal ANSI palette](https://github.com/neovim/neovim/blob/v0.12.5/runtime/doc/terminal.txt#L119-L132) is separate from highlight groups and is not part of this template.

**Verify with the native command and API:**

```sh
mkdir -p "$scratch/config/nvim/colors"
cp "$scratch/out/nvim/themer.lua" "$scratch/config/nvim/colors/themer.lua"
in_scratch nvim --headless -u NONE -i NONE \
  '+set termguicolors' '+colorscheme themer' \
  '+lua local h=vim.api.nvim_get_hl; local n=h(0,{name="Normal",create=false}); local v=h(0,{name="PmenuSel",link=false,create=false}); if vim.g.colors_name~="themer" or n.fg~=0xE5CCD8 or n.bg~=0x24212B or v.bg~=0x655B70 then vim.cmd.cquit() end; print("themer colors applied")' \
  '+qa!'
```

This reads the actual RGB highlight definitions and checks that a linked group resolves to the dusk selection background. It does not rely on the Lua file parsing or `:colorscheme` returning successfully.
