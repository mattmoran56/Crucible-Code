# Design system

How Crucible Code looks, and the parts it is built from. The code is in
`src/renderer/components/ui` (components), `src/renderer/styles/globals.css`
(tokens) and `src/shared/themes.ts` (themes). `tests/unit/design-system.test.ts`
fails the build when a component goes around it. Storybook's **UI** section
shows every component.

## Principles

1. **The agent's work is the subject.** Chrome is quiet: neutral surfaces, 1px
   dividers, no filled colour except the one primary action and real status.
2. **Show what someone would act on.** Every number, dot and label answers a
   question the person has at that moment. No data: hide the row or say what to
   do; never print "no data". Default states ("open", "polling") go unsaid.
3. **Say it once.** A fact has one home. Elsewhere, link to it.
4. **One way to do each thing.** One menu, one dialog, one tab, one meter. If
   none fits, extend it; don't draw another.
5. **Dense, not cramped.** 12px text, 28px controls, 36px headers, 4px grid.

## Colour

Components use tokens only: never hex, `rgb()`, or a Tailwind palette colour
(the stock palette is switched off).

| Token | Use |
| --- | --- |
| `bg` | The canvas: conversation, editor, diff, page. Inputs too. |
| `bg-secondary` | Chrome around it: bars, sidebar, panels, cards. |
| `bg-tertiary` | Insets: neutral badges, code spans, wells. |
| `raised` | What floats: dialogs, menus, toasts. `bg-secondary` in dark themes, `bg` in light ones. |
| `hover` / `pressed` | Interaction fills. Translucent, so they work on any surface. |
| `border` | Dividers and card outlines. |
| `border-strong` | The outline of something you can operate. |
| `text` / `text-muted` | Content / everything about the content. Both are at least 4.5:1 on all three surfaces in every theme, 7:1 in the high-contrast ones. Don't dim either with opacity. |
| `on-accent` | Text on a solid accent or status fill. |

Each tone also has `-subtle` (fill) and `-border` (outline), e.g.
`bg-danger-subtle`. Don't write `bg-danger/15`.

**Tones mean one thing everywhere:**

| Tone | Means |
| --- | --- |
| `accent` | Selected, focused, or working right now |
| `warning` | Needs you, or nearly at a limit |
| `success` | Finished, passed, added |
| `danger` | Failed, over a limit, removed, destructive |
| `merged` | Merged pull request, nothing else |
| `neutral` | Idle, draft, unknown, or merely informative |

Colour is never the only signal: pair it with a word, an icon or a number, and
give a bare `StatusDot` a `label`.

### Themes

A theme is twelve colours: a `[data-theme]` block in `globals.css` and the
matching entry in `themes.ts`. Subtle fills, tinted outlines and hover states
are derived with `color-mix`. The unit tests check that the two files agree and
that every text colour is readable on every surface.

## Type

System font. Five sizes; nothing else, no arbitrary values.

| Class | Size | Use |
| --- | --- | --- |
| `text-2xs` | 10 | Count badges and `Kbd` only |
| `text-xs` | 11 | Metadata, hints, badges, section labels |
| `text-sm` | 12 | **Default** for everything in the interface |
| `text-base` | 13 | Prose you read (messages, comments), dialog titles |
| `text-lg` | 16 | Page titles |

Weights: normal, `font-medium` (labels, selected), `font-semibold` (titles).
Sentence case everywhere, including titles and buttons; no uppercase labels.
`font-mono` for code, paths, branches and hashes. `tabular-nums` for figures
that change or line up.

## Space, shape, depth

