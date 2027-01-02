# Changelog

All notable changes to codec are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and codec uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [3.14.0] - 2027-01-02

Replay: an Argo run played back, from its status, its log or both.

### Added

- **Workflow status** reads a big run as `kubectl get wf` prints it,
  with its step details compressed.
- **Replay** plays an Argo run back: a tab beside Steps in the Log
  viewer for a workflow's log and its status. Every step on one
  timeline, with its wait for a pod, its tries and its failures; play it
  at 10 to 300 times the speed, drag to any moment, or jump to the next
  event or failure. The step's log beside it reads up to that moment.
  - **The graph** above it shows the same moment: each step's state and
    how far along it is, with an open group as a box round its steps.
    Folding, selecting and pointing at a step work in both at once.
  - **Big runs** open to what failed: a loop shows its failed items by
    name, the others one click away, then every item as a cell. A group
    inside a group opens on its own, with the path back above it.
  - **A group's panel** says how many of its steps are done, which was
    the slowest, and lists them: failed first, then running, then slowest.
  - **Critical path** brings out the steps that set how long the run
    took, and lists each one's share of it.
  - **No log needed**: open, drop or paste a run's status by itself, or
    choose **Replay an Argo run…**, which shows the command that gets it.
    Its log can be added before or after.
  - **Only the log?** Replay estimates the run from it: when each step
    first and last logged, and which logged errors. It says what a log
    can't tell, such as results, waits and the graph, and shows them once
    the run's status is added.
  - **A run still going** plays up to its last update, and **Update
    status…** takes a newer one. With several runs loaded, the run's name
    (or `R`) changes between them.
  - **In the Argo view** too: **Workflow** and **Replay** in its header.
    It plays the run from the Log viewer that fits the workflow best, or
    one given there, and each step links to its template.
  - **Motion** shows what happens as it plays: a ring as a step ends, a
    turn as it is tried again, a light along the link to the next. None
    while paused, after a jump or with reduced motion.
  - **By keyboard**: the timeline's steps are one Tab stop with the
    arrow keys from there, and a jump says what happened at that moment.
- The sample has a failed run to replay, with its log:
  `argo/runs/shop-build-x7k2p.json`. **Open in Log viewer** in the
  explorer's menu takes `.json` files too; a run's status opens in
  Replay, with the log of the same name when there is one.
- The **Steps** tab says how many steps a run has: groups don't count,
  and a loop is one step, with its items counted apart.

### Fixed

- JSON on one long line no longer keeps codec busy: a 130 KB workflow
  status that wasn't read after 15 seconds now takes well under one.
- The **Argo view** coloured by a run no longer says that the entrypoint
  and the exit handler didn't run.
- The columns of the **Steps** table line up with their headings, and a
  step's type no longer hides its name.
- Files saved with Windows PowerShell's `>` (UTF-16) open in **Workflow
  status** and in Text & data's diff.
- **Workflow status** says what is wrong with a file it can't use:
  another kind of object, a workflow that hasn't run, one cut off
  partway, or one whose step details the cluster keeps elsewhere. Each
  message says what to do next, with the command where there is one.

### Changed

- The **Argo view** is in Argo's own colour, as its tab is.
- Mermaid 13 draws the diagrams. codec now runs it at its stricter
  security level with images in labels off.
- Dependency updates: Wails v3.3.0-nightly.20261227, other Go modules
  and the frontend packages.

## [3.13.2] - 2026-12-15

A fix to Time → Zones and dependency updates.

### Fixed

- **Time → Zones.** "Now" is current at once: the times and the red
  line are read again as soon as the tab shows, as each minute turns
  and when the window comes back, instead of on a minute timer that
  could leave them up to a minute behind (or longer after the window
  had been in the background).

### Changed

- Dependency updates: the desktop app is built with Wails
  v3.2.0-nightly.20261205; `golang.org/x/net` v0.64.0 (clears a
  govulncheck finding in `idna`) with the other Go module updates,
  and 16 frontend package updates.

## [3.13.1] - 2026-12-07

Two fixes to 3.13.0's scripts inside YAML, found in a real Argo
workflow.

### Fixed

- **Scripts inside YAML.** A long script with blank lines in it no
  longer freezes the editor when it opens the file (the script's lines
  were handed to the shell parser in a way it never finished on).
- **Argo.** A container template's `args:` are coloured as the script
  they are when the command comes from the workflow's
  `templateDefaults` (`command: ["/bin/bash", "-lc"]`), in the editor
  and in the step's template, which now knows that command.

## [3.13.0] - 2026-12-04

Small things from use (decision 107): durations, the Git branch,
scripts inside YAML in their own language, and the Outline's counts
back beside their keys.

### Added

- **Time → Durations**: a length of time written any common way
  (`5400`, `90m`, `1h30m`, `1:30:00`, `PT1H30M`, `2d 4h`, or days,
  hours, minutes and seconds in their own fields) shown in words, in
  every unit from milliseconds to weeks, as a clock, a Go or Kubernetes
  duration, ISO 8601 and a .NET TimeSpan, and when it ends if it
  starts now.
- **Git branch**: in a Git repository, the branch shows under the
  folder name in the Explorer and above an open file; a detached HEAD
  shows its short commit hash. Read from `.git/HEAD` without running
  git (so it works in the container image too), and again whenever
  the window gets the focus, so a switch in a terminal shows up.
- **Scripts inside YAML in their own language**: a GitHub `run:`
  (in the step's `shell:`), a GitLab or Azure `script:`, `bash:` or
  `pwsh:`, Argo's `script.source`, the string after `sh -c`, Compose's
  `command` and healthcheck, Ansible's `shell`, and a ConfigMap's
  `entrypoint.sh` are coloured as shell, PowerShell, Python,
  JavaScript and so on, in the editor, an Argo step's template, a
  pipeline's or Compose's effective configuration and Helm's rendered
  manifests. A `#!` line names the language when nothing else does;
  template expressions keep their colour, and Argo's filled-in and
  run-time marks stay over the script's colours.
- **Docs.** A new screenshot of the GitLab pipeline with the build
  job's script coloured; the sample's build job has a script of a few
  lines to show it.

### Fixed

- **Outline**: a key's count (`{10}`, `[3]`) and other details sit
  right after its name again, not at the far edge of the row, so the
  two read together.

## [3.12.0] - 2026-11-28

The interface redesign, Spectrum, second part (decision 106): the
graphs, the lens views, the logs, the tools and Focus & breaks.
Frontend only; nothing about what codec reads or computes changes.

### Changed

- **New app icon, Spectrum keys.** The YAML-key mark now shows each
  key and value in its own tool colour, on the app icon, the browser
  tab, the desktop app and installer, the docs and the rail. In the
  rail it follows the theme.
- **Graphs in Spectrum.** In Resources, Argo, the pipeline view,
  Compose and the Ansible map, a node is an icon on a tile in its
  colour, its name, and a line under it: the kind, the image, how a
  step went. The selected node's lines stay lit as well as a hovered
  node's, and the graph sits on a faint grid. The legend is a card at
  the top left, with each group's icon, and says what a line means
  too; a graph fits beside or under it. The minimap and the zoom
  buttons are at the bottom right. A run's status takes the place of the icon, so a
  run reads without its colours. In Resources each family of kinds
  has its own icon and colour, and the node names its kind, so the
  legend no longer lists colours.
- **Lens views in Spectrum.** Helm, Kustomize, Resources, Argo, the
  pipeline view, Compose and Ansible show their parts as framed panes
  with a gap between them. The details take the colour of what is
  selected, such as a job's group or a failed step's red, and open
  with its icon and name. A pane's views are tabs at its top, with
  icons and counts. The header has a What-if badge with a Reset button
  beside it, and a button to open the file.
- **Helm and Kustomize.** Helm's values layers are rows in the colour
  their values have in the Values tab. Both list the documents with an
  icon for each kind, and name the one shown above the output.
  Kustomize lists the layers it is built from, in the order they
  apply, with what each one changes (name prefix, namespace, images,
  labels, generators), and its patches.
- **Resources.** Objects are cards with an icon for their kind. The
  inventory shows the kinds as a ring, unpinned image tags, CPU and
  memory requests as bars against the largest, and ports by kind.
- **Pipelines and Ansible.** A pipeline's stages are lanes of job
  cards. Ansible's steps show each task's kind and module, and a
  variable's precedence is a ladder with the definition that wins at
  the top.
- **Tool headers.** Every tool starts with the same header as the
  views: its icon on a tile, its name with a line on what it does, its
  choices (such as sub-tabs) beside the name and its buttons on the
  right. Work tabs run edge to edge under it.
- **Log viewer.** The files are chips in colours of their own. On
  Entries, the log at a glance sits on the tool's colour: the counts,
  a badge per level, jumps to the first error, the top groups and the
  silences, with the chart beside it. Then the search, with the level
  and the folding beside it, and the views as tabs with counts. Rows
  have a level badge, and the entry opens in a pane edged in its
  level's colour. The row of options under the search (around, output,
  times, lines) starts put away; the sliders button shows it.
  Errors and Fields keep the search, since it filters them; Steps,
  Pins and Compare use the room for their own parts, and the files
  row says the log's size, span, errors and warnings.
- **Steps, Fields, Pins and Compare.** Steps start with the run's
  phase, how its steps went and the longest step, then a timeline
  with each step's bar in its phase's colour and why a failed step
  failed under it. Fields is a table of each field's type, how often
  it is filled and how many values it takes, beside the picked
  field's values as bars. Pins shows where the pins sit in the run,
  then a card for each. Compare shows each number of the two runs as
  a pair of bars, the first difference on each side, and the
  differences in a table.
- **Ansible log.** The verdict and a card for each outcome (ok,
  changed, failed, skipped, rescued), its bar split by host; each task
  has a bar for how long it took; the selected task's pane is edged in
  its status's colour, with a card per host and a coloured recap.
- **Smart paste, Base64 and JWT.** Smart paste shows what it detected
  in that tool's colour, what it did, and a button to open it there;
  a text with secrets gets a warning with **Sanitize a copy**. Base64
  shows both sides by size and how much larger or smaller the result
  is. JWT starts with a card for whether the token is valid, its
  algorithm and a timeline from issued to expiry, then the claims with
  what each one means, beside the header and the signature.
- **JSON & YAML.** The input says whether it is valid as a badge. The
  tree shows each value's type as a coloured badge, and a click picks
  a node and shows its path above the tree, to copy. Diff counts what
  was added, removed and changed.
- **Text & data.** Text diff marks the old side red and the new side
  green, and counts the changes as badges; Compare uses the same.
  CSV & TSV shows a card per column with its type, its values as bars
  and how full it is, in the column's colour. Sanitize puts its
  choices on a strip, each kind in its own colour, and lists what it
  found beside the text. Quote shows its targets as chips and the
  layers as boxes inside one another. Case & names and Test data
  follow the same look.
- **Panes.** Paste, clear and copy are icon buttons, the size is a
  badge, and **Send to** is a row of the first few tools under an
  output, the rest in a menu. Options that do not fit a tool's header
  sit on a strip under it.
- **Time.** Timestamp shows the day on a month calendar and the time
  around the world in the zones you keep in Zones, which are now a card
  each. Formats colours each part of a format string (year, month,
  day, hour and so on) the same way in every language, with a key.
  Cron shows its five fields in colours, and a week grid of the hours
  it fires in.
- **Encode & hash.** Hash shows each algorithm as a row in its own
  colour, with a fingerprint of the digest as coloured cells. Password
  colours digits and symbols, shows strength as a gauge, and puts its
  options in their own pane. Checksum, htpasswd, Secrets, URL, Hex and
  UUID take the same look, with their options in the panes.
