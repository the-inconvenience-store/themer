# Install a generated theme

Review the generated file before you install it. Themer does not edit app config or reload apps. The examples use a theme named `twilight` and an output directory named `preview`. Replace both with yours.

List the targets with `themer template list`, then run `themer build twilight --target <name> --out ./preview`. See the [quickstart](quickstart.md) if you haven't created a theme yet.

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
- **Aider:** Merge the colors from `preview/aider/twilight.yml` into `.aider.conf.yml`. `aider --config /absolute/path/to/preview/aider/twilight.yml` loads it instead of your usual config. Don't pass `--dark-mode` or `--light-mode`; those override explicit colors. Pygments code highlighting is separate.
- **Atuin:** Copy `preview/atuin/twilight.toml` to `themes/` in your [Atuin config directory](https://docs.atuin.sh/18.25/guide/theming/). Use `atuin info` to find `config.toml`, then set `name = "twilight"` under `[theme]`. Keep the filename stem and name in sync.
- **Crush:** Copy `preview/crush/twilight.json` into `themes/` in the global config directory shown by `crush dirs`. Open the command palette and select **Themes → twilight**.
- **Fish:** Copy `preview/fish/twilight.theme` into `themes/` in your Fish config directory. Add `fish_config theme choose twilight` to `config.fish` to apply it to new sessions.
- **Git:** Add an `[include]` section with `path = /absolute/path/to/preview/git/twilight.gitconfig` in your Git config. The fragment sets colors but does not force colored output.
- **Glow:** Run `glow --style /absolute/path/to/preview/glow/twilight.json README.md`, or set `style` to this path in `glow.yml`. The stylesheet colors rendered Markdown.
- **Jujutsu:** Preview with `jj --config-file /absolute/path/to/preview/jj/twilight.toml log`, or merge the `[colors]` table into your user config.
- **LazyDocker:** Merge `gui.theme` from `preview/lazydocker/twilight.yml` into your existing `config.yml`, then reopen LazyDocker. The `gui` section can contain unrelated preferences; leave them in place.
- **Micro:** Copy `preview/micro/twilight.micro` to `colorschemes/` in your Micro config directory. Press `Ctrl-e` and run `set colorscheme twilight`. Pick a unique theme name to avoid collisions with bundled schemes, and enable `truecolor` if your terminal supports it but Micro does not detect it.
- **Nushell:** Add `source /absolute/path/to/preview/nushell/twilight.nu` to `config.nu` after any existing color setup. The fragment merges table and syntax colors into `$env.config.color_config`.
- **OpenCode v2:** Copy `preview/opencode/twilight.json` into `~/.config/opencode/themes/` or project `.opencode/themes/`. Select `twilight` under **Settings → Theme**, or set `theme.name` in `cli.json`. Use an OpenCode v2 build such as [2.4.3](https://github.com/anomalyco/opencode/releases/tag/v2.4.3); v1 cannot load this theme.
- **PowerShell:** Add `Import-Module PSReadLine` to `$PROFILE`, followed by `. '/absolute/path/to/preview/powershell/twilight.ps1'`. This sets PSReadLine colors, not the terminal window palette.
- **Powerlevel10k:** In `.zshrc`, source `preview/powerlevel10k/twilight.zsh` after `.p10k.zsh`, then run `p10k reload`. The fragment sets segment foregrounds without changing the list of segments.
- **Vim:** Copy `preview/vim/twilight.vim` to `colors/` on Vim's `runtimepath` (for example, `~/.vim/colors/`). In a truecolor terminal, set `termguicolors` and run `:colorscheme twilight`. This is separate from the Neovim Lua theme.
- **Zellij:** Copy `preview/zellij/twilight.kdl` to `themes/` in the config directory shown by `zellij setup --check`. Set `theme "twilight"` in `config.kdl`. The component-based theme was verified with Zellij 0.46.1.

