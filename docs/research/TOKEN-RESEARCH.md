# Starter token research

Candidate vocabulary, not a schema or a requirement for every theme.

| Source | What to adopt | What stays out of the shared vocabulary |
| --- | --- | --- |
| [shadcn/ui token convention](https://ui.shadcn.com/docs/theming#token-convention) | Foreground/background pairs where contrast is intentional; separate default and raised surfaces, muted text, borders, and focus. | Names tied to specific components such as `card` and `sidebar`. |
| [Kitty color table](https://sw.kovidgoyal.net/kitty/conf/#the-color-table) | Eight normal and eight bright ANSI slots, independently editable. | Native names such as `color0` and `color8`; template mappings own slot indices. |
| [Neovim Tree-sitter highlights](https://neovim.io/doc/user/treesitter/#treesitter-highlight-groups) and [VS Code semantic token types](https://code.visualstudio.com/api/language-extensions/semantic-highlight-guide#standard-token-types-and-modifiers) | Both distinguish comments, strings, numbers, keywords, functions, and types. Use that overlap as a candidate `syntax.*` group when an editor target ships. | Native capture names, language-specific selectors, and styles such as bold or italic; keep those in target definitions. |

## Candidate starter

- **Shared UI:** `text.primary`, `text.muted`, `surface.default`, `surface.raised`, `border.default`, `accent.primary`, `focus.ring`, `selection.background`, and `selection.foreground`.
- **Feedback and changes:** `status.{info,success,warning,error}.foreground` and `diff.{added,removed}.foreground`. Add background roles where targets need a distinct tint. An added line and a successful action can use the same palette color without sharing a role.
- **Terminal:** `terminal.ansi.{normal,bright}.{black,red,green,yellow,blue,magenta,cyan,white}`. Seed all 16 in the terminal starter; don't derive bright values from normal ones.
- **Later editor pack:** start with `syntax.{comment,string,number,keyword,function,type}.foreground`. Map editor-specific scopes onto these roles and expand only when a bundled target needs an independently editable color.

The starter is a set of aliases into a small palette, not a checklist of colors users must pick. Check it by mapping the first bundled targets and recording which visual decisions actually need to vary independently. A single native field such as `review.pending.foreground` belongs in its template unless someone wants the same visual decision across targets.
