# Themer specification

Themer compiles a shared color theme into native theme files. Run `themer template list` for the bundled targets. Themer does not install or activate themes; users put the generated files where their apps expect them.

Use TypeScript on Bun with CrustJS for the CLI and packaging. Implement the small color and reference resolver directly; do not depend on Style Dictionary. This spec supersedes the proposed install workflow in [IDEA.md](IDEA.md).

## Theme contract

Theme and template documents support YAML and equivalent JSON under the same versioned schemas. Generate YAML for editable scaffolds. Reject duplicate keys and unsupported document versions. YAML inputs are single, data-only documents: no tags, anchors, aliases, or merge keys. TOML is a native output format, not a Themer input format.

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

This is an excerpt; `new` emits a starter that builds for every bundled target. `palette` holds literal `#RRGGBB` colors. `tokens` holds colors or whole-value references of the form `{palette.<key>}` or `{tokens.<key>}`. Dotted token names are flat keys. Missing references and cycles fail with the reference chain. Unused custom tokens are valid. No app fields, target overrides, or install paths belong in a theme.

Start with reusable text, surface, border, accent, focus, selection, status, diff, and syntax roles, plus the 16 independently editable ANSI slots under `terminal.ansi.{normal,bright}.*`. Seed them with aliases into a small palette. The starter vocabulary is not a closed schema or required checklist; only the selected templates determine which colors are needed. Use foreground/background pairs when both are independently meaningful. Keep app-specific fields such as `review.pending.foreground` in templates unless a theme author deliberately wants that role shared across apps. See [token research](research/TOKEN-RESEARCH.md) for rationale.

## Template contract

A version-2 template declares a target ID, renderer, and output extension without a leading dot. Use `extension: ''` for an extensionless file. `fields` is a tree of objects and arrays with explicit bindings at the leaves. The `key-value` renderer accepts only flat output. `key-equals-value` writes scalars as `key = value` and a one-level map as repeated `key = subkey=value` lines. `json`, `yaml`, `toml`, and `plist` serialize structured data. TOML and XML property lists do not support `null`. `text` writes a layout declared in the template. This is an excerpt of a Kitty mapping:

```yaml
version: 2
target: kitty
renderer: key-value
extension: conf
fields:
  foreground: { token: text.primary }
  background: { token: surface.default }
  cursor: { token: accent.primary, fallback: [text.primary] }
```

To migrate a version-1 template, set `version: 2` and replace the full `artifact` name with `extension`. Keep the suffix's case (`tmTheme`, for example). An extension contains up to 32 ASCII letters or digits.

Bindings use `{ token: <role>, fallback: [<role>, ...] }`, `{ literal: <scalar> }`, `{ metadata: name }`, `{ metadata: slug }`, or `{ action: omit }`. `name` preserves the original theme name; `slug` matches the export's basename without the extension. `omit` can remove an object field but is invalid inside an array, where dropping a value would shift later entries.

A token binding can also specify `channel: red`, `green`, or `blue` to output that component of its resolved `#RRGGBB` color as a number from 0 to 1. The conversion happens after fallback resolution and works with any renderer that accepts numbers.

A token binding uses its first defined candidate, trying listed fallbacks in order. If no candidate exists, fail with the target, native field, and candidates. A broken token definition is an error, not a reason to try a fallback. To reset a field, use the native literal, such as `{ literal: "" }` for OMP terminal defaults or `{ literal: "none" }` for Kitty fields that accept it. Unlike a reset literal, `omit` writes no field. Themer does not execute template code or invoke target apps.

Bundled templates work as-is with the starter palette. `template get` exports the entire bundled template, including any validation, not the active local copy. Local templates replace bundled templates; there is no merge layer. A new target that uses an existing renderer needs only a template.

With `renderer: text`, supply `layout` as a string. Interpolate a single-line scalar with `{{/field}}`, JSON with `{{json:/field}}`, or Base64-encoded UTF-8 JSON with `{{base64-json:/field}}`. Paths are JSON Pointers, so `~1` addresses a literal `/`, `~0` a literal `~`, and `/items/0` the first array item. An empty pointer after an encoding prefix selects the whole resolved field tree. Missing fields or malformed expressions fail the build. Raw scalar substitution is not shell escaping; use output validation or an appropriate encoding when the destination has its own quoting rules. Layouts are emitted as text, never evaluated by Themer.

