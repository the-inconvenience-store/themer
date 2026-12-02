# Write a palette

Run `themer new twilight` to create a starter. The command prints the file path. You can also save a theme as YAML or JSON anywhere and pass the path to `themer build`.

A theme gives your swatches reusable roles. Use `palette` to define named colors and `tokens` to describe what those colors mean. Keep app-specific names in [templates](templates.md).

```yaml
version: 1
name: Midnight Blue
palette:
  ink: '#111827'
  snow: '#F2F5FF'
  iris: '#AAB7FF'
tokens:
  surface.default: '{palette.ink}'
  text.primary: '{palette.snow}'
  accent.primary: '{palette.iris}'
  focus.ring: '{tokens.accent.primary}'
```

Save this as `midnight.yaml`. A palette value is a quoted `#RRGGBB` color. A token can use a palette reference, another token reference, or a hex color directly. References must exist and cannot form a cycle. Use lowercase role segments separated by dots, such as `syntax.comment.foreground`; use hyphens within a segment.

Choose tokens based on what you want to generate. The example has enough colors for OMP, but terminal templates such as Kitty also need the normal and bright `terminal.ansi.*` roles. Start with `themer new` for a fuller set or check a target's `fields` with `themer template get` to see what it uses. A build lists the missing role when neither it nor a template fallback exists.

```sh
themer build ./midnight.yaml --target omp --out ./preview
```

The file appears at `preview/omp/midnight-blue.json`. The output filename comes from `name`, not the source filename. Run `themer schema theme` for the machine-readable contract, or [import an existing theme](import.md) to start from its colors.
