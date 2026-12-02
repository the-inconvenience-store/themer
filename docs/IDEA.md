# Themer

Define a theme once. Generate matching themes for the CLI tools you use.

Status: concept only. This document does not prescribe a final implementation or package name.

## The idea

A small, local-first theme compiler, inspired by Style Dictionary: a user-owned set of semantic tokens goes in; application-specific theme files come out. Changing a theme should mean editing one source, not manually translating colours across several incompatible configuration formats.

Start with customisable output defaults for Oh My Pi (OMP), Yazi, Kitty and Herdr. Neovim/NvChad, Hermes and iTerm2 are useful follow-on targets from the same retheming workflow.

Aim for quick access through `npx` and installation through Homebrew. Package availability and naming are future work, not existing capabilities.

## Two independent customisation points

### 1. User-owned input tokens

Ship a small starter vocabulary, not a closed schema. Users can add semantic tokens later without changing Themer itself. A new theme should be quick to create by copying a starter and changing a few palette values.

Keep three concepts separate:

- Palette: literal colours such as orange, cream and charcoal.
- Semantic tokens: roles such as text.primary, surface.default, selection.background and status.success.foreground.
- Target mappings: which roles an application uses for each of its theme fields.

Illustrative input, not a final format:

```yaml
name: charizard
palette:
  orange: '#F29C38'
  cream: '#FFF0D4'
  charcoal: '#1C1C1C'
  brown: '#2B160E'
  ember: '#5A260D'
tokens:
  accent: '{palette.orange}'
  text.primary: '{palette.cream}'
  surface.default: '{palette.charcoal}'
  surface.tool: '{palette.brown}'
  selection.background: '{palette.ember}'
  terminal.background: inherit
  # A user-defined role, consumed only by mappings that need it:
  review.pending.foreground: '{palette.orange}'
```

Aliases should resolve predictably, with useful errors for missing references and cycles. Distinguish an inherited background, an explicit colour and an omitted output field; these are not interchangeable. Unused custom tokens are allowed. Each enabled target declares its required tokens and explicit fallbacks rather than requiring every theme to define every conceivable role.

### 2. User-owned output definitions

Bundled adapters provide sensible defaults, but users must be able to copy, extend or replace their mappings and templates. Adding a target or changing how Yazi uses an accent should not require a core release.

An output definition describes:

- Target format and template or structured mapping.
- Required semantic tokens, defaults and target-specific overrides.
- Colour/value conversions, including target-specific inheritance/reset syntax.
- Output location and, where applicable, a narrowly scoped installation strategy.
- Compatibility expectations, validation and reload instructions.

Keep theme identity separate from application preference: the same theme can use a transparent main Yazi surface, a grey terminal background and brown OMP tool panels without duplicating its whole palette. Define a documented override order, for example bundled mapping → user mapping → theme-specific target override. Local destination paths belong in machine configuration, not shareable theme definitions.

## Intended workflow

Proposed command shape only:

```text
themer init
themer new charizard
themer build charizard
themer diff charizard
themer apply charizard --target kitty,yazi,omp
```

Initial setup chooses targets and exposes editable defaults. Thereafter, creating a theme should mostly be naming it and editing colours. Build resolves tokens and generates deterministic files into a staging directory. Diff shows changes before any live write. Apply is explicit and separate from generation; it should offer backups and avoid overwriting unrelated configuration. No daemon is needed for the first version.

Work with dotfile managers such as chezmoi: allow output into their canonical source tree instead of silently changing only live files. Do not automatically commit, push or run a global dotfiles apply.

## Lessons from the Charizard retheme

- **Map meaning, not names.** Hermes' Charizard palette was the source for several tools. An application's field called “success” does not mean its entire panel should become green. We wanted green indicators, but orange/cream text and brown tool surfaces. Separate foreground and background roles.
- **Backgrounds need independent control.** The initial ember-brown terminal background was too dark. We replaced it with the familiar grey from the existing Gruvbox preset while retaining the Charizard accents. Main surfaces, selections, messages and status bars need separate tokens.
- **Yazi was customised too.** Its theme used targeted UI/file-colour overrides while preserving the terminal background and existing icon vocabulary. The adapter should not replace icons or behaviour merely to recolour the UI.
- **Inheritance is target-specific.** Herdr uses a recognised built-in base plus custom overrides. Omitting a background override can reveal an opaque base colour rather than preserve transparency; explicit reset semantics matter.
- **Upgrades can invalidate themes.** OMP 19.0.0 introduced a required `btwMode` colour. Charizard remained selectable but its loader rejected it until the field was added using the existing orange. Output definitions need compatibility checks, not silent fallback or arbitrary palette changes.
- **Matching RGB is not matching appearance.** During the iTerm2-to-Kitty migration, bold-to-bright ANSI behaviour, actual font-face selection, cell dimensions and rendering affected the result. Keep ANSI normal/bright colours explicit. Keep optional typography and rendering preferences separate from the core colour theme.
- **Opacity is not transparency.** Emulator settings use different conventions. Conversions must be explicit; coloured component surfaces must not accidentally inherit a blanket transparency rule.
- **Not every regression is a theme bug.** Yazi image corruption also reproduced with its default theme. Investigation found graphics-path issues in the terminal/multiplexer stack. Theme validation should help isolate failures, not modify GPU settings or unrelated configuration.
- **Written, valid, loaded and visually accepted are different states.** Native parser checks and disposable runtime probes caught issues that file generation alone could not. Never restart active terminals, editors or agent sessions automatically just to activate a palette.

These are historical lessons, not a guarantee that those applications' current theme schemas remain unchanged.

## Small first version

Prioritise token resolution, editable mappings, deterministic generation, validation, preview/diff and safe explicit application for a handful of targets. Missing tokens or incompatible outputs should fail clearly before installation. Report per-target failures and any partial application honestly; do not claim a multi-file operation is atomic unless it really is.

Start with data-only customisation where possible. If executable adapters or reload hooks become necessary, make that trust boundary explicit and opt-in. Importing a theme must not implicitly execute arbitrary code.

Defer a GUI, marketplace, cloud sync, automatic font installation and exhaustive application support. Whether to build on Style Dictionary or use a smaller purpose-built resolver remains an implementation decision.

## What success looks like

A user creates a new theme by editing a small palette, adds a semantic token whenever needed, adjusts any target mapping locally, and regenerates consistent native theme files in one command—without losing unrelated settings or having to maintain a fork of Themer.
