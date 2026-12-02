# Themer v1

Themer compiles a shared color theme into native theme files for Kitty and Oh My Pi (OMP). It does not install or activate them. Users put the generated files where their apps expect them and follow each app's activation instructions. Yazi, Herdr, and editor targets are outside the first release.

Use TypeScript on Bun with CrustJS for the CLI. Distribution through npm for `npx` use remains a goal; packaging is not part of the bootstrap. Implement the small color and reference resolver directly; do not depend on Style Dictionary. This spec supersedes the proposed install workflow in [IDEA.md](IDEA.md).

## Theme contract

Theme and template documents support YAML and equivalent JSON under the same versioned schemas. Generate YAML for editable scaffolds. Reject duplicate keys and unsupported document versions. YAML inputs are single, data-only documents: no tags, anchors, aliases, or merge keys. TOML is a possible native output format, not a Themer input format.

```yaml
version: 1
name: charizard
palette:
  ember: '#F29C38'
  cream: '#FFF0D4'
  charcoal: '#1C1C1C'
tokens:
  accent.primary: '{palette.ember}'
  text.primary: '{palette.cream}'
  surface.default: '{palette.charcoal}'
  selection.background: '{tokens.accent.primary}'
  selection.foreground: '{palette.charcoal}'
```

This is an excerpt; `new` emits a starter that builds for both bundled targets. `palette` holds literal `#RRGGBB` colors. `tokens` holds colors or whole-value references of the form `{palette.<key>}` or `{tokens.<key>}`. Dotted token names are flat keys. Missing references and cycles fail with the reference chain. Unused custom tokens are valid. No app fields, target overrides, or install paths belong in a theme.

Start with reusable text, surface, border, accent, focus, selection, status, and diff roles, plus the 16 independently editable ANSI slots under `terminal.ansi.{normal,bright}.*`. Seed them with aliases into a small palette. The starter vocabulary is not a closed schema or required checklist; only the selected templates determine which colors are needed. Use foreground/background pairs when both are independently meaningful. Keep app-specific fields such as `review.pending.foreground` in templates unless a theme author deliberately wants that role shared across apps. Add a `syntax.*` starter group when the first editor target ships. See [token research](research/TOKEN-RESEARCH.md) for candidate names and rationale.

## Template contract

A template is a complete, versioned mapping to native output. It declares a target ID, renderer, and artifact basename. `fields` is a tree of objects and arrays with explicit bindings at the leaves. The key-value renderer accepts only flat output; the JSON renderer preserves nesting and array order. This is an excerpt of a Kitty mapping:

```yaml
version: 1
target: kitty
renderer: key-value
artifact: charizard.conf
fields:
  foreground: { token: text.primary }
  background: { token: surface.default }
  cursor: { token: accent.primary, fallback: [text.primary] }
```

Bindings use `{ token: <role>, fallback: [<role>, ...] }`, `{ literal: <scalar> }`, `{ metadata: name }`, or `{ action: omit | reset }`. The only metadata binding is the theme name. `omit` can remove an object field but is invalid inside an array, where dropping a value would shift later entries.

A token binding uses its first defined candidate, trying listed fallbacks in order. If no candidate exists, fail with the target, native field, and candidates. A broken token definition is an error, not a reason to try a fallback. An explicit `omit` action emits no field. An explicit `reset` action emits the target's native reset or inheritance value; reject it where unsupported. Templates cannot execute commands or load code.

Ship complete Kitty and OMP recipes that work as-is. `template get` exports the bundled recipe, not the active local copy. Local templates replace bundled recipes; there is no merge or theme-specific override layer. Users can add targets that an existing renderer can express. Support key-value and JSON output first; generic renderers check that the output is well-formed, while bundled targets also enforce the native fields and values they support. Do not equate validation with loading or visual acceptance.

### Output contracts

Built-in native output contracts live in `contracts/<target-id>.json`. Each contains `version: 1`, the required `renderer`, a JSON Schema for the resolved native output, and `resets` mapping field paths to native literal values. A `*` matches one field or array index; the first matching rule wins. A target without a contract gets only the format checks of its renderer. Adding a contract that uses an existing renderer needs no engine code. Contracts are separate from templates: contracts describe what can be written, templates choose which semantic colors to write.