- **Network.** CIDR shows its facts as cards you can copy, the address
  as a grid of bits (network and host), the subnets as a coloured strip
  and a table, and whether an address is inside as a card. IP shows the
  same bit grid.
- **Commands, Regex, QR code and Colour.** Commands colours each part
  of an explanation by its kind and offers the safer command as a card.
  Regex colours each group the same in the text, a legend and the
  results, and says it runs in linear time. QR code picks error
  correction from four buttons and shows the code on its tool's colour.
  Colour shows a large swatch, the contrast ratio large with its checks,
  the step nearest the colour among its shades, **Copy as CSS** for the
  shades, and harmony colours (the complement, analogous and triad).
- **Focus & breaks.** Focus puts the dial on a dotted pane with the
  round as pills under it, the task in a field, and larger controls
  (Pause with its Space key, + 5 minutes, Skip, Reset);
  beside it the presets as cards, each a small dial of focus against
  break, the lengths in their colours, and the focus sound with its
  volume. Breaks opens with three cards (whether reminders run, with
  Pause 30 min, 1 hour, Until tomorrow and Resume; when to remind; the
  breathing rhythm drawn as one breath), then a card per reminder in
  its own colour (eye cyan, stretch peach, water teal, posture pink),
  the time to the next one on a ring and its settings laid out, with no
  Settings to open. Today shows its three numbers as cards with how
  each grew through the day, the day as a taller strip with a legend
  and a marker for now (cut-short sessions in the warning colour), the
  sessions in a pane of their own, and the breaks taken against the
  breaks due. A break on screen takes its reminder's colour, with a
  title for what to do and the seconds gone and left under its bar.
- **Copy beside the value.** In Timestamp, Hash, JWT (the claims and
  the header) and CIDR's subnets, a value's Copy button sits right
  after it, not at the far end of the row.
- **Docs.** New screenshots of Helm, Kustomize, Resources, Argo, the
  GitHub and GitLab pipelines, Compose, Ansible, JWT, the Log viewer,
  Commands, Sanitize and Focus & breaks, the README's demo and the
  social preview, all in the new look.

### Fixed