See [native theme format research](research/NATIVE-THEMES.md) for upstream formats and version-specific verification routes.

### Optional output validation

Add a top-level `validation` JSON Schema (draft 7) to check resolved output before any artifacts are written. The schema sees native field names and values, not token bindings. For example, the following requires an output field named `foreground` to contain a color:

```yaml
validation:
  type: object
  required: [foreground]
  properties:
    foreground: { type: string, pattern: '^#[0-9A-Fa-f]{6}$' }
```

Use local `$ref`s for reusable rules. Themer does not fetch remote schemas or run asynchronous validators. Without `validation`, Themer still checks token bindings and renderer constraints, but does not check that the target app accepts the result. Even with validation, inspect output from untrusted templates before installing it.

### Optional import mapping

Add `import` to the same template to extract colors from native JSON, YAML, or TOML. `tokens` maps semantic roles to ordered JSON Pointers. `required` lists roles that must resolve.

```yaml
import:
  required: [text.primary]
  tokens:
    text.primary: ['/colors/foreground', '/defaults/text']
```

Import skips missing pointers, `null`, and empty strings. A present value must be `#RRGGBB` or a 24-bit RGB integer; otherwise it fails rather than trying another pointer. Set `colorEncoding: hex` to reject integers when the source uses terminal palette indices rather than packed RGB. A missing optional role is omitted; no matches or a missing required role fails without writing. The output is an ordinary Themer theme, with one palette entry per distinct normalized color. Import is a semantic mapping, not a lossless reversal: it cannot recover unmapped colors, original aliases, style attributes, or behavior.

## CLI and file lookup

The Themer home is `$XDG_CONFIG_HOME/themer`, defaulting to `~/.config/themer` when the environment variable is unset, empty, or not an absolute path. Named themes resolve in `themes/`; named templates resolve in `templates/`, falling back to a bundled recipe only if no local file exists. A name present with more than one supported extension (`.yaml`, `.yml`, `.json`) is ambiguous. Absolute paths and explicit relative paths such as `./themes/dusk.yaml` bypass lookup. There is no implicit current-directory discovery. Explicit paths are sufficient to build without a Themer home.

| Command | Contract |
| --- | --- |
| `themer new twilight` | Write the [starter palette](../examples/dusk.yaml) with the requested name to `themes/twilight.yaml` under the Themer home. `--out <file>` writes elsewhere. Refuse an existing destination; the default also refuses if a local theme already uses that name. |
| `themer import ./snapshot.json --from nvim --name twilight [--out ./twilight.yaml]` | Read structured native data using the selected template’s `import` mapping and write editable YAML. Uses the same named-theme location and no-overwrite rules as `new`; never runs app code. |
| `themer template list [--json]` | List active templates by lookup name, showing the target ID, path, and whether the recipe is local or bundled. Local templates replace bundled entries of the same name. Ambiguous or invalid entries fail with a diagnostic rather than presenting an unusable template as active. |
| `themer template get kitty` | Copy the bundled YAML recipe to `templates/kitty.yaml` under the Themer home. `--out <file>` writes a separate copy. Refuse an existing destination; the default also refuses if a local YAML or JSON template already uses that name. |
| `themer build <theme> --target <name-or-path> --out <directory> [--json]` | Resolve a named theme or theme path. Require at least one `--target`; repeat the flag to build several. Render and validate all selected targets before writing. |
| `themer docs quickstart` | Print the [offline walkthrough](quickstart.md): create a theme, export and edit a template, build into a review directory, then install manually. |
| `themer schema theme` / `themer schema template` | Print the versioned draft-07 JSON Schema used for the corresponding YAML or JSON document. Runtime checks such as token resolution still run during build. |