The compiler emits resolved colors. The OMP contract supports hex, ANSI indices, and terminal reset values; it does not emit an OMP-specific `vars` graph.

## CLI and file lookup

The Themer home is `$XDG_CONFIG_HOME/themer`, defaulting to `~/.config/themer` when the environment variable is unset, empty, or not an absolute path. Named themes resolve in `themes/`; named templates resolve in `templates/`, falling back to a bundled recipe only if no local file exists. A name present with more than one supported extension (`.yaml`, `.yml`, `.json`) is ambiguous. Absolute paths and explicit relative paths such as `./themes/dusk.yaml` bypass lookup. There is no implicit current-directory discovery. Explicit paths are sufficient to build without a Themer home.

| Command | Contract |
| --- | --- |
| `themer new twilight` | Write the [starter palette](../examples/dusk.yaml) with the requested name to `themes/twilight.yaml` under the Themer home. `--out <file>` writes elsewhere. Refuse an existing destination; the default also refuses if a local theme already uses that name. |
| `themer template list [--json]` | List active templates by lookup name, showing the target ID, path, and whether the recipe is local or bundled. Local templates replace bundled entries of the same name. Ambiguous or invalid entries fail with a diagnostic rather than presenting an unusable template as active. |
| `themer template get kitty` | Copy the bundled YAML recipe to `templates/kitty.yaml` under the Themer home. `--out <file>` writes a separate copy. Refuse an existing destination; the default also refuses if a local YAML or JSON template already uses that name. |
| `themer build <theme> --target <name-or-path> --out <directory>` | Resolve a named theme or theme path. Require at least one `--target`; repeat the flag to build several. Render and validate all selected targets before writing. |
| `themer docs quickstart` | Offline walkthrough: create a theme, export and edit a template, build into a review directory, then install manually. |
| `themer schema theme` / `themer schema template` | Print the versioned JSON Schema used for the corresponding YAML or JSON document. |

Try both bundled recipes with `bun src/cli.ts new twilight` followed by `bun src/cli.ts build twilight --target kitty --target omp --out ./preview`. The Kitty recipe maps the 16 ANSI slots from the theme explicitly. Export a recipe by name, edit the copy, then build with its local name or its explicit path. `template list --json` returns `{ "version": 1, "templates": [...] }`, with `name`, `target`, `source`, and `path` for each entry.

`build` writes to `<out>/<target-id>/<artifact>` using safe path segments. Reject duplicate destinations and refuse to overwrite existing artifacts unless `--overwrite` is explicit. A validation failure writes no artifacts; a later filesystem failure must report which files were written. Equal inputs and template versions produce byte-identical artifacts. Themer never discovers app config destinations, invokes an app, or edits unrelated files. There is no `apply` command.

Every command has offline `--help` with an example. Build and template discovery support `--json` with a versioned result, stable diagnostic codes, target IDs, and relevant paths. In JSON mode stdout contains only the result. Document exit codes and which validation ran; never prompt. No MCP server.

## Module design

- **Documents** loads schemas and theme/template documents, owns YAML/JSON parsing and v1 validation, and resolves named inputs. The CLI publishes the same schemas used by the loader.
- **Compiler** takes validated documents and returns native artifacts or diagnostics. It resolves a theme once per build, applies each template, and checks native constraints. It does not read files, write files, or depend on CrustJS.
- **Native output** has two format adapters: key-value and JSON. Target rules are data, loaded before compilation. Bundled and local templates use the same compilation path.
- **Artifact writer** preflights output destinations before writing and reports partial writes. CrustJS is the CLI adapter; it owns flags, presentation, and exit codes.

## Implementation order

1. Prove `build` end to end with explicit theme and template paths. Compile Kitty and OMP from one theme, edit only the Kitty mapping, and verify that invalid OMP input prevents all writes. Cover alias chains, cycles, duplicate keys, and equivalent YAML/JSON documents through the CLI. Check the generated files against supported native app versions.
2. Add named lookup and bundled templates, then `new`, `template get`, and `template list`. Cover a minimal custom target using a generic renderer.
3. Finish file lookup, deterministic output, and overwrite rules. Test named and explicit paths, invalid multi-target input writing nothing, and partial filesystem failure reporting.
4. Ship the offline docs, schemas, and JSON result contract. Run the quickstart from a clean temporary home using only the CLI's documentation.