- **Log viewer.** **/** and *Go to the search box* work from Steps,
  Pins and Compare too: they go to the entries and put the cursor in
  the search. Pins no longer break when a column has the same name as
  the step. Compare shows no difference in how long a run took when
  one of the logs has no times.
- **Hash.** The note under the fingerprint no longer says that two
  pictures alike mean the digests match; it points to Expected.
- **JSON tree.** The path picked over the tree clears when the input
  changes.
- **Time formats.** Python's `%%` is a percent sign, not a year.
- **Keyboard.** QR code's error correction, the timer presets and the
  breathing rhythm move with the arrow keys, like the other choices,
  and are one stop for Tab.

## [3.11.0] - 2026-11-27

The interface redesign, Spectrum, first part (decision 106): the
colours, the shared parts, the shell, Home and the workspace views.
Frontend only; nothing about what codec reads or computes changes.

### Added

- **Command palette.** Ctrl+Enter (⌘+Enter on macOS) on Smart paste,
  Base64, JSON & YAML or Ansible log opens it on a fresh tab; the foot
  of the palette says so when it applies. Tools show what they do
  under their name, and the foot lists the keys and the number of
  results.
- The rail shows codec's version, and Problems shows how many errors
  and warnings the last workspace check found. The status bar counts
  them in the Problems view too, with the number of files checked.
- **Problems summary.** The Problems view starts with three cards: the
  findings by severity, by kind of check, and the files with the most.
  It says how many YAML files were checked and how long that took.
- **Query.** Beside the results, how they spread over files, and a hint
  when they show something to fix: images that use `latest` or no tag.
  The count says how long the query took.
- **Find in Files.** A hit opened from the results shows **Match N of M** in
  the file's header, with buttons for the previous and next match.
- **Clone.** **Save as…** downloads the clone, named after the new name.
  Nothing is written to the folder.
- **Mermaid.** **PNG** saves the diagram as a picture, drawn in the page
  on the preview's background; nothing is sent anywhere.

### Changed

- **Spectrum colours.** Dark and Light take livelier colours: a slightly
  deeper ground and crisper text in Dark, and in both, tool colours and
  status colours that are more vivid (teal, cyan and lime in Dark; deep
  jewel tones in Light). Dusk, Midnight, Forest, Rosé and Ocean keep
  their muted colours; Paper, Mist and High contrast change only a
  little. Every theme still passes the contrast rules.
- The tab bar is 40 px and the status bar 28 px (were 38 and 26).
- **Icons.** Every icon has the same, slightly firmer stroke, and a
  thing has one icon wherever it shows (rail, tab, view header, palette,
  menu): Explorer is a folder, Open folder an upload arrow, Problems a
  warning triangle, Query braces, New a plus, Clone a copy, Settings
  sliders, Kubernetes a box, Ansible a scroll, Helm a ship's wheel, Log
  viewer a list, JWT a key, Commands a terminal.
- **The codec mark.** The rail shows the new mark, three bars in tool
  colours. The app, browser and installer icons don't change.
- **Spectrum strip.** The eight tool colours run along the top of the
  command palette and Go to file, and along each theme card in
  Settings, in that theme's colours (Dark's and Light's cards were
  still showing their colours from before 3.11.0).
- **Controls.** The selected option of a segmented control, a tool's
  sub-tabs included, is filled with the tool's colour. A chip that is on
  shows a tick. Text fields are as tall as buttons, and their border
  darkens under the pointer. Checkboxes fill with the tool's colour.
  Buttons move down a pixel when pressed. The keyboard focus outline
  takes the tool's colour.
- **Panes and overlays.** A tool's panes have a line in its colour along
  the top, and their titles are no longer in capitals. Menus and
  dropdown lists are rounder, and the item under the pointer is tinted.
  Tooltips are dark on light themes and light on dark ones, with the
  shortcut as text. Toasts start with a small mark in their colour.
- **States.** An empty pane shows its icon on a tile in the tool's
  colour. "Working…" has a dot in front. While you drag a divider, a
  badge shows the first pane's share.
- **Problems.** A finding shows its line and its rule's code together.
  **Why?** and **Turn this rule off** (was **Turn off**) are buttons.
- **Rail.** Each entry's icon sits on a tile in its colour, filled for
  the one that is open, and each group's name has a line after it
  (only the line when the rail is collapsed).
- **Tabs.** The current tab has a line in its colour along the top and
  no longer glows. When the tabs don't fit, **+N** at the end lists the
  ones out of sight (it listed them all). A dragged tab dims, and a
  line shows where it will land. Lens views' and files' tabs take their
  colours too.
- **Status bar.** It starts with the view's icon and name on a block of
  its colour, and Home says that everything runs on this machine. A
  file's path shows beside the path at the cursor, and its errors and
  warnings are always counted. The focus ring takes the colour of
  Focus & breaks, the folder's watch dot comes before its name, and the
  version is quieter.
- **Command palette.** Each result shows its icon on a tile in its
  tool's colour, and the highlighted one takes that colour. The palette,
  Go to file and dialogs are a step lighter and rounder.
- **Narrow windows** (under 1000 px). A file's outline and problems sit
  under the editor. A tool's input goes over its output, and its
  controls move to a second row with a **Beside · Stacked** choice
  (pick Beside to keep them side by side). Compare puts its two sides
  one under the other, the changes above the code, and shows one side
  at a time with a Left · Right switch.
- **Tool colours off.** Tools now take the theme's accent everywhere: tab
  icons, the selected rail entry and palette row, the edges of cards
  and chips. Icon tiles turn grey, as before.
- **Home.** A new layout. At the top, the codec mark and a bigger
  search box, beside a mosaic of tool colours. Then three columns:
  Pinned, Opened lately and Workspace. Opened lately mixes tools and
  the files opened this session, newest first, with how long ago (a
  tool's time is kept with the list of recent tools; times start with
  this version). Workspace shows the open folder, whether it is watched,
  a bar of its files by kind (Kubernetes, Helm, Ansible, Argo, CI,
  Compose), Go to a file, Open another folder and recent folders. Every
  tool is listed by group, one card per tool; small groups get a card
  with a description, Utilities a grid of tiles. Search for a sub-tab
  (Cron, Password…) to open or pin it on its own. The first run shows
  Get started in the same layout. The Compare text card and the
  privacy line are gone: Compare is on the rail and the palette, and
  the status bar says that everything runs on this machine.
- **View headers.** A view's header shows its icon on a filled tile in
  its colour, its name with what is known under it, on a ground washed
  with its colour and dotted towards the right (not with tool colours
  off). The file view's header has the same ground.
- **Explorer.** The folder's icon sits on a tile, its name is no longer
  in capitals, and a file with what-if edits says so in words. Marks
  for what-if edits, warnings and errors are small pills.
- **Problems.** Choose the kind of check with a switch, and filter by
  path or rule. Each file is a row with its kind and its count, and its
  findings are one line each.
- **Settings.** The sections are listed with their icons on tiles in
  their colours, and the page says where settings are kept. Each
  section has a big title, and its settings are in a card. A rule shows
  its code beside its name, and its level is an Off · Info · Warning ·
  Error switch; each group says how many rules are on.
- **Compare.** The two sides are cards, the left one indigo and the
  right one pink, with the swap button between them. The summary counts
  what was added, removed and changed, with a bar. **Ignored paths ·
  N** and **Compare again** are in the header.
- **Query.** Examples to try are chips. Each result is a card with its
  file and line; open it or copy its value.
- **New.** Starters are tiles in the colour of their kind. The form is
  beside the preview, short choices are switches, and the files are
  tabs with their counts. **Save as zip** and **Copy** (the file shown)
  are in the header.
- **Find in Files.** The search options sit in the field, and a bar shows how
  the hits spread over files. The hit you are on is marked.
- **Clone.** The old and new names sit in one row with what was found.
  Renames, suggestions and checks are groups beside the code, each
  rename showing the value before and after. **Copy** and **Save as…**
  are in the header.
- **Markdown preview.** Headings are bold, in the text colour; colour
  stays in code, quotes, table heads and callouts. Quotes, code blocks
  and callouts are rounder, callouts have a border in their colour, and
  a table sits in a rounded frame.
- **Mermaid preview.** A faint grid behind the diagram. Zoom is at the
  bottom right, with the kind of diagram and the zoom level at the
  bottom left; **Copy SVG** is in the header, and the header names the
  kind of diagram. A diagram that doesn't parse says so at the top.
- **Light themes.** Words in a tool's colour on its tinted fill (a badge,
  the outline's document entry) lean towards the text colour in Light,
  Paper, Mist and High contrast, so they are easy to read. Mist's tinted
  grounds are a touch lighter.
- **Docs.** New screenshots of Home, the editor, Problems, Query,
  Compare, New, Clone, Settings and the command palette, and a Spectrum
  section on the design page. The contrast check now covers text on
  every tool colour's tinted grounds, in every theme.

### Fixed

- **Screen readers and colour.** A count in a switch (Problems' kinds of
  check) and New's count per file show an icon for errors or warnings,
  not only a colour, and say what they count. A tab with what-if edits
  says so, and the **+N** list marks the tab that is open. Compare's
  change marks are read as added, removed or changed. New's fields are
  named by their labels and say which one has an error; its files are a
  row of buttons, no longer announced as tabs.

## [3.10.3] - 2026-11-20

Mermaid diagrams, and a Markdown preview with colour. Frontend only;
nothing about what codec reads or computes changes.

### Added

- **Mermaid diagrams.** `.mmd` and `.mermaid` files open on the drawn
  diagram, with a Source / Preview switch as Markdown has: drag, the
  wheel or the keyboard to move and zoom, fit, and Copy as SVG.
  What-if edits redraw it, and it takes the theme's colours. A
  diagram that doesn't parse shows Mermaid's message over the last
  version that did. `` ```mermaid `` blocks in a Markdown preview are
  drawn too. Mermaid is bundled and loaded the first time a diagram
  is shown; the binary grows by about 5 MB.
  - **Safe with untrusted files**: strict security level, which a
    diagram's own `%%{init}%%` can't loosen; labels as plain text; the
    drawing cleaned again, with no event handlers, outside links,
    images or CSS URLs. Nothing is fetched.
- **Callouts in the Markdown preview.** GitHub's alerts (`> [!NOTE]`,
  `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`) show as boxes
  with an icon and a title, in the status colours.

### Changed

- **The Markdown preview has colour.** The first three heading levels
  each have a colour of their own, and the first two are underlined to
  match. List markers are coloured, and quotes have an accent bar and a
  light tint. Inline code and table headers are tinted, alternate rows
  are banded, and a ticked task shows a green box. With **Tool colours**
  off, the headings go back to the text colour.
- CI downloads the Go modules in a step of their own, with retries, so a
  dropped download from the module proxy no longer fails a job.

### Fixed

- **A file tab no longer loops when it becomes active.** Noting it as
  recently opened ran the tab's own effect again, and again, until
  Svelte stopped it with an error (five or more on every load, since
  the workspace view was first written); now it is noted once.

## [3.10.2] - 2026-11-12

The interface refreshed, second part: the views. Safer clearing with
Undo, a file toolbar with one main action, graphs you can use from the
keyboard, lens views that fold and say what failed, a log chart that
keeps the whole log in view, a clearer diff, tools that hand their
output on, themes as swatches, and breaks that behave as a dialog
should. Frontend only.

### Added

- **Undo after a clear.** Clearing a tool (the button or Esc) shows
  "Cleared" with **Undo** for a few seconds, and so do Unpin all in the
  Log viewer, deleting a Helm profile, removing a reminder of your own,
  Clear today, and turning a lint rule off from a finding. What was
  cleared is held in memory only until the note goes.
- **Each view's actions in the palette** while its tab is shown: Helm
  (render again, copy the manifests, compare profiles, query, each
  tab), Kustomize, Kubernetes, Problems, the Log viewer (search box,
  next and previous error, copy the summary, unpin all, each tab) and
  Compare (again, swap sides).

- **Graphs** (Kubernetes, Argo, pipelines, Compose, Ansible):
  - **Keyboard.** Arrow keys move from node to node (or move the view),
    Enter selects, `+` and `-` zoom, `0` fits.
  - **A minimap** in the corner when the graph is bigger than its pane;
    click or drag in it to move.
  - **Stage lanes.** A pipeline with stages draws each stage as a named
    band with its jobs inside.
  - **The view stays** where you put it when a what-if value or a saved
    file changes the same graph.
  - **A fuller legend**: what a dashed node and a dashed line mean in
    this view, and a run's statuses, which now have a glyph each as
    well as a colour.
  - A label that doesn't fit is cut to the node's width, and the node's
    tooltip has the whole of it. The Ansible map outlines the selected
    node, as the others do.
- **Send to.** The arrow beside Copy on a tool's output sends it to
  another tool, which opens with it as its input (JSON & YAML,
  Sanitize, CSV & TSV, the Log viewer, URL, Commands, Time, Network,
  UUID, Colour). Handed over once, in memory.
- **JWT and URL:** a copy button beside every claim, header field, the
  signature, every URL part and every query value. A time claim also
  shows the number as it is written.
- **Log viewer:**
  - **The chart keeps the whole log in view.** A time range you drag
    is drawn as a window over all of it, the rest dimmed; drag again
    for another range, or the × for everything.
  - **A warning or an error is never lost** under a tall bar of info:
    its part of a bar is at least a few pixels. The tallest bar's count
    is shown, the time axis has ticks, and a fatal has a cap so it reads
    apart from an error.
  - **Options** puts the row of level, context, fold, column, chart,
    time and line options away (and says what is set), so the entries
    start higher.
  - Fatal rows have a solid label and a firmer ground; trace lines are
    muted more than debug.
- **Text diff and Compare as text:**
  - A **−** or **+** beside every changed line, so it is not its colour
    alone; a line that changed (not removed and added) has one ground
    on both sides, with the characters that differ in red and green.
  - **Unified** is coloured: added, removed, and each hunk's header.
  - A long run of unchanged lines **opens 20 at each end** at a time,
    or all at once.
  - A long diff has **marks down its right edge** where the changes
    are; click one to go there.
- **Lens views** (Argo, pipelines, Compose, Ansible):
  - The side panel's sections **fold** at their heading, remembered per
    view, and **Problems comes first** when there are any.
  - **What-if** in the header counts the files with edits and has a
    **reset** beside it; the view's file and the reset are in the
    palette.
  - When reading again fails, the view keeps what it showed and says so,
    with **Try again**; a first load that fails has Try again too.
- A file tab shows its shape while the file loads (it was blank).
- **The explorer shows what is known about each file**: a pencil for
  what-if edits in an open tab, and the errors and warnings of the last
  workspace check, summed up each folder.
- **Explorer menus per kind.** A file's menu opens the view of its type
  (render its chart, build its kustomization, pipeline, Compose,
  Ansible, Argo), queries or clones it and copies its path; folders
  have a menu too (render the chart, build the kustomization, the
  Kubernetes resources below, copy the path).

### Changed

- **The file toolbar has one main action**, the view of the file's
  type, as a button; Open in your editor and the outline switch stay,
  and everything else (compare, query, clone, Kubernetes resources,
  neat copy, reveal, copy path) is under **…** with its name, where
  there were up to nine unlabelled icons.
- **Settings:**
  - **Themes are a grid of swatches**, each drawn in its own colours,
    in place of a menu of names; arrow keys move through them.
  - The list of sections **marks the one in view** as you scroll.
  - A **Wellness** section holds the sounds and notifications; the
    Focus and Breaks tabs link to it instead of each carrying a copy.
- **Breaks:**
  - A full-window break **takes the focus and keeps it**: Tab stays
    inside it, and focus goes back where it was when the break ends.
  - Under reduced motion, looping animations run once and stop (they
    used to loop at full speed).
  - In a corner card the breathing guide's words stay readable, and
    screen readers hear a break's name once, not its countdown every
    second.
  - Today's "now" mark moves with the clock.
- **Regex and Commands** use the same page frame as the other tools:
  their own colour, and Regex gets the input-over-output button.
- One wording, **Try a sample**, on every tool's empty state; Clear is
  the eraser everywhere.
- How digests and UUIDs are written, and the text diff's layout and
  ignore switches, are remembered.
- The Helm view and Workspace problems use the same header as the other
  views; Helm says **What-if** as they do.
- **Esc clears a tool only from its main input** or from outside any
  field. Typed in another field (a key, an option, "Leave out") it used
  to wipe the whole tool.
- **A full-window break needs Esc twice** to skip, so a reflex key
  press doesn't throw it away.
- **README and docs.** The README is shorter and in tables (features,
  install, documentation), with a section on privacy. The docs have a
  first look around in Getting started, "What every view shares" (the
  header, the side panel, panes, graphs) in Workspace, an interface
  section in Troubleshooting, and each guide says what changed in its
  view.

### Fixed

- **Fields in two open tabs of one kind no longer share an id**, so a
  label always points at its own field (Helm's profile name, Argo and
  pipeline parameters, Compose variables, starters, Compare's ignore
  list, the Log viewer's suggestions).
- **Screen readers:** the Log viewer's search box says which suggestion
  the arrows are on; "file changed on disk", "file deleted" and a Helm
  render error are announced; Go to file says what it is picking a file
  for.
- The UUID options and the sound panel fit a narrow pane.

## [3.10.1] - 2026-11-12

The interface refreshed, first part: colour in every theme, one look
for the parts every view shares, panes you can size, and a shell built
around the tools you use. Frontend only; nothing about what codec reads
or computes changes.

### Added

- **Pinned tools.** Pin a tool, or one sub-tab such as Cron, from its
  menu on the rail (right-click, or Shift+F10) or its star on Home: it
  goes to the top of the rail and of Home.
- **Home finds tools.** A search box filters the tools by name, what
  they do or a keyword; the tools opened last are listed under the
  pinned ones.
- **Tabs.** When they don't fit, a menu at the end lists them all, the
  wheel scrolls the bar and the current tab stays in view. Drag a tab
  to move it. Right-click for Close, Close the others, Close tabs to
  the right and Close all. <kbd>Alt</kbd>+<kbd>]</kbd> and
  <kbd>Alt</kbd>+<kbd>[</kbd> go to the next and previous tab,
  <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>W</kbd> closes the current one.
- **Palette.** The commands run last come first while nothing is
  typed, and every setting has an entry ("Settings: Theme") that opens
  the page on its row.

### Changed

- **Colour in every theme.** Dark and Light now show each tool and
  action in its own colour, as Dusk does, with quieter fills; Light has
  its own set, dark enough for white. One more colour, orchid, so no
  two tools in a group of the rail share one. **Settings → Tool
  colours** (and "Toggle tool colours" in the palette) turns them off
  in any theme.
- **Interface size → Large** makes the text a step bigger, not only the
  controls.
- Numbers keep one width, so counts, times and sizes don't shift as
  they change; buttons and panels are a little rounder; a search match
  is the same colour in the editor, log rows, Find in Files and the
  source peek.
- **Panes you can size.** Drag the line between two panes, or focus
  it and use the arrow keys (Shift for bigger steps, Home and End for
  the limits); a double click or Enter puts it back. Sizes are
  remembered. New: the side, main and detail panes of the Argo,
  pipeline, Compose and Ansible views (one size for all four), Helm's
  options panel and its list of documents, the change list and the two
  sides of Compare by structure, and the Log viewer's Source drawer.
  Side panels keep their width when the window changes. Every tool
  with an input and an output has a button at the end of its toolbar
  to put the **input over the output** instead of beside it,
  remembered per tool, with its own size. A grip in the middle of each
  divider shows where to drag.
- **Rail.** Settings, Keyboard shortcuts and Collapse are three icons in
  a row at the bottom, so the list of tools has the room; where the
  list scrolls on, its last row fades out.
- The status bar's explanations are in the interface font, not the code
  font.
- **One look for the parts every view shares.** Text fields, text
  areas and menus have the same frame everywhere and show a ring as
  well as a border colour when focused. A failure is an icon, the
  reason and, where there is one, **Try again** (Kubernetes, Kustomize,
  the file tree, workspace problems, Clone), not a bare red line.
  Presets and toggles (cron days and months, regex flags, password and
  test-data presets) are one kind of chip. The Argo, pipeline, Compose,
  Ansible, Kubernetes, Kustomize and Clone views share one header, and
  say **What-if** the same way. "Working…" in a pane's header replaces
  the spinners.

### Fixed

- **Helm:** the release's Name, Namespace and Kubernetes fields no
  longer run past the side panel.
- **Graphs** (Argo, pipelines, Compose, Ansible, Kubernetes): the node
  whose details are showing has a firm outline; the graph fits again
  when its pane or the window changes size, or its tab is first shown,
  unless you have moved it; a graph too wide to fit starts at a size
  you can read; arrowheads no longer depend on another open graph.
- **Editor:** fold arrows sit on their line, not below its number.
- **Log viewer:** an error row keeps its tint under the pointer; a
  click on the chart no longer filters to one bucket (drag for a
  range).
- **Wellness:** − and + land on the step (1, 5, 10, not 1, 6, 11).
- Borders and muted text in pipelines, Ansible, tables and Time zones
  used a colour that did not exist and fell back to the text colour.
- **Settings:** the theme's description names Mist.

## [3.10.0] - 2026-11-08

Commands explained, built and found by what you want to do, for git,
kubectl, helm, docker and Linux; text quoted for where it goes and
sanitized before it is shared; breaks that rest outside your hours,
fourteen sounds and focus sounds; five new themes.

### Added

- **Commands** (Utilities): type or paste a command line and every part
  of it is explained — subcommand, flags and their values, arguments,
  pipes and redirections — with risky parts marked and a safer way; a
  Build form shows the same command and changing either side changes
  the other. Values from the open folder (namespaces, resources,
  labels, charts) are offered; Copy for PowerShell, in the toolbar's …
  menu, quotes it that way.
- **Cheat sheet** (Commands): find a command by what you want to do,
  in your own words ("undo my last commit"). Recipes, commands and
  flags are ranked, each with what matched — the word, a synonym or a
  typo fixed; with nothing asked, recipes by tool. A click anywhere on
  one puts it on the line, explained beside the sheet, with its values
  to fill in marked (Tab moves between them); its … menu opens it in
  Build. Commands are coloured by part: tool, subcommand, flags,
  quoted values. Esc clears the line (in the search box, the search).
  Browsing goes by area (Git, Kubernetes, Containers, Linux), each
  folding, Linux folded at first and its 37 tools under six kinds
  (files and folders, text, archives, permissions, processes and
  services, network); the Tool menu offers an area or a kind as well
  as a tool, as does `codec how -t`; Build's start screen is grouped
  the same way.
- **git** in Commands: 32 commands — status, add, commit, diff, log,
  show, branch, switch, checkout, merge, rebase, cherry-pick, revert,
  reset, restore, stash, tag, fetch, pull, push, remote, clean, bisect,
  reflog, blame, worktree, config, grep, init, clone, rm, mv — with
  their flags checked against git 2.55, the risky ones marked, and 62
  recipes.
- **kubectl** in Commands: get, describe, logs, exec, apply, diff,
  create (namespace, secret generic, tls and docker-registry, configmap,
  deployment, job), run, delete, edit, rollout, scale, port-forward, cp,
  top, config, explain, events, label, annotate, patch, auth can-i and
  whoami, debug, drain, cordon, wait, api-resources — checked against
  kubectl 1.36, with 63 recipes. A flag value written as a kind
  (`-o jsonpath=…`) is explained, and the form offers the formats in a
  text box rather than a fixed list.
- **docker, compose and helm** in Commands: docker's run, exec, ps,
  logs, build, images, pull, push, tag, login, stop, rm, rmi, inspect,
  cp, stats, save and load, with image, container, network, volume,
  system, builder, buildx, context and compose (up, down, ps, logs,
  exec, run, build, restart, config, watch…) — checked against Docker
  29.9 and Compose 5.6, with 46 recipes; helm's install, upgrade,
  template, lint, list, status, history, rollback, uninstall, get, show,
  repo, search, dependency, pull, push, package, create and test, with
  27 recipes. helm wasn't installed to check its flags against.
- **Linux commands** in Commands: ls, find, grep, sed, awk, sort, uniq,
  wc, head, tail, cut, tr, tar, gzip, ln, cp, mv, rm, chmod, chown, du,
  df, free, ps, kill, top, ss, lsof, curl, wget, ssh, scp, rsync,
  openssl, jq, systemctl and journalctl — checked against their help on
  Ubuntu — with 119 recipes, some of them pipelines (`sort | uniq -c |
  sort -rn`). `find -exec … \;` and `jq --arg name value` are read with
  their whole value, `sed -i.bak` with its suffix, and the form writes
  find's folder first and its actions (`-exec`, `-delete`) last, so a
  test added later still limits what they act on.
- **Commands elsewhere**: Smart paste recognises a command line codec
  knows and explains it, with Open in Commands; `codec explain "<line>"`
  explains one in the terminal, and `codec how <what you want to do>`
  searches the cheat sheet (both with `--json`).
- **Quote** (Text & data): a value written so a target reads it back
  exactly — bash, sh, PowerShell, cmd, JSON, YAML, .env, Helm `--set`,
  Makefile, Dockerfile, SQL, regular expressions, Go, XML, HTML — every
  way it can be, with why and the traps (YAML's `no`, `--env-file`
  keeping quotes); Read back goes the other way, and Layers quotes
  through a command inside a command (`sh -c` in `kubectl exec` in
  `ssh`). `codec quote` on the command line.
- **Sanitize** (Text & data): secrets, emails, IP addresses, host names,
  UUIDs, Azure resource names, user names in paths and words of your
  own taken out of a text before you share it, each value the same
  stand-in throughout (192.0.2.1, user-1@example.com) or masked, with a
  list of what was found to keep any of it. The Log viewer's export can
  sanitize the file; Smart paste offers it when it sees secrets;
  `codec sanitize` on the command line.

### Changed

- **Themes**: Paper (warm, low-glare light), Mist (light dimmed to soft
  grey, for long days), Forest (green-grey), Rosé (pink-violet), Ocean
  (blue-teal on deep blue) and High contrast (every text at least 7:1,
  and each tool in its own bright colour on the rail and tabs), each
  through the contrast check. Settings
  → Theme is a menu with a swatch for each; System has a light choice as
  well as a dark one; the palette has "Theme: …" for each.
- **Sounds**: fourteen chimes (singing bowl, gong, marimba, kalimba, soft
  piano, music box, wind chimes, water drop, tick among the new ones),
  a sound per moment (break and focus start and end, a break's last
  seconds) each with Play, packs that set them together (Calm, Nature,
  Studio, Minimal, Silent), and a focus sound under focus sessions
  (brown, pink and white noise, rain, ocean, fan) with its own volume
  and fades. Your old chime is kept for the moments it rang.
- **Breaks rest outside active hours**: no countdown runs outside them,
  and the status says when breaks resume ("Monday at 09:00"); a reminder
  due after the hours end waits, and each reminder starts a fresh
  interval when the hours begin or codec opens later in them. A break on
  screen finishes, a snooze past the end is dropped, focus sessions are
  untouched; hours may cross midnight.

### Fixed

- **Commands**: the Build form wrote every flag after the last
  subcommand and dropped the tool's own (`git -C repo log` lost `-C`).
  Each flag is now written back where it belongs, and the form lists
  the ones that go before a subcommand, marked so
  (`docker compose -f a.yml up`).
- Files in subfolders now open when the folder sits in a virtualised
  `%LOCALAPPDATA%` (the sample, opened from a Claude desktop terminal or
  its tests): reads failed with "too many levels of symbolic links", or
  a subfolder created after opening said "not found" until a restart,
  although the explorer listed the files.

## [3.9.0] - 2026-11-06

From a log line to the code that wrote it, and the Log viewer reads
the logs of pipelines, builds and platforms: their steps, errors and
fields. Code in some 40 languages is coloured where codec shows it.

### Added

- **From a log line to the source** (Log viewer): file and line
  references in an entry — stack frames of Go, Java, Kotlin, Python,
  .NET, Node and Rust, tsc, eslint, MSBuild, Terraform, Helm and
  Ansible — are links. A click opens the Source drawer under the
  entry: the open folder's files that fit (matched by their trailing
  folders, so build and agent paths work), marked exact, strong or
  possible, with a read-only peek at the line; Open in Files goes to
  the Files view.
- **Find in workspace** (Log viewer): select text in an entry and
  search the open folder for it; the matches open in the Source drawer
  with the hit marked. Logs and build and dependency folders are left
  out.
- **Find source** (Log viewer): a button on each entry looks for where
  its message was written. The values in the message are skipped, its
  fixed parts searched, and each hit rated by what is around it (a
  string, a logging call, a placeholder, other parts of the message,
  the entry's field names; tests and docs count less). A wrapped error
  (`a: b: c`) is searched layer by layer and shown as a chain.
- **Pipeline logs** (Log viewer): Azure DevOps, GitHub Actions, GitLab
  CI and Jenkins logs are read in their steps (tasks, groups, sections,
  stages), timed in the Steps tab with each step's first error and in
  the chart's lanes. `##[error]`, `##[warning]`, `::error file=,line=::`
  and `##vso[task.logissue]` set the level and link the location; the
  tools' own lines fold as output. GitHub's log archive zip opens with a
  step per file.
- Maven's `Cart.java:[42,7]` is a link to the source too.
- **Build and infrastructure logs** (Log viewer): Docker BuildKit's
  steps and their times; Terraform and OpenTofu's boxed errors as one
  entry, and their JSON logs; Maven modules and Gradle tasks as steps,
  with their failures; npm, yarn and pnpm errors; dotnet, MSBuild, tsc,
  gcc and javac errors and warnings; go test (also `-json`) and pytest
  failures as entries with their output.
- **Platform logs** (Log viewer): Nginx, Apache and ingress-nginx access
  logs and Envoy and Istio's, read into fields (`status`, `latency`,
  `path`, `method`, `upstream`…, `status>=500` an error); syslog (RFC
  5424 and 3164) and `journalctl -o json`; `kubectl get events` as a
  table or JSON; the Kubernetes audit log.
- Smart paste offers every one of these logs to the Log viewer, and
  says how many steps it found.
- **Code colours**: Go, Java, Kotlin, C#, JavaScript and TypeScript,
  Python, Rust, SQL, Terraform and some 30 more languages are coloured
  in the Files view, Markdown code blocks and the Log viewer's source
  peek; each language loads the first time a file needs it, and code
  folds by indentation. Function and other defined names have a colour
  of their own in every theme.

## [3.8.1] - 2026-11-03

Icons like VS Code's: every kind of file and folder in the explorer
gets its own, and the top tabs take their tool's colour.

### Added

- **File and folder icons** from the
  [Material Icon Theme](https://github.com/material-extensions/vscode-material-icon-theme)
  (MIT), as in VS Code: files by name (`Dockerfile`, `go.mod`,
  `package.json`, `.gitignore`…) or extension, folders by name
  (`.github`, `src`, `docs`, `k8s`…) with an open icon when expanded, in
  the explorer, tabs, Quick Open, Find in Files and everywhere else a
  file is listed. Detected YAML types keep their own icons. Bundled,
  never fetched; only the icons in view are loaded.
- **Settings → File icons**: Material (the default) or Simple, the
  quieter icons from before.

### Changed

- The top tabs show their tool's colour, as the sidebar does: the icon
  tinted and the selected tab's bar in the tool's hue (in Dusk and
  Midnight; Dark and Light stay neutral, as on the sidebar).
- File icons grow with the Interface size, as the other icons do.

## [3.8.0] - 2026-11-01

Things that make something: file checksums checked against what a
download page lists, UUIDs of every common version, passwords and
passphrases with their strength, made-up test data and lorem ipsum, QR
codes made and read, and colours with WCAG contrast. Nothing generated
is stored.

### Added

- **Checksum**, a new tab in Encode & hash: files dropped, chosen or
  picked from the open folder are hashed with every algorithm in one
  pass, as a stream, any size, and checked against an expected value
  (hex or base64) or a checksums file (sha256sum or BSD lines), with
  the files it names checked in the open folder on request.
  `codec checksum` prints sha256sum lines, `--expect` and `--check`.
- **UUID** gets its own tab: versions 4, 7 (time-ordered), 5 and 3 (from
  a namespace and name), up to 1000 at a time in five spellings, and a
  UUID read for its version, variant and time. `codec uuid` gains
  `--version`, `--ns`, `--name` and `codec uuid parse`.

- **Password**, a new tab in Encode & hash: passwords by the rules a site
  asks for (length, kinds of character with a minimum each, characters
  to leave out, no look-alikes) or passphrases of random words from the
  EFF large word list, with presets, the strength in bits counted for
  the rules and how long guessing would take, and Hide for screen
  sharing; shown once, never stored. `codec secret password` and
  `codec secret passphrase`.

- **Test data**, a new tab in Text & data: rows of made-up data from
  columns you pick (names, emails, IPs, dates, numbers, choices…, with a
  share left blank) as JSON, NDJSON, CSV, YAML or SQL INSERT, and lorem
  ipsum; a seed repeats a run. Emails, IPs and phones use reserved
  ranges. `codec fake rows` and `codec fake lorem`.

- **QR code**, a new Utilities tool: make a code for text or a link, a
  Wi-Fi login or an authenticator (TOTP) setup, at any error-correction
  level, saved as PNG or SVG; read one from a dropped, pasted or chosen
  image (any format the browser shows, light on dark too), with its
  parts explained. `codec qr` draws a code in the terminal or saves it;
  `codec qr read` reads one. Uses boombuler/barcode and gozxing (MIT).

- **Colour**, a new Utilities tool: a colour written any common way
  (hex, rgb, hsl, hsv, oklch or a CSS name, or picked) in every format
  with its name or the nearest one; WCAG 2 contrast against a background
  with AA and AAA for text, large text and icons; a 50–950 scale of
  shades in OKLCH. All in the browser.

- Smart paste (and `codec auto`) recognises a UUID or ULID, read for
  its version and time with a button to open the UUID tab, and a hex
  colour, with a button to open Colour. The UUID tab and
  `codec uuid parse` read ULIDs too.

### Changed

- Time zones' working hours use brighter colours that stay apart in
  every theme (teal for 9–17, peach for the edges of the day, lime when
  everyone is at work), and pointing at an hour boxes that moment in
  every zone and spells out each zone's time.
- Copy buttons sit right after their value in Colour and in Encode &
  hash (Password, Secrets, UUID, Hash, Checksum).
- The Secrets & UUID tab is now Secrets (secrets and placeholder commit
  SHAs); UUIDs moved to the UUID tab.

## [3.7.0] - 2026-10-31

Structured data from anywhere: JSON & YAML with seven views of one
document (format JSONC and JSON5, a tree with paths, conversion, a diff
by path, flattened paths, an inferred schema, jq), CSV and TSV as a
table, and work tabs in Smart paste, Base64, Compare, JSON & YAML and
the Ansible log, so several pastes, documents or logs stay open at once.

### Added

- `codec json` reads JSONC and JSON5 as well as JSON (pretty and min
  write them as JSON; `--sort` sorts keys) and gains `yaml`,
  `from-yaml`, `flatten`, `unflatten`, `diff` (by path, exit code 2 when
  different), `schema` (inferred from samples or JSON Lines), `query`
  (jq) and `stats` (counts in large files, read as a stream). The
  JSON & YAML tool in the app follows.
- JSON becomes **JSON & YAML**, with tabs that share one pasted
  document: Format (pretty, minify or validate, with sorted keys;
  JSONC and JSON5 read and written as JSON), Tree (fold, search, copy
  any value's path; counts instead for documents over 2 MB), Convert
  (JSON ⇄ YAML), Diff (two documents by path), Paths (flatten and back),
  Schema (inferred from samples or JSON Lines) and Query (jq). Tool
  outputs everywhere gain the find bar and JSON colouring.
- **CSV & TSV**, a new tab in Text & data: delimited text as a table,
  the delimiter and header row guessed (or chosen), quoted fields with
  line breaks read; sort by a column, filter rows, see each column's
  type and how many values are filled, empty and distinct. Convert to
  JSON (typed by column, or all text), JSON Lines, YAML, a Markdown
  table, CSV or TSV, and a JSON array of objects back to CSV. On the
  command line: `codec csv info`, `codec csv to` and
  `codec csv from-json`.
- Smart paste (and `codec auto`) recognises JSONC and JSON5, written as
  JSON with a button to open JSON & YAML, and CSV or TSV, described
  column by column with a button to open CSV & TSV.

- Tabs in Smart paste, Base64 and Compare, like the Log viewer's: keep
  several pastes or comparisons open at once, each with its own input,
  options and result. New with + or Alt+T, close with ×, a middle click
  or Alt+W (closing pasted text offers Undo), move with the arrow keys,
  rename with a double click. Tabs name themselves after what they hold
  (JWT, Encode 1, values.yaml ↔ values-prod.yaml, Pasted 1). Comparing
  from the Explorer, a Helm view or Home uses the current Compare tab
  when it is empty, otherwise a new one. The Log viewer uses the same
  tabs and gains Alt+T and Alt+W.
- The Ansible log tool has the same tabs: several logs open at once,
  each named after its file or playbook and red when it has failures;
  the playbook map colours from the current tab's log.
- JSON & YAML has tabs too: several documents open at once, each with
  its own inputs (Diff's sides, the Query filter…) and the view it was
  left on; Kubernetes-shaped documents name their tab (Deployment/api).
- A new tab takes the lowest free number: close Paste 1 of three and
  the next is Paste 1 again, not Paste 4 (every tool with tabs); a
  pasted log in the Log viewer no longer repeats a number in use.

## [3.6.0] - 2026-10-31

Wellness, a new sidebar section: a focus timer with presets or your own
lengths, today's sessions on a timeline, and break reminders for eyes,
stretches, water and posture with guided breathing and stretch
animations, calm chimes and system notifications, from any tool. Also
an opt-in update check, and find in tool inputs.

### Added

- Find in a tool's input as well as its output (the search button, or
  Ctrl+F over or in the input), in Smart paste, JSON, Base64 and every
  tool with an input pane; typing keeps your place while the matches
  follow. Smart paste's input is coloured as JSON when it holds JSON.

- Update check: Settings → General → "Check for updates" (off by
  default) asks GitHub once a day for codec's latest release; a newer
  one shows in the status bar with a link to its page (dismiss it until
  the next release) and in the desktop app's tray menu. "Check now" asks
  once either way, and `codec version --check` does the same on the
  command line. It sends nothing about you or your files.

- Wellness, a new sidebar section, with **Focus & breaks**. The Focus
  tab is a focus timer on a large ring: Classic 25/5, Deep work 50/10,
  Flow 90/20 or your own lengths and rounds, a long break after the
  last round, start, pause, +5 minutes, skip and reset (Space starts
  and pauses), "What are you working on?" beside the clock, and a calm
  chime (five to choose from, with volume and mute) when a phase ends.
  It keeps running in any tab and after a reload; if the laptop slept
  through the end, it offers a fresh start rather than a late alarm.
  The Today tab shows today's sessions, minutes focused and breaks on a
  timeline of the day, kept only until midnight.
- Break reminders, in Focus & breaks → Breaks: an eye break (20-20-20),
  stretches, water, posture, each with its own picture, and your own, each switched on separately
  with its own interval, length, message and sound, shown as a
  full-window break, a card in the corner or a toast. Breaks can guide
  you: a breathing circle (calm 4-6, box 4-4-4-4 or 4-7-8), rings for
  looking into the distance, a drawn figure doing five stretches, a
  glass filling with water, or a figure sitting up at a desk with three
  posture checks.
  Snooze 5 minutes, skip (Esc), take a break now, or pause reminders for
  30 minutes, an hour or until tomorrow. They wait for a focus session
  to end if you like, never interrupt a focus break, can keep to active
  hours, and a break taken covers shorter ones that came due. They run
  whichever tool is open; one due while the laptop slept is skipped.
  With codec open in several tabs or windows, they keep your choices in
  step and one of them reminds, so each reminder comes once. "Last
  chime", under Sound and in the status-bar popover, says what rang.
- Wellness from anywhere: a status-bar widget (a small ring and the time
  left, or when the next reminder is due, with controls in a popover),
  the time left in the window title, palette commands (start or pause
  focus, skip, add 5 minutes, take a break now, pause and resume
  reminders), tray menu entries in the desktop app, and an optional
  system notification when codec is in the background. A docs page,
  Focus and breaks.

## [3.5.0] - 2026-10-31

Comfort: bigger icons and controls with an Interface size setting, and
two soft, colourful dark themes, Dusk and Midnight, where each tool and
each kind of action has its own colour. Dark and Light look as before.

### Added

- Interface size in Settings → General and the palette: Compact,
  Comfortable or Large. Comfortable is the new default, with bigger
  icons (16 and 18 px instead of 14 and 16) and taller buttons and rail
  entries; Compact keeps the old sizes.

- Dusk, a third theme beside Dark and Light (Settings → General, and
  "Use the Dusk theme" in the palette): soft and colourful, for long
  days. A muted blue-violet ground, off-white text at about 10:1 rather
  than Dark's 16:1, pastel colours of one lightness; each tool's icon,
  header, main button and selected tab (a soft pill) in its own colour,
  a soft glow on the selected sidebar entry, a thin coloured line on
  result cards, and Copy, Clear, Open, Run and other actions in their
  own colours. Dark and Light are unchanged.
- Midnight, a fourth theme: Dusk's colours for icons, buttons, tabs and
  text on a deep navy background ("Use the Midnight theme" in the
  palette). With System, "When the system is dark" picks Dark, Dusk or
  Midnight.

### Fixed

- Settings: a setting's description no longer shrinks to one word a
  line when the page is narrow (beside the explorer); the control moves
  below it instead.

### Changed

- Copy in output panes and Clear in input panes show a word beside the
  icon, so they are easier to find and to hit.

## [3.4.0] - 2026-10-31

Network and text tools under Utilities: CIDR ranges and overlaps, IP
addresses, a URL builder, curl ⇄ fetch and HTTP status codes; a text
diff and a name in every case with the Kubernetes, Helm and env-var
rules; time zones with a working-hours overlap and date formats for
every language; placeholder commit SHAs; and smart paste for all of
them.

### Added

- Secrets & UUID makes placeholder git commit ids: Commit SHA gives
  random lowercase hex in the shape of a commit id, 40 characters, the
  7-character short form, or 64 for SHA-256 repositories; also
  `codec sha` (`--short`, `--sha256`, `-n`).
- Network tool, under Utilities: **CIDR** shows a range in detail (IPv4
  and IPv6: network, broadcast, hosts, mask, wildcard, the kind of
  range), splits it into subnets and checks an address; **Overlaps**
  marks the ranges of a list that share addresses, with their # names;
  **IP** shows an address as integer, hex and binary, IPv6 expanded,
  and its reverse-DNS name; **URL builder** takes a URL apart into
  fields and a query table to edit, and puts it back together; **HTTP**
  turns a curl command (browser "Copy as cURL" included) into fetch and
  a fetch call into curl, saying in a note what can't be carried over,
  and explains status codes with their usual cause and whether to
  retry. On the command line: `codec cidr` (`--split`, `--contains`,
  several ranges for overlaps), `codec ip`, `codec url build` (`--set`,
  `--add`, `--del`), `codec curl` (`--from-fetch`) and
  `codec http status`.
- Text & data tool, under Utilities: **Text diff** compares two pasted
  or dropped texts, side by side with the changed words marked or as a
  unified patch, ignoring whitespace or case if asked; **Case & names**
  writes a name in every case (camel, Pascal, snake, kebab, CONSTANT and
  more, acronyms kept) and checks it against the Kubernetes name and
  label rules, an environment-variable name and a Helm release name,
  offering a name that passes. On the command line: `codec case`
  (`--to`, `--check`).
- Time tool: **Zones** shows a time in several zones at once (DST, a
  day ahead or behind, the next clock change) with a strip of working
  hours that marks when everyone is at work; **Formats** writes one
  moment in RFC 3339, RFC 2822, ISO week and ordinal dates, the HTTP
  date and Unix s/ms/µs/ns, and gives the format string for common
  shapes in Go, Java, Python, .NET and JavaScript. On the command line:
  `codec time --in` and `codec time --formats`.
- Smart paste recognises a CIDR range, an IP address and a curl
  command, shows what it found and opens it in the Network tool (a bare
  number is never taken for an address). `codec auto` now does what
  smart paste does for every utility kind (timestamps, URL encoding,
  cron, logs, ranges, addresses, curl), naming the command that does
  more.
- Compare and Text diff: next and previous change (arrows, or Alt+↓ and
  Alt+↑ in the diff).

### Fixed

- `scripts/dev.sh` and `scripts/desktop.sh` no longer empty
  `frontend/node_modules` when `npm ci` fails (a registry that can't be
  reached): they reinstall only when `package-lock.json`'s content
  changes, not its timestamp, and put the old packages back if the
  install fails.

## [3.3.0] - 2026-10-31

Markdown preview: READMEs and docs in a repository read rendered, as on
GitHub, with links between files and the repository's own images, and
nothing in a file able to run. Also find in tool outputs, and Base64
decode pretty-prints JSON, as it said it did.

### Added

- Find in the output of the encode and decode tools (Smart paste, JSON,
  Base64 and the others): a Find button or Ctrl+F over the output; every
  match is marked, with a count and Enter for the next, Shift+Enter for
  the previous.
- Markdown preview: a Source / Preview switch on `.md` files (also in the
  palette) shows them rendered, GitHub-flavoured with tables, task lists
  and strikethrough, in both themes. It renders the editor's text, so
  what-if edits show. The file is treated as untrusted: raw HTML shows as
  text, nothing in it can run. A link to another file opens it in a
  codec tab (with its #heading when that file shows its preview), a
  folder link shows it in the explorer, web links open in the browser
  (the system browser in the desktop app). Images in the folder show;
  remote images stay blocked until "Load images", since loading them
  tells another server the file was opened. YAML, JSON and shell code
  blocks are coloured as in the editor. Settings → General → Open
  Markdown as picks Source or Preview for new tabs.

### Fixed

- Base64 decode pretty-prints decoded JSON, as its description and smart
  paste always did; a Pretty JSON toggle (on by default) shows the exact
  bytes when off.

## [3.2.0] - 2026-10-24

Argo workflows in the Log viewer: a run read step by step, beside its
status from `argo get` (the whole step tree, steps that never logged,
why a step failed), lanes over time, and a log followed as it grows.
The Argo view colours a workflow's graph by the run.

### Added

- Log viewer: an Argo run is read step by step. Steps come from the
  `argo_step_name` field, the pod's other entries or its name; the list
  shows the step in place of the pod, `step:` filters by it, and a Steps
  tab lists each step with when it ran, how long it took, its entries,
  errors and warnings. Argo's executor lines fold with the output.
- Log viewer: Workflow status… adds a run's status (`argo get -o
  yaml|json` or `kubectl get wf`, opened or pasted) beside its log. The
  Steps tab then shows the whole step tree with each node's phase,
  times and exit code, steps that never logged too, and why a failed
  step failed: Argo's message and its first logged error. Pods are
  matched to the log by name, so a retry's attempts each show their own.
  The tree folds, with the parts that failed or still run open; running
  steps show a striped bar to the end of the log.
- Log viewer: Follow reads a log file from the open folder again as it
  grows (`argo logs --follow > run.log`), keeping the search, view and
  pins and staying at the end; it checks every second, at any size.
- Log viewer: lanes, a second chart over time with a lane per source
  (per step in an Argo run): when each logged and where its warnings
  and errors fall; a cell goes to its entry.
- Argo view: a workflow's graph is coloured by a run whose status a Log
  viewer tab holds: each step's result and duration, Argo's message in
  its details, and Open its log.

## [3.1.1] - 2026-10-24

Fixes from a review and stabilisation pass: static checks, fuzz tests
of every parser and a review of the server and the Log viewer. CI now
also runs the race detector, staticcheck and govulncheck.

### Fixed

- Hovering over some unfinished lists in a CI pipeline file failed.
- Format YAML no longer hands back text that doesn't read as YAML (a
  map used as a key: it now says it can't), fails on a file of only
  comments, or drops an empty document only when run a second time.
- A neat copy of an object whose metadata had only a comment left after
  the server fields came out as invalid YAML; the comment now stays on
  the `metadata: {}` line.
- A problem could be underlined from the wrong place in files with
  stacked tags or templates inside a value over several lines.
- Log viewer: a log codec had let go of (idle for an hour, or codec
  restarted) was sent again once for every page being fetched at that
  moment, holding several copies of a big log; it is now sent once.
- Log viewer: going to an entry inside a fold of one source's output
  could fail when lines from many other sources crossed the fold.
- Log viewer: a click on a mark beside the scrollbar went to wherever
  in its stretch of the list the click fell, often far from the error;
  it now goes to the entry the mark stands for and selects it. The box
  showing where you are now lines up with the marks.
- Log viewer: selecting an entry (which opens it beside the list) or
  closing it threw the list back to the top; it keeps its place, and a
  jump far down the list lands on the entry, not a few rows off.

### Security

- Releases are built with the newest Go patch release. They were built
  with whatever Go the build machine had, which could lag behind its
  security fixes (2.4.1 was built with Go 1.27.1, for one).

## [3.1.0] - 2026-10-23

A Log viewer: structured logs of any common format read into one
shape, to filter, chart and read, several logs at once, and two runs of
a job compared. Built for what `argo logs`, `kubectl logs` and
pipelines print; the log is held in codec's memory only, never written
to disk.

### Added

- Log viewer (Tools → Log viewer), with no settings: ECS and other JSON
  (Go's slog, zap, logrus, zerolog; Bunyan, pino, Serilog; Docker log
  files; Kibana exports), logfmt, klog and text with stack traces,
  behind `argo logs`, `kubectl logs`, container or CI prefixes; times
  of day without a date (logback's default) too. Open, drop or paste
  one or more logs (merged by time; gzip and UTF-16 are fine), or
  right-click a log file in the Explorer; Smart paste opens a pasted
  log there. Several logs open at once, a tab each, every tab keeping
  its own search, range and selection.
- Search: an overview with the first error, repeated errors and
  silences; a query language (`level>=warn service.name:api
  -logger:health status>=500 "connection reset"`) that filters as you
  type, suggests field names and their values, marks the words found
  and explains itself under "?"; a chart to drag a time range on;
  field columns; rows wrap so nothing is cut off, or stay on one line
  and scroll sideways.
- Around a match: entries around each match (±3, ±10) with the skipped
  ones marked; runs of plain output and repeated lines folded into one
  row each (a click or `O` shows them); up to four highlight rules in
  colour; a strip beside the scrollbar showing where errors, warnings,
  highlights and pins are.
- An entry in full: JSON in its message laid out, its stack trace with
  framework frames folded, its fields as a tree, the entries around
  it; any value filters the log, becomes a column or, for trace and
  request IDs, is followed across it. Errors (grouped, `group:N` in the
  query) and Fields (top values, number statistics) tabs.
- Pins (`P`, `[` and `]`) with a note each, copied as a report in text
  or Markdown.
- Compare two runs (Compare with… another tab): the first entry where
  they part, messages new or missing in this run, ones logged much
  more or less often, and each source's time, matched with numbers,
  IDs, times and generated pod names masked; any item opens its entry
  in either tab.
- Export as lines, NDJSON or CSV; whatever is copied has likely secrets
  masked; keyboard (`J`/`K`, `E` for the next error, `/`).

### Changed

- The Workspace problems view and the Resources cards draw only the
  rows in view, so folders with thousands of findings or objects
  scroll smoothly.

## [3.0.0] - 2026-10-22

codec as a desktop app on Windows: its own window, a tray icon, start
at login and "Open with" for YAML files, installed per user without
admin rights. The browser UI (`codec serve`) and the CLI are unchanged.
The desktop files are not yet signed, so Windows warns about an unknown
publisher the first time. Pre-released as 3.0.0-rc.1 on 2026-10-05.

### Added

- Desktop app (`codec-desktop`, Windows): codec in its own window, with
  the same features as the browser UI. One instance: launching it again
  brings the window forward, and a folder or file given to it opens
  there (a file inside the open folder keeps that folder). The window
  comes back where it was, and its title bar follows the theme. Open
  folder uses the system folder dialog, starting in the open folder.
  A tray icon opens the window, a recent folder, or quits; closing the
  window keeps codec in the tray. Settings → Desktop: Start at login
  (in the tray, per user, no admin) and Keep running in the tray.
- Windows installer (`codec-setup.exe`): installs for the current user
  without admin rights, with a Start menu entry, an optional desktop
  shortcut and codec in Explorer's "Open with" for `.yaml` and `.yml`;
  uninstall from Apps. A portable `codec-desktop.exe` as well.

### Changed

- The log drop zone works in the desktop window too.
- Since 3.0.0-rc.1: the desktop app is built with Wails v3.0.0-beta.28;
  Helm SDK 4.3.1, `golang.org/x` and frontend dependency updates.
  Kustomize stays at 0.21.2 until a Kubernetes release supports its
  newer dependencies.

## [2.4.1] - 2026-10-04

### Changed

- Dependency updates: Go modules, `@types/node` and GitHub Actions.
  Dependabot holds TypeScript at 6 until svelte-check supports 7.

## [2.4.0] - 2026-10-04

A light theme, for bright rooms and side-by-side work with a light
editor. Every view gets it, with the same contrast rules as dark.

### Added

- Light theme: Settings → General → Theme offers System, Dark and
  Light; System follows the operating system as it changes. Also in the
  palette ("Toggle light and dark theme", "Use the system theme"). Dark
  stays the default, and the saved theme applies before the first paint.

### Changed

- Project: Dependabot opens grouped update PRs, weekly for Go modules
  and frontend packages, monthly for GitHub Actions.

## [2.3.0] - 2026-10-03

Utilities: a new sidebar heading with Encode & hash, Time and Regex, for
the small jobs that used to send you to a website — with secrets and
passwords never leaving your machine. Cron schedules also explain
themselves on hover in CronJobs and pipelines.

### Added

- Encode & hash: URL encode and decode, with a URL's parts and query
  as a table; hex; SHA-256, SHA-384, SHA-512, SHA-1 and MD5 digests and
  HMACs, with a check against an expected digest; random secrets by
  length and character set, and UUIDs; bcrypt htpasswd lines for basic
  auth, and a check of a password against one.
- Time: Timestamp reads epoch numbers (seconds to nanoseconds, told by
  size) and dates in any zone, with relative time and Now; Cron explains
  an expression in plain words, one cell per field, with its next runs
  across daylight-saving changes, builds one from a form or a preset
  (any months), notes when both day fields are set (either one runs),
  and names Quartz and Jenkins expressions as unsupported.
- Regex: matches highlighted as you type, capture groups per match, a
  replace preview, and an explanation of the pattern part by part;
  hovering a part finds it in the pattern and a group lights up what it
  captured. Go (RE2) or Python / .NET / JS style, the latter stopped
  after 2 seconds when a pattern backtracks badly.
- Hover a cron schedule in a Kubernetes CronJob, an Argo CronWorkflow,
  a GitHub workflow or an Azure pipeline to read it in plain words, with
  the zone it runs in and the next runs. The sample has one of each.
- Smart paste reads epoch timestamps, URL-encoded text and cron
  expressions, and opens them in Timestamp, URL or Cron with one click.
- Tools can have sub-tabs: Home and the command palette list each one
  by name ("Open Cron"), and a tool reopens on the one you used last.
- CLI: `codec url`, `hex`, `hash`, `secret`, `uuid`, `htpasswd`, `time`,
  `cron` and `regex`. Passwords and HMAC keys are never taken as
  arguments, so they stay out of shell history.

### Changed

- The docs page "Encode, decode and logs" is now "Everyday tools".

### Fixed

- An internal error while computing an editor request (hover,
  definitions, analysis) or reading an Ansible log is reported as an
  error instead of stopping `codec serve`.

## [2.2.0] - 2026-10-03

The Ansible log tool reads whole pipeline logs, from one failed task to
several playbook runs among other output, and the Ansible lens draws a
playbook map that a loaded log colours by what ran.

### Added

- `codec ansible log <file|->` reads a whole pipeline log — CI
  timestamps, Packer or Compose prefixes, colour codes, shell output,
  several playbook runs — and prints each run's failures with their
  reason and defining file, the recap, and other output with errors.
  Rescued and ignored failures, unreachable hosts and runs cut short
  are told apart. `--all` lists every task with its duration.
- Ansible log tool reads whole pipeline logs: paste one or drop a file
  (up to 64 MB). A summary and verdict, an outline of runs, plays and
  tasks with the output around them, filters (Failed, Changed, Skipped),
  a host picker and search, the first failure selected; each host's
  result in the single-task view, and the recap as a table. One task's
  output still opens in the detailed single-task view; the pasted text
  stays in view beside the result.
- Ansible lens: a playbook map of plays, roles, task files and handlers;
  imports solid, includes dashed, templated include files resolved when
  their variable has one definition. With a log loaded, the map is
  coloured by a run: failed, changed, ok, rescued, never ran.

### Changed

- Roles listed in a requirements file show as external (installed when
  the playbook runs) instead of not found.

### Fixed

- Ansible "Defined in" no longer matches another role's file with the
  same name (every role has a tasks/main.yml).

## [2.1.0] - 2026-10-03

Compare takes pasted text and files picked in the Explorer, Find in
Files searches the text of every file, and a page left open across a
restart offers a reload.

### Added

- Find in Files (Ctrl+Shift+F, or Search in the sidebar): text across
  every listed file as you type, with match case, whole word, regex and
  include/exclude globs; results grouped by file open at the match.
  `codec search <text> [folder]` does the same on the command line.
- Compare: paste as a third source per side, next to File and Helm render
  — a live object against the repo file, or two pasted texts with no
  folder open ("Compare text" on Home and in the palette). Pasted text is
  never saved.
- Compare as Auto, Structure or Text. Auto compares by structure only
  when both sides are YAML/JSON mappings or lists, otherwise line by line;
  text diffs can ignore whitespace and case.
- Compare: text diffs show side by side, each changed line beside its
  replacement with the changed characters marked, unchanged runs folded,
  and where the first difference is ("character 48"). Unified view and
  "Copy as patch" stay one click away. Each side's picker now heads its
  own column.
- Compare: "Add live object noise" fills in the fields a cluster adds
  (`managedFields`, `resourceVersion`, `uid`, `status`, …) as ignored paths.
- Explorer: a right-click menu (also Shift+F10) with Open, "Select for
  compare", "Compare with …" and, for two Ctrl+clicked files, "Compare
  selected". Files can be dragged onto a side of the Compare view.
- A "codec restarted — Reload" banner when the page outlives the server
  run that served it, instead of failing requests.
- Compare: an × on each side clears it, and Clear empties both sides and
  the result. Ignored paths stay; cleared pasted text can be undone.

## [2.0.1] - 2026-09-28

### Changed

- New app icon for codec 2 (a YAML key with nested key: value rows), with a
  maskable icon so the installed app fills its tile. The installed app is
  named "codec 2", so it sits apart from a v1 install.

## [2.0.0] - 2026-09-27

codec 2.0: the read-only YAML workbench for Kubernetes, Helm, Kustomize,
Argo, CI pipelines, Compose and Ansible, with lint, schemas, compare,
query and starters, on top of the v1 tools.

### Added (release)

- Settings view (Ctrl+,), replacing Lint settings: the editor "Open in"
  launches, the outline panel, Kubernetes version, schemas, rule levels,
  saved Helm profiles (forget one, or all of a chart that is gone),
  ignored diff paths, codec's folders and the recent folders list.
- Sample repository built into the binary: **Open the sample** on the
  home screen or in the explorer, the palette, or `codec serve --sample`
  writes it to codec's cache folder and opens it on a rendered chart.
  First run shows "try the sample" and "open a folder".
- Palette entries for the file toolbar (open in editor, copy path,
  reveal, compare, query, clone, reset, copy diff).
- `scripts/perf.sh` times a 10k-file repo, a 5 MB file and a
  500-document chart against the performance budgets.
- Documentation site in `docs/` (GitHub Pages): a guide for every view,
  the CLI reference, shortcuts, troubleshooting, architecture and flow
  diagrams, security and the design language, with screenshots.
- MIT licence, contributing guide, security policy, issue and pull
  request templates.

### Changed (release)

- Faster on big inputs: documents of a file parse in parallel (a 5 MB
  file in about 0.3 s instead of 1 s), long trees (explorer, outline)
  draw only the rows in view, and outlines of huge files keep fewer
  levels. Files up to 8 MB open (was 2 MB).
- The Helm view shows a render at once and adds schema findings when
  the schemas have downloaded; schemas needed together download
  together.
- Muted text and code comments are brighter, for 4.5:1 contrast.
  Loading states are placeholders rather than text.

### Fixed (release)

- Kustomize patch files are no longer flagged for the required fields
  of the complete object.
- Hosts and groups without settings in YAML inventories aren't flagged
  as empty values.
- The Resources view no longer fails to open when the same object is
  defined twice (a base and an overlay's patch).
- Settings described diff ignore patterns wrongly: `*` matches any
  characters, dots included.

### Added (Scaffolding)

- New view: starters for Deployment + Service (+ Ingress), ConfigMap,
  Secret, a Helm chart, Argo WorkflowTemplate and CronWorkflow, Argo CD
  Application, GitHub Actions, GitLab CI and Azure pipelines, a Compose
  service and an Ansible playbook and role. A small form fills them in;
  the result is linted, schema-checked and (charts) rendered with
  helm template before you copy a file or download a zip. Edits in the
  preview are what-if only.
- Personal starters in the `templates` folder of codec's settings
  folder: a folder per starter with an optional `starter.yaml`, or
  single files whose fields are the `<% .name %>` placeholders they use.
- Clone with a new name: a copy of a file or one document, renaming
  every whole-word use of the old name (labels, template and job names,
  internal references, keeping comments and layout). References to
  objects outside the copy, Secrets, images and addresses are listed as
  suggestions; images, hosts and Secret references as things to check.
- Editor snippets: container, probe, resources (Kubernetes, Helm, Argo),
  DAG task after the last one (Argo), step, action and job (GitHub),
  job (GitLab), task (Ansible), service (Compose). In Argo DAGs,
  `depends:`, `dependencies:` and `template:` complete from the tasks
  and templates around.
- CLI: `codec new [starter] --set name=value`, `codec clone <file> --to
  <name>`.

### Added (Compose and Ansible)

- Compose view: the project's files merged with the Compose rules
  (ports and volumes merge, commands replace, `!reset`/`!override`,
  `extends`, `include`), every line of a service saying which file set
  it; `${VAR}` from `.env` and what-if values (never saved, shell
  environment not read); services graph with start order, networks and
  volumes; ports and volumes tables; other Compose files in the folder
  can be added as layers.
- Compose checks: unknown services in depends_on/links, undeclared
  networks, volumes, secrets and configs, dependency loops, unset and
  required variables, host port clashes. Editor: outline of services,
  hover and go to definition for `${VAR}` (to `.env`), services
  (including `extends` into another file), networks and volumes.
- Ansible view: plays in execution order (facts, pre_tasks, roles with
  their dependencies, tasks, post_tasks, handler flushes), roles and
  import/include_tasks/role opened in place, handlers, variables with
  every definition ranked by Ansible's precedence, YAML inventories as
  groups and hosts.
- Ansible roles found via roles/, `roles_path` in ansible.cfg, folders
  above, or another repository of the open folder; roles installed at
  run time are info (naming the requirements file that lists them).
- Ansible editor: outline in execution order, Jinja tints, hover and
  go to definition for `{{ variables }}` and `when:` expressions, roles,
  handlers (`notify` → handler or `listen`), included files, templates.
- Ansible log tool: "Defined in" links a failed task to its definition
  in the open folder (by task path, else by name).
- CLI: `codec compose services|config`, `codec ansible
  plays|vars|task|inventory`.

### Fixed

- Lint no longer flags GitHub Actions events written without settings
  (`workflow_dispatch:`) as empty values.
- Merged keys in effective configurations (GitLab, Compose) now show
  the line of the file that set them.

### Added (CI pipelines)

- Pipeline view for GitHub Actions, GitLab CI and Azure Pipelines: jobs
  as a graph in real execution order (needs, stage order, dependsOn)
  or as a list by stage; for each job its steps, what it waits for,
  rules/conditions and its effective configuration, each line saying
  where it came from (the job, `extends .base`, `default`, global
  variables, `!reference`, a template file).
- GitLab: `include: local` (globs too) followed, project/remote/
  template/component includes listed as not read; anchors and merge
  keys, `!reference`, `extends` and `default:`/`inherit:` merged the
  way GitLab does; `parallel: matrix` jobs named; child pipelines.
- GitHub: matrix preview with every combination, include/exclude
  applied (and marked); local reusable workflows run in the caller's
  place, with the inputs it passes checked; local composite actions
  show their steps.
- Azure: local `template:` files inserted with their parameters,
  `${{ if }}`/`${{ each }}`/parameters evaluated (what-if parameters
  in the view), `extends:` templates, deployment jobs.
- Editor: jobs, stages and steps in the outline; go to definition and
  hover for needs, extends, `!reference`, local includes, `uses:`,
  `template:`, dependsOn and `${{ }}` contexts (inputs, env, secrets
  by name only, matrix, needs outputs, steps); diagnostics for unknown
  jobs and templates, missing files, needs across stages, undeclared
  inputs and more; Azure `$(var)` and `$[ ]`, GitLab `$[[ inputs ]]`
  highlighted.
- `codec ci jobs <file> [-p name=value] [--json]` (exit 2 on problems),
  `codec ci job <file> <job>` (effective config with origins) and
  `codec ci graph <file> --format mermaid|dot`.

### Added (Argo)

- Argo view for Workflows, WorkflowTemplates, ClusterWorkflowTemplates,
  CronWorkflows and the workflows Argo Events sensors submit: every
  step with the template it runs (templateRef followed across files)
  and the inputs it gets, parameters resolved from arguments, call
  sites, defaults and loop items. Values only known at run time (step
  outputs, workflow.uid, event data) stay as written and are marked.
- Steps and DAGs as graphs: parallel step groups, `dependencies` and
  `depends` expressions (edges labelled Failed, AnySucceeded…),
  drill into nested templates, click a step for its details and its
  template with the values filled in; `when` conditions are evaluated
  once their values are known ("skipped with these values").
- What-if parameters (or a parameter file), never saved; enum values
  are checked.
- Helm-packaged workflows: an Argo tab on the Helm view resolves the
  render; raw templates work too, with Helm's `{{ "{{" }}` escapes
  understood.
- Editor: templates outlined by type with the entrypoint marked; go to
  definition and hover for template names, templateRef (other files,
  raw Helm templates included), depends terms and parameters;
  diagnostics for missing templates, bad depends expressions, unknown
  tasks, undeclared inputs and missing or unused arguments.
- Argo CD Applications and ApplicationSets: source, value files,
  parameters, destination, sync policy and generators; "Render this
  app" opens the chart in the Helm view with the app's values.
- `codec argo resolve [files…] [-w workflow] [-p name=value]
  [--parameter-file f] [--json]` (exit 2 on problems) and
  `codec argo graph … [--template t] --format mermaid|dot`.

### Added (Kubernetes)

- Resources view for a folder, a Helm render or a Kustomize build:
  objects as cards (replicas, containers, ports, keys, selectors, who
  uses what), a relationship graph, an inventory (kinds, images and
  tags, ports, ConfigMaps/Secrets used, requests/limits totals) and
  reference problems.
- Relationships: Service → pods (selector vs labels, named target
  ports), Ingress → Service:port, workloads → ConfigMaps, Secrets, PVCs
  and ServiceAccounts, RBAC bindings, HPA and PDB targets. References
  that point outside the scope are warnings (they may live elsewhere).
- Kubernetes files get an outline that says what things are
  ("Container app · nginx:1.27 · 1 port", "Env DB_PASSWORD · from Secret
  db/password"); hovering a Secret's data shows it decoded; Secret cards
  mask values until you reveal them.
- Neat: copy manifests without status, managedFields, uid,
  resourceVersion, timestamps or last-applied annotations.
- Kustomize built in-process — the same output as `kubectl kustomize`,
  with what-if edits, lint and schema problems, and the resources view.
- `codec k8s images|refs|neat` and `codec kustomize build <dir>`.

### Added (compare and query)

- Semantic diff: key order and list order don't count; Kubernetes
  documents pair up by kind/namespace/name and list items (containers,
  env, ports, volumes…) by name, so a renamed container is one change.
  Changes are listed by path; command/args lists keep their order.
- Compare view: any two files, what-if edits vs disk, one document vs
  another, or a chart rendered with two profiles (dev vs prod) — change
  list by path, both sides with changed lines marked, click to jump.
  Ignore noisy paths with patterns (saved in your settings).
- Query view: jq expressions (gojq) over the workspace, one file or a
  Helm render; results jump to their line.
- `codec yaml diff a b [--ignore p] [--text] [--json]` (exit 2 when
  different) and `codec yaml query '<expr>' [files|folders…]`.

### Added (lint and schemas)

- Lint rules with a why and a fix for every finding: YAML 1.1 traps
  (yes/no/on/off, octal-looking numbers), duplicate keys, indentation
  consistency, empty values, trailing spaces, and optional document
  start and line length.
- Kubernetes checks: unpinned images, missing requests/limits, missing
  readiness probe, privileged containers, hostPath, hostNetwork, running
  as root; removed and deprecated APIs for a target Kubernetes version
  (1.30–1.37, default 1.34).
- Schema validation for Kubernetes (per version), CRDs (Argo, Argo CD,
  cert-manager, … from the CRD catalog), GitHub Actions, GitLab CI,
  Azure Pipelines, Compose and Kustomization — errors on the right line,
  with "did you mean" for misspelled fields. Schemas download on first
  use and are cached; offline mode and a custom schema folder.
- Editor: schema key and value completion (also mid-edit, with docs),
  field descriptions on hover, a badge naming the schema in use; problems
  show why they matter and can turn their rule off.
- Workspace problems view (lint every YAML file), Lint settings view
  (levels per rule, Kubernetes version, schema options; kept in your
  settings), and lint + schema findings on Helm's rendered output.
- `codec yaml lint [paths] [--k8s-version] [--offline] [--no-schemas]
  [--json]`: exit 2 when there are warnings or errors.

## [2.0.0-alpha.1] - 2026-09-26

First 2.0 pre-release: the read-only YAML workbench (workspace, editor,
Helm) on top of the v1 tools, as native binaries and a Docker image.

### Added (release)

- Docker image `ghcr.io/mahasenabheetha/codec` for linux/amd64 and
  linux/arm64 (distroless, non-root): mount a repository read-only at
  `/work`; file changes are detected by polling. Version tags on every
  release, `latest` on stable ones only.
- README rewritten for 2.0 with screenshots, Docker quick start and
  notes for Windows SmartScreen and macOS Gatekeeper.

### Added (YAML)

- `codec yaml identify|outline|path|fmt|convert|flatten`: detect 13 file
  types (Kubernetes, Helm chart/template/values, Kustomize, Argo
  Workflows, Argo CD, GitHub Actions, GitLab CI, Azure Pipelines,
  Compose, Ansible playbook/inventory), outline, cursor path in five
  notations, comment-preserving re-indent, YAML↔JSON, flatten/unflatten,
  anchor/merge-key resolution.
- Template-aware parsing: Helm/Go-template, Jinja, GitHub and Argo
  expressions are recognised instead of breaking the parse.
- Plain-English syntax errors with fix hints (tabs, bad indentation,
  unquoted colons, unclosed quotes) and duplicate-key detection.

### Added (Helm)

- Render charts with the embedded Helm 4.3 SDK — byte-for-byte the same
  output as `helm template`, no helm install, no cluster, no downloads
  (dependencies must be vendored in `charts/`, `.tgz` or folders).
- Helm view per chart: values layers (add, reorder, toggle), `--set`,
  release/namespace/Kubernetes version, saved profiles (kept in your
  settings), rendered manifests grouped by template, NOTES, problems
  with jump-to-line, and live re-render including what-if edits from
  open tabs.
- Values provenance: every merged value says which layer set it and what
  it overrode (hover in the Values view, or on `.Values.*` in a
  template); `null` deletions, subchart defaults and globals included.
- Checks: `.Values` paths used but set nowhere (unguarded uses only),
  defaults no template uses, template errors mapped to file:line, and a
  note where `lookup` returns empty without a cluster.
- `codec helm render <chart> -f … --set …` and
  `codec helm values <chart> -f … --provenance`.
- Helm templates get template-aware syntax highlighting.

### Added (editor)

- YAML files open in an editor: Helm/Jinja (template-time) and Argo/
  GitHub (runtime) expressions tinted, errors squiggled with plain-English
  hints, hover cards (path, type, value, anchors, YAML 1.1 gotchas,
  expression meaning), go to definition for aliases (F12, Ctrl/⌘+click),
  alias completion after `*`, go to line (Ctrl+G).
- Outline and Problems panel synced with the cursor; status-bar path
  breadcrumb that copies the path as dot, yq, JSONPath, Helm or `--set`;
  document switcher for multi-document files.
- What-if edits: change anything, never saved; Reset, Copy content and
  Copy diff (a patch that `git apply` accepts, keeping CRLF/BOM). A disk
  change during edits asks whether to reload or keep them.
- Open the file at the cursor in VS Code or Cursor.
- Friendly error for a line indented under a key that already has a
  value (the parser used to blame the wrong line).

### Added (workspace)

- Open a repository folder read-only (Ctrl+O, recent folders, folder
  browser with drives on Windows, or `codec serve --root`): file tree
  that honours `.gitignore`, file-type logos and a type filter, Ctrl+P
  fuzzy Go to file, files in read-only tabs that refresh on disk change.
- `codec serve --host --root --poll --open`. Native file watching with a
  polling fallback (automatic inside containers).
- Security for the local server: Host-header check (DNS rebinding),
  per-run token on `/api/v2`, Origin check on state-changing requests,
  and file access confined to the opened folder (symlink escapes too).
- Settings (recent folders) live in the user profile, never in a repo.

### Fixed

- A link straight to a file (`#/file/…`) opened on a first visit no
  longer lands on the home page.
- "File not found" errors name the path instead of the raw OS message.
- Hover on a Helm template expression no longer mentions Ansible.
- A YAML file using Go templates without Helm's objects (e.g.
  `.goreleaser.yaml`) is no longer labelled a Helm template.

### Changed

- Go module path is now `github.com/mahasenabheetha/codec/v2`; requires Go 1.26+.
- Building from source needs Node.js for the web UI (see README).

### Changed (web UI)

- Brand-new dark web UI replaces the v1 page: collapsible tool sidebar,
  tabs that keep state, Ctrl+K command palette, live transform-as-you-type
  in syntax-highlighted editors, resizable panes, and a status bar.
- JWT view shows claims as a table with expiry/validity at a glance;
  Ansible view adds line filtering and collapsible sections.
- New shortcuts: Alt+S (use output as input), Ctrl+B (sidebar), ? (help).
  Base64 swap also flips encode/decode.

### Added

- `/api/transform`: optional `indent` for json-pretty; structured `jwt`
  field in responses. `/app/` redirects to `/`.
- CI runs on Windows as well as Linux.

## [1.0.0] - 2026-09-26

First tagged release: codec as it stood before the 2.0 work began.

### Added

- CLI commands: `auto` (detect and transform), `b64 encode|decode` with
  `--url` for the URL-safe alphabet, `json pretty|min|validate`, and
  `jwt decode`. Input comes from an argument or stdin.
- `--copy` / `-c` global flag to also place output on the clipboard.
- `watch` mode: transforms recognizable clipboard content in place.
- Ansible `-vv` task log analysis: status, probable-cause diagnosis,
  summary chips, prettified commands, and severity-colored output.
- `serve`: local web UI on `127.0.0.1` with explicit modes,
  transform-on-paste, click-to-jump JSON errors, and PWA install support.
- `version` command, `--version` flag, and `GET /api/version`; the web
  UI footer shows the running version.
- Release pipeline: pushing a `v*` tag publishes binaries for Linux,
  Windows and macOS (amd64/arm64) to GitHub Releases via GoReleaser.

[Unreleased]: https://github.com/mahasenabheetha/codec/compare/v3.10.0...HEAD
[3.10.0]: https://github.com/mahasenabheetha/codec/compare/v3.9.0...v3.10.0
[3.9.0]: https://github.com/mahasenabheetha/codec/compare/v3.8.1...v3.9.0
[3.8.1]: https://github.com/mahasenabheetha/codec/compare/v3.8.0...v3.8.1
[3.8.0]: https://github.com/mahasenabheetha/codec/compare/v3.7.0...v3.8.0
[3.7.0]: https://github.com/mahasenabheetha/codec/compare/v3.6.0...v3.7.0
[3.6.0]: https://github.com/mahasenabheetha/codec/compare/v3.5.0...v3.6.0
[3.5.0]: https://github.com/mahasenabheetha/codec/compare/v3.4.0...v3.5.0
[3.4.0]: https://github.com/mahasenabheetha/codec/compare/v3.3.0...v3.4.0
[3.3.0]: https://github.com/mahasenabheetha/codec/compare/v3.2.0...v3.3.0
[3.2.0]: https://github.com/mahasenabheetha/codec/compare/v3.1.1...v3.2.0
[3.1.1]: https://github.com/mahasenabheetha/codec/compare/v3.1.0...v3.1.1
[3.1.0]: https://github.com/mahasenabheetha/codec/compare/v3.0.0...v3.1.0
[3.0.0]: https://github.com/mahasenabheetha/codec/compare/v2.4.1...v3.0.0
[2.4.1]: https://github.com/mahasenabheetha/codec/compare/v2.4.0...v2.4.1
[2.4.0]: https://github.com/mahasenabheetha/codec/compare/v2.3.0...v2.4.0
[2.3.0]: https://github.com/mahasenabheetha/codec/compare/v2.2.0...v2.3.0
[2.2.0]: https://github.com/mahasenabheetha/codec/compare/v2.1.0...v2.2.0
[2.1.0]: https://github.com/mahasenabheetha/codec/compare/v2.0.1...v2.1.0
[2.0.1]: https://github.com/mahasenabheetha/codec/compare/v2.0.0...v2.0.1
[2.0.0]: https://github.com/mahasenabheetha/codec/compare/v2.0.0-alpha.1...v2.0.0
[2.0.0-alpha.1]: https://github.com/mahasenabheetha/codec/compare/v1.0.0...v2.0.0-alpha.1
[1.0.0]: https://github.com/mahasenabheetha/codec/releases/tag/v1.0.0