Try two bundled recipes with `bun src/cli.ts new twilight` followed by `bun src/cli.ts build twilight --target kitty --target omp --out ./preview`. The Kitty recipe maps the 16 ANSI slots from the theme explicitly. Export a recipe by name, edit the copy, then build with its local name or its explicit path. `template list --json` returns `{ "version": 1, "templates": [...] }`, with `name`, `target`, `source`, and `path` for each entry.

`build` writes to `<out>/<target-id>/<slug>.<extension>` (no dot for an empty extension). The slug comes from the theme's `name`, not the input path or lookup name. Themer decomposes Unicode, removes combining marks, lowercases, and replaces runs of non-ASCII-alphanumeric characters with a hyphen, trimming hyphens at either end. Windows-reserved device names get a `theme-` prefix. Empty slugs and slugs over 200 characters fail with `OUTPUT_NAME`.

Different names can produce the same slug. `build` rejects duplicate destinations in one invocation, including paths that differ only in case, and refuses to replace existing files unless `--overwrite` is explicit. Validation failures write no artifacts; a later filesystem failure reports which files were written. Themer does not invoke apps or install artifacts. Rename the file during manual installation if the app requires a fixed filename.

Every command has offline `--help` with an example. Build and template discovery support `--json` with a versioned result, stable diagnostic codes, target IDs, and relevant paths. In JSON mode stdout contains only the result. Document exit codes and which validation ran; never prompt. No MCP server.

### Build JSON result

`build --json` prints one object to stdout: `{ "version": 1, "ok": true, "written": [...], "diagnostics": [] }`. A successful build exits `0`; a build or CLI usage failure exits `1` and sets `ok` to `false`. `--help` still prints help.

- Each `written` entry has `target`, an absolute `path`, and `validation`: `renderer` for renderer checks only or `renderer-and-schema` when the template's optional output schema also ran.
- On failure, `diagnostics` contains a stable `code` and a human `message`, plus `target`, `path`, and `field` when known. Branch on `code`, not the message. Invalid command usage uses `CLI_USAGE`.
- `written` lists only files published by this invocation, in publication order. It is empty on input validation and destination preflight failures; a later write failure can leave a non-empty `written` list. Unwritten targets are not reported as published.

## Module design

- **Documents** loads and validates version-1 themes and version-2 templates and resolves named inputs. The CLI publishes the same schemas used by the loader.
- **Compiler** takes validated documents and returns native artifacts or diagnostics. It resolves a theme once per build, applies each template, and checks native constraints. It does not read files, write files, or depend on CrustJS.
- **Native output** serializes data or interpolates a template-owned text layout. It applies any validation declared in the template before rendering. Bundled and local templates use the same compilation path.
- **Artifact writer** preflights output destinations before writing and reports partial writes. CrustJS is the CLI adapter; it owns flags, presentation, and exit codes.

## Packaging

Install with `bun install --frozen-lockfile`. With Bun and Node.js 24 or later available, run `bun run build` to stage a host-native executable and its npm packages under `.crust/`. The source package stays private. The staged npm launcher uses Node.js; the platform executable embeds Bun and does not need a separate runtime. Each executable must stay with its adjacent `examples/` and `templates/` directories. The quickstart and input schemas are embedded.

Run `bun run package:smoke` against the host build. It makes temporary npm tarballs, installs them offline, and drives the installed CLI from outside the checkout. Use `bun run build --target <crust-target>` for a different platform. Building or checking does not publish.

See the [release checklist](RELEASE.md) for platform verification and publication.

## Implementation order

1. Prove `build` end to end with explicit theme and template paths. Compile Kitty and OMP from one theme, edit only the Kitty mapping, and verify that invalid OMP input prevents all writes. Cover alias chains, cycles, duplicate keys, and equivalent YAML/JSON documents through the CLI. Check the generated files against supported native app versions.
2. Add named lookup and bundled templates, then `new`, `template get`, and `template list`. Cover a minimal custom target using a generic renderer.
3. Finish file lookup, deterministic output, and overwrite rules. Test named and explicit paths, invalid multi-target input writing nothing, and partial filesystem failure reporting.
4. Ship the offline docs, schemas, and JSON result contract. Run the quickstart from a clean temporary home using only the CLI's documentation.