- Tailwind's 4px scale through utilities. `style={{}}` is only for values known
  at runtime (a dragged width, a percentage, a GitHub label's colour).
- Rows: `px-3 py-1.5`. Cards and panel bodies: `p-3`; settings cards `px-4 py-3`.
- Radius: `rounded-sm` (4) badges and menu items, `rounded-md` (6) controls and
  menus, `rounded-lg` (10) cards and dialogs, `rounded-full` dots and counts.
- Only floating things cast a shadow: `shadow-popover`, `shadow-dialog`.
- Layers: `z-sticky` < webviews < `z-dialog` < `z-popover` < `z-toast` < `z-tooltip`.
- Motion: `transition-colors` on interaction, `animate-pop` when something
  floats in. Nothing else moves. Reduced motion is handled globally.
- Focus: `focus-ring`, or `focus-ring-inset` where the ring would be clipped.

## Components

Import from `components/ui`; icons from `components/ui/icons`.

| Need | Use | Not |
| --- | --- | --- |
| A labelled action | `Button`: `primary` once per view, `secondary` by default, `ghost` in toolbars and for Cancel, `danger` to destroy | A coloured link |
| An icon action | `IconButton` (its `label` is the tooltip; `active` for toggled) | A bare `<svg onClick>` |
| A clickable row or card | `ListBox`/`ListItem` for a list you move through; `Pressable` for anything else that isn't button-shaped | `<button>`, `<div onClick>` |
| On/off that applies now | `Switch` | A two-option `ToggleGroup` |
| On/off in a form | `Checkbox` | |
| One of 2-4 views or modes | `ToggleGroup` | Filled buttons side by side |
| One of a few that need a picture or a sentence | `RadioCard` in a radiogroup | |
| One of many | `Select`; `BranchCombobox` for branches | |
| Text, number, search | `TextInput`, `TextArea`, `NumberInput`, `SearchInput`; wrap in `Field` (or use `Input`) for a label, hint and error | |
| Views of one thing | `Tabs` + `Tab` | |
| A menu | `DropdownMenu`, `useContextMenu` | A second menu |
| A floating picker or panel | `Popover` | A new portal |
| A decision or a form | `Dialog`, buttons in `footer`: Cancel, then the action, named after what it does | `confirm()` |
| "Are you sure?" | `ConfirmDialog` with the `action` on its button; busy while a returned promise runs | A `Dialog` built by hand |
| A panel, column or section title | `PanelHeader` | |
| A right-hand panel | `RightPanel` from `components/layout` (header, actions, Close) | |
| A draggable divider | `ResizeHandle`; `SplitDivider` beside a panel on the right, which the arrow keys resize too | |
| Files | `components/files`: `FileTree`, `FileDiffList`, `FileName`, `FileStatusBadge`, `DiffStat`, `Stepper` | A second tree or path style |
| A settings page | `PageHeader`, then `Card`s of `SettingRow` | |
| A group label | `SectionLabel` | |
| A word about something | `Badge`; a number, `CountBadge`; a state, `StatusDot` | |
| A share of a limit | `Meter` with `usageTone` | |
| A figure someone acts on | `Stat` | |
| Busy | `Spinner`, or `loading` on the button | "Loading..." |
| Nothing here | `EmptyState` (`compact` in lists) | "No data" |
| A message about this view | `Banner` (`edge` under a header) | |
| A passing message | `addToast`. Errors stay until dismissed | |

Times come from `lib/time.ts`: `relativeTime` in rows ("4m"), `timeAgo` in
sentences, `absoluteTime` in the tooltip.

## Patterns

- **Headers.** Title, count, quiet meta; then at most two actions and a "more"
  menu. Always 36px, never wrapping.
- **Rows.** First line: status, name, one trailing fact (usually the time).
  Second line: the one or two things that change what you would do. The rest
  goes in the tooltip. Selected is `bg-accent-subtle`, with the text unchanged.
- **Pull requests.** State is the icon and its tone (open `success`, draft
  `neutral`, merged `merged`, closed `danger`); CI is a second icon; unseen is
  a semibold title. Never a row of unlabelled dots.
- **Files.** File name first, directory after it, muted and truncated from the
  start. Added and removed counts right-aligned in `success` and `danger`.
- **Limits.** Name, meter, percent, and when it resets. `usageTone` turns to
  warning at 60% and danger at 85%. Order by scope: session, week, per model.
- **Destructive actions** go through `ConfirmDialog`: the button names the thing
  ("Delete session"), the title asks ("Delete session?"), the body says what is
  lost and what stays. Nothing is deleted on one click.
- **Keyboard.** Anything revealed on hover is revealed on focus too
  (`group-hover:` with `group-focus-within:`). Escape closes the topmost layer
  only; `Dialog` and `Popover` already do this.
- **Touch.** The web receiver uses the same components on a phone. They grow by
  themselves (`pointer-coarse:`): controls to at least 40px, inputs to 16px text.

## Changing it

Add a component when a second place needs it. Put it in `components/ui`, export
it from `index.ts`, give it a story, and add a row above. If the design-system
test stops you, the fix is nearly always the component or token it names; widen
its allow-list only for something that can't be expressed here, such as the
terminal or QR scanner.
