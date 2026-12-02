# Write a template

A template connects [semantic colors](palette.md) to a native theme format. Start by exporting an existing template or write one from scratch:

```sh
themer template get kitty --out ./kitty.yaml
```

Here is a small template you can save as `editor.yaml`:

```yaml
version: 2
target: custom-editor
renderer: toml
extension: toml
fields:
  name: { metadata: name }
  colors:
    foreground: { token: text.primary }
    background: { token: surface.default }
    cursor: { token: accent.primary, fallback: [text.primary] }
```

```sh
themer build ./midnight.yaml --target ./editor.yaml --out ./preview
```

`target` names the output directory; `extension` sets the suffix without a dot. Use `extension: ''` for no suffix. `renderer` selects `json`, `yaml`, `toml`, `plist` (XML), `key-value` (`key value`), `key-equals-value` (`key = value`), or `text`.

## Bind fields

| Binding | Output |
| --- | --- |
| `token` | The named color. Optional `fallback` roles are tried in order. |
| `token` with `channel` | A `red`, `green`, or `blue` component normalized to 0–1. |
| `literal` | A fixed string, number, boolean, or null if supported by the renderer. |
| `metadata` | The source theme `name` or filename `slug`. |
| `action: omit` | Omit an object property. Array entries cannot be omitted. |

Nest mappings or arrays as the native format allows. Use optional `validation` to check the mapped fields with JSON Schema before rendering. Run `themer schema template` for the template schema itself.

For a `text` renderer, add a `layout`. Interpolate a scalar with `{{/colors/cursor}}`, a JSON value with `{{json:/colors}}`, or base64-encoded JSON with `{{base64-json:/colors}}`. Paths are JSON Pointers: use `~1` for a slash in a key and `~0` for a tilde. An empty pointer refers to all mapped fields, as in `{{json:}}`.

## Reuse the template for import

```sh
themer import ./existing.toml --from ./editor.yaml --name borrowed
```

By default, `import` reverses token bindings at the same locations in the native file. Color components need all three channels unless the file also maps the full color. Array positions must match the template. An absent field does not create a token. If two fields produce different colors for the same token, provide a preferred native location:

```yaml
import:
  tokens:
    accent.primary: [/colors/cursor, /colors/link]
  required: [text.primary]
```

The first nonempty pointer supplies that role. When no pointer matches, Themer tries the regular field bindings. Add `colorEncoding: hex-or-rgb24` when inferred fields contain packed RGB integers instead of hex strings; explicit pointers already accept both unless you set `colorEncoding: hex`. Use optional `import.layout` on text templates to describe a source layout that differs from the output layout. Keep interpolated fields separated by literal text so their values can be read unambiguously. See the [import guide](import.md) for examples.
