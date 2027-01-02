# Decisions

Settled unless the user reopens them. Add new ones at the bottom:
`N. decision — reason (date)`.

1. codec 2.0 lives in the codec repo; v1 tools stay, YAML workbench is
   the flagship — one tool, one binary (2026-09-26).
2. Positioning: YAML-aware workbench + VS Code/Cursor companion, not an
   editor replacement (2026-09-26).
3. **Read-only.** codec never writes to workspace files; UI edits are
   in-memory what-if changes (2026-09-26).
4. No config files in user repos. Personal settings (recent folders,
   environment/values profiles) live in the OS user config dir
   (`os.UserConfigDir()/codec`) (2026-09-26).
5. Backend: Go. Engine pure, adapters do I/O (2026-09-26).
6. Frontend: Svelte 5 (runes) + Vite + TypeScript, plain SPA — no
   SvelteKit. Source in `frontend/`, built into `internal/web/dist`,
   embedded via `go:embed` (2026-09-26).
7. Editor: CodeMirror 6; language intelligence (diagnostics, hover,
   completion, outline) served by the Go engine, LSP-shaped (2026-09-26).
8. **Dark theme only.** Colors still defined as CSS tokens (2026-09-26).
   Replaced by 81.
9. Helm: embed the Helm 4 Go SDK (no helm install needed). Verify the
   SDK's API at phase 05 start; fall back to Helm 3 SDK only if v4 is
   unsuitable (2026-09-26).
10. YAML parsing: `github.com/goccy/go-yaml` v1.19 — exact line+column
    errors, duplicate-key detection, token extents. Display-only output
    (fmt, JSON→YAML, resolved view) uses `go.yaml.in/yaml/v3`, which
    re-indents with comments intact (already an indirect dependency).
    Evaluated side by side at phase 02 start (2026-09-26).
11. Delivery: web UI via `codec serve` for all of v2; Docker image
    (ghcr.io) as secondary distribution; Wails desktop app is v3 (see 82)
    (2026-09-26).
12. Platforms: Windows (no admin rights) and macOS (Apple Silicon) are
    first-class; Linux supported. No installer; single binary
    (2026-09-26).
13. MVP (`v2.0.0-alpha.1`) = UI shell + v1 tools + read-only workspace
    + YAML viewer/intelligence + Helm render with values provenance
    (2026-09-26).
14. Lens order: Kubernetes/Helm → Argo (Workflows, ArgoCD) → CI
    pipelines → Ansible/Compose. Scaffolding comes after the lenses
    (2026-09-26).
15. Brand logos (Kubernetes, Helm, Argo, GitHub Actions, …) are bundled
    locally as SVG, never fetched at runtime; sources recorded in
    `frontend/src/assets/logos/SOURCES.md` (2026-09-26).
16. All v2 work happens on one integration branch, `feature/mab/yaml-tools`;
    the user raises a single PR at the end. Per-phase branches are not
    used (2026-09-26). Superseded by #72 once v2 merges.
17. Icons: `@lucide/svelte` (the Svelte 5 package). Fonts: Inter and
    JetBrains Mono via `@fontsource-variable/*`, bundled (2026-09-26).
18. Rich views get structured data from the API rather than re-parsing
    text in the browser: `/api/transform` returns `task` (Ansible) and
    `jwt` alongside `output` (2026-09-26).
19. Tool input/output is never persisted to browser storage (may contain
    secrets); only UI preferences are (2026-09-26).
20. Positions: `Offset` is a byte offset into the content with any BOM
    removed; `Line`/`Col` are 1-based and `Col` counts runes (what an
    editor shows). Astral characters (emoji) may differ by one column in
    UTF-16 editors; acceptable (2026-09-26).
21. Scalars are typed with the YAML 1.2 core schema: `yes`/`on` are
    strings, not booleans. The Norway problem is a lint warning (phase
    07), not a parse-time reinterpretation (2026-09-26).
22. Template expressions are masked to same-length text before parsing:
    whole-line control flow becomes `#` + spaces (a comment, harmless
    inside block scalars), inline expressions become
    `x…x`; values keep the original expression text and are marked
    `Templated`. Duplicate-key checks are skipped in documents with
    template control flow (branches repeat keys legitimately) (2026-09-26).
23. Host check accepts loopback names on any port (Docker may remap the
    port) plus the `--host` address; Origin check accepts loopback on any
    port (the Vite dev server). The token is what protects `/api/v2`
    (2026-09-26).
24. The SSE stream takes the token as `?token=` because EventSource
    can't send headers; no other endpoint accepts it that way (2026-09-26).
25. Polling is automatic inside containers (`/.dockerenv`,
    `/run/.containerenv`) and when native watches can't be set up, not
    whenever `--root` is given: native users of `--root` keep instant
    events (2026-09-26).
26. The tree is listed with `os.ReadDir` and background classification
    reads walked paths directly: on Windows `os.Root` opens serialise
    (2.3k files: 1 s vs 0.3 s on 22 cores). Every client-requested path
    is still read through `os.Root`. New dependency: fsnotify (2026-09-26).
27. The tree is served before YAML files are classified; types follow
    via the `tree` event. Parse trees are cached only for files opened in
    the UI (caching all cost ~70 MB on a 5k-file repo) (2026-09-26).
28. File-type logos come from Simple Icons (CC0), copied into
    `frontend/src/assets/logos/`; Azure Pipelines (no Microsoft marks
    there) uses a generic icon in the Azure colour (2026-09-26).
29. Editor features are optional provider interfaces (`Hoverer`,
    `Definer`, `Completer`, `Diagnoser`) with generic fallbacks, not
    methods every provider must implement: detection-only built-ins stay
    tiny and lenses add only what they know (2026-09-26).
30. "Copy diff" is computed server-side by `textdiff.Patch` (Myers):
    the editor holds LF text without a BOM, the patch keeps the file's
    BOM and per-line endings so `git apply` works on CRLF/mixed files
    (2026-09-26).
31. The editor applies an analysis only when it describes the current
    text; marks and diagnostics move with edits until the next one.
    Edits reach the session after a 100 ms pause and analysis waits
    150 ms plus up to 450 ms by file size, so a keystroke never copies or
    re-renders the whole document (2026-09-26).
32. Known cosmetic issue: CodeMirror's YAML grammar mis-colours the
    first character after a whole-line `{{- … }}`; the engine overlays
    are correct. A template-aware highlighting mode belongs to phase 05
    (2026-09-26).
33. Helm values: the SDK computes the merged values (they are what Helm
    renders with, by construction). Provenance is a lookup, not a second
    merge: for each final path, every layer that defines it, highest
    precedence first (--set, -f files, chart defaults; parent globals
    before a subchart's own). Tests pin chains for lists, null deletion,
    subcharts and globals (2026-09-26).
34. Rendering runs `action.Install` in client-only dry-run mode, exactly
    as `helm template` does, so output is byte-identical (verified with
    the v4.3.0 CLI built from the same module; opt-in test via
    HELM_BIN). Cost: binary 12.2 MB → 45.7 MB stripped; the engine alone
    already needs client-go (≈36 MB), so re-implementing Install to save
    ~10 MB isn't worth the drift risk (2026-09-26).
35. Helm templates use CodeMirror's line-based legacy YAML mode
    (`@codemirror/legacy-modes`) plus the engine's expression overlays;
    this resolves #32 (2026-09-26).
36. Provenance hovers live where they are exact: the merged-values view
    and `.Values.*` expressions in templates (from the chart's last
    render). A rendered field has no reliable link back to a value, so
    it gets none (2026-09-26).
37. The `.Values` reference check warns only for unguarded uses (not in
    an if/with/range on the same path, nor with default/required/hasKey
    and friends); unused chart defaults are infos (2026-09-26).
38. Docker image: GoReleaser `dockers_v2` on distroless `static:nonroot`,
    copying the already-built binaries (no build stage, no QEMU). Docs
    always publish the port on `127.0.0.1`: the server binds 0.0.0.0
    inside the container, and anyone who can load the page gets its
    token (2026-09-26).
39. Saved tabs are tied to the folder they were opened in; on a first
    visit (no folder recorded yet) a file tab opened by the URL is kept,
    so links to `#/file/…` work (2026-09-26).
40. Schemas: santhosh-tekuri/jsonschema v6 (pure Go, all drafts, error
    tree with instance locations; brings golang.org/x/text). Sources:
    yannh "standalone-strict" Kubernetes schemas per version (unknown
    fields are errors, catching typos), datreeio CRD catalog, SchemaStore
    entries for GitHub Actions, GitLab CI, Azure Pipelines, Compose,
    Kustomization. Downloaded on first use into `os.UserCacheDir()/codec/
    schemas` (versioned Kubernetes files never refetched, others weekly;
    404s remembered); proxy via HTTPS_PROXY. No network proxy setting:
    the user confirmed none is needed (2026-09-26).
41. Default target Kubernetes version 1.34 (selectable 1.30–1.37); it
    drives both schemas and the embedded deprecation table (2026-09-26).
42. Schema quirks handled in codec, not by editing schemas: oneOf/anyOf
    errors show only the branch that got furthest (types merged);
    templated/runtime-expression values are never type-checked; Azure
    Pipelines ignores scalar-vs-scalar type mismatches (Azure converts
    them); enums Kubernetes only states in prose ("One of …") feed
    completion and hover, never validation (2026-09-26).
43. Lint levels (error/warning/info/off per rule), target version and
    schema options live in user settings and apply everywhere: editor,
    workspace lint, Helm output, `codec yaml lint` (exit 2 on warnings or
    errors; infos don't fail). Raw Helm templates get no Kubernetes
    checks (their output does); Helm test hooks are skipped (2026-09-26).
44. Semantic diff identity: Kubernetes documents pair by kind +
    namespace/name (two single-document files always pair); list items
    by the first of name/key/mountPath/containerPort/port/id that is
    present and unique on both sides; leftovers pair when ≥ 50% of their
    leaves match (a renamed container is one change). Scalar lists are
    sets, except command/args/entrypoint/script, which are compared as a
    whole ("reordered" when only the order changed) (2026-09-26).
45. Query uses gojq; positions come from running path(expr) first, and
    only non-path expressions fall back to plain values (pointing at
    their document). $ENV/env are empty: queries see files, not the
    machine. A document an expression errors on is skipped (2026-09-26).
46. Diff ignore patterns are globs over the displayed path ("*" = any
    run of characters), stored in user settings (`diffIgnore`) and
    shared by the Compare view and `codec yaml diff` (2026-09-26).
47. Graph layout: @dagrejs/dagre (maintained dagre fork, ~48 KB ESM,
    layered layout that suits dependency graphs), drawn by our own SVG
    component so styling stays on tokens; shared by later lenses
    (2026-09-26).
48. Kustomize runs in-process (sigs.k8s.io/kustomize/api, already in the
    module graph via Helm) on an in-memory filesystem holding only the
    files the kustomization reaches (resources, bases, components,
    patches, generator inputs), so what-if edits apply and nothing is
    written. Reorder "unspecified" like kubectl. Remote bases and
    helmCharts are refused (no downloads, no helm binary) (2026-09-26).
49. Relationships are resolved within a scope (folder, render, build);
    a target outside it is a warning, never an error, and well-known
    objects (cluster-admin/view/edit/admin, system:*, default service
    account, kube-root-ca.crt) and optional refs aren't reported. An
    unset namespace matches any, since renders often omit it
    (2026-09-26).
50. Lenses register themselves in `provider.Default` from their
    package's init, wrapping the built-in detector they replace
    (`Registry.Lookup`); web and cli import them (2026-09-26).
51. Argo values are resolved, never evaluated: a value is split into
    parts (literal, resolved, run time, expression, Helm template,
    missing). Step outputs, workflow.uid/status, event data and
    `{{=expr}}` stay as written. `when` is evaluated only when every
    part is known, with a small evaluator (comparisons, =~, && || !);
    otherwise it says "known at run time". Loops expand up to 20
    iterations, named like Argo (`build(0:linux)`) (2026-09-26).
52. `workflow.parameters` always means the submitted workflow's, also
    inside templateRef'd templates; a WorkflowTemplate's own
    spec.arguments apply only when it is submitted. The entrypoint's
    inputs bind from workflow arguments by name. A library's
    entrypoint input with no argument is a warning, not an error
    (callers pass it) (2026-09-26).
53. Workflows a Sensor submits are first-class: arguments filled from
    event data are run-time values, with the dependency filter's
    accepted values as a hint. Filters are regexes, so they are never
    treated as the value (2026-09-26).
54. The Argo index spans the folder's Argo files, raw Helm templates
    included (names are usually literal; Helm escapes like
    ``{{ `{{…}}` }}`` are undone, Go-template values show "render the
    chart"). It is built on demand, caching which files are Argo files
    by mtime+size; the Helm view gets an Argo tab for exact values
    (2026-09-26).
55. "Render this app" links an Argo CD source to a chart in the folder
    by path (suffix match) or by Chart.yaml name; value files resolve
    relative to the chart, inline values become a virtual layer that
    is never saved in a profile (2026-09-26).
56. CI effective configurations are merged with an origin per entry
    (key nodes are copied per tree and tagged). GitLab order: anchors
    (per file) → include (deep merge, the including file wins) →
    `!reference` (against the merged raw config, before extends) →
    extends (deep merge in order, the job wins, lists replace) →
    default:/old top-level defaults for unset keys and global
    variables, as `inherit:` allows; script lists are flattened
    (2026-09-27).
57. Graph edges are the real execution order. GitLab: `needs` where
    given (`needs: []` starts at once), otherwise every earlier-stage
    job not already waited for through another. GitHub: a local
    reusable workflow's jobs replace the caller (`caller/job`); its
    first jobs wait for the caller's needs, jobs needing the caller
    wait for its last jobs. Azure: stages in order unless dependsOn,
    jobs in parallel unless dependsOn (2026-09-27).
58. Remote, project, template and component includes, remote reusable
    workflows and templates in other repositories are listed, never
    fetched. Names they might define are info ("may come from …")
    unless a local near miss (≤ 3 edits, swaps count as one) suggests
    a typo (2026-09-27).
59. Azure `${{ }}` template expressions are evaluated from parameters
    (defaults or what-if) and statically set variables; `$(macro)` and
    `$[ ]` are run time and never evaluated. An undecidable `if` keeps
    its branch, marked "only if …"; `each` over an unknown collection
    shows nothing (info) (2026-09-27).
60. The repository root of a pipeline file is the folder above
    `.github/`, else the nearest folder holding `.git` (an opened
    folder may hold several repositories); the CLI defaults to the
    folder holding `.git` (2026-09-27).
61. The layered merge with origins lives in `yamlkit` (`Origins`,
    `MergeRules`, `Emit`) and serves CI and Compose; a merged key takes
    the overriding side's key node, so file and line agree. Compose
    rules: maps merge, `command`/`entrypoint`/`healthcheck` replace,
    ports/volumes/secrets/configs/devices merge by what they are, other
    lists add missing items, list-form environment/labels merge by
    name, `!reset` removes, `!override` replaces (2026-09-27).
62. Compose `${VAR}` comes from what-if values, then the env file
    (`.env` next to the first file, or one chosen); the process
    environment is never read. Default layers are what `docker
    compose` reads: `compose.yaml` and its override; other Compose
    files in the folder can be added as layers (2026-09-27).
63. Ansible roles are searched in roles/ next to the playbook,
    `roles_path` from the nearest ansible.cfg, roles/ in folders up to
    the repository root, then a folder of that name. A role not there
    but in another repository of the open folder is read from there
    (info); otherwise it is info (installed at run time; a
    requirements file listing it is named) unless a near miss makes it
    a warning — as #58 (2026-09-27).
64. Ansible variable definitions are ranked by Ansible's precedence
    list (role defaults 2 … role params 20); group_vars/host_vars are
    collected from the repository without knowing which hosts run, and
    say so. A logged task is found by its task path (longest shared
    tail of path segments), else by name, `{{ }}` matching any value
    when the name has at least 4 literal characters (2026-09-27).
65. Starters are `text/template` sets with `<% %>` delimiters (`{{ }}`
    and `[[ ]]` belong to the files themselves). Built-ins are embedded;
    personal ones are read from `<settings>/templates` (a folder per
    starter with an optional starter.yaml, or single files whose fields
    are the placeholders they use). Output is only text to copy, a
    what-if preview, or a zip the browser saves (2026-09-27).
66. Clone renames whole-word uses of the old name (letters and digits
    bound a word) in values and keys, except label/annotation keys.
    A field naming another object is renamed only when that object
    (kind and name) is part of the copy; Secrets, images, hosts and
    addresses are suggestions; images, hosts and Secret references are
    listed to check (2026-09-27).
67. Snippets come from the backend per file type (embedded YAML in
    CodeMirror placeholder syntax), offered where a key or list item
    starts. The Argo DAG task snippet depends on the last task;
    depends/dependencies/template complete from the DAG (2026-09-27).
68. The sample repository is embedded in the binary and written to
    `<user cache>/codec/sample` (files put back if changed), then opened
    like any folder: no second file system in the workspace. It isn't a
    recent folder; the UI reopens it after a restart (2026-09-27).
69. One Settings view holds every setting. Settings saved on the server
    (profile folder) are shared with the CLI; display choices (editor
    link, panels) stay in browser storage (2026-09-27).
70. Performance budgets (phase 14): files up to 8 MB are listed and
    read; documents parse in parallel from 16 up; an outline keeps at
    most 20,000 symbols (fewer levels, then one per document); trees
    over 300 rows draw only what is in view (2026-09-27).
71. Files a kustomization lists as patches (same folder or up to two
    above) skip "required field" schema errors. The Helm view waits at
    most 1 s for schemas and re-renders while `schemasPending`
    (2026-09-27).
72. After v2 merges, `main` is the base. Work happens on short-lived
    branches with pull requests; the phase files were compacted into
    history.md and new work is planned in roadmap.md (2026-09-27).
73. One branch per release: `feature/mab/vX.Y.Z` from `main`, holding
    that version's tasks in order (one or more commits each), merged by
    PR and tagged on `main`; then the next version branches from `main`.
    Fixes for a released version go on `fix/<topic>` as a patch release.
    New features are minor releases. Refines 72 (2026-10-03).
74. Compare takes pasted text as a third source per side (File · Helm
    render · Paste), not a separate screen. Auto mode compares by
    structure only when both sides are mappings or lists; anything else
    gets a text diff. Pasted text is never stored (19) (2026-10-03).
75. Find in Files sits beside Query — text vs structure — instead of
    replacing it. It searches exactly the files the Explorer lists,
    through the root guard, with no index and no replace (3)
    (2026-10-03).
76. The log analyzer takes big logs as a dropped or picked file, sent
    to the server as is (not through an editor box), with a 64 MB
    limit on that endpoint only; pasting stays for smaller logs.
    Nothing is stored (19) (2026-10-03).
77. The playbook map is coloured by a loaded log run with generic
    matching only: a task's task path (file, or a role's folder), else
    its role prefix, else its play; handlers by name. No playbook
    evaluation; nodes no task reached show "never ran" (2026-10-03).
78. Encode & hash: `golang.org/x/crypto` (bcrypt) and `golang.org/x/term`
    (password prompt) become direct dependencies; both were already
    indirect. htpasswd lines use `$2y$` as Apache writes them. The CLI
    never takes a password or HMAC key as an argument (prompt, stdin or
    an environment variable), so they stay out of shell history; hashes
    are of the exact bytes given (2026-10-03).
79. Cron follows Vixie cron and Kubernetes (robfig/cron): when both day
    fields are restricted (neither starts with `*`) a day matching either
    runs. Runs are listed in a chosen zone, UTC by default (GitHub
    Actions, Azure Pipelines); a `CRON_TZ=` prefix wins. A wall time in
    a daylight-saving gap is skipped and reported; one that happens
    twice runs at its first occurrence. Quartz (seconds, `?`, `L W #`)
    and Jenkins (`H`) are named, not read. `time/tzdata` is embedded so
    zones work without a system zone database (2026-10-03).
80. Regex runs in two styles: Go's RE2 and, for Python / .NET /
    JavaScript patterns, `dlclark/regexp2` (now a direct dependency; it
    was already indirect). regexp2 backtracks, so a test stops after 2
    seconds and says so; matches stop at 1000. Group numbers are the
    engine's own (.NET numbers named groups after unnamed ones). Python's
    `(?P<name>)`, `(?P=name)`, `\1` and `\g<name>` are accepted. Positions
    are UTF-16 offsets, as the editor counts. An invalid pattern is an
    answer (error, hint, explanation), not a failed request (2026-10-03).
81. Light theme in 2.4.0, replacing "dark only" (8): a second token set
    under `[data-theme="light"]`, chosen as System / Dark / Light and
    persisted as a display preference; System follows the OS. Same
    contrast rules as dark (2026-10-03).
82. Desktop app in 3.0.0 with Wails v3 (v2 has no system tray), in this
    repo as `cmd/codec-desktop`: it serves the same handlers and the same
    frontend, so every feature reaches the web UI and the desktop app
    from one change; desktop-only extras go through
    `frontend/src/lib/platform.ts` with a browser fallback. `codec serve`
    and the CLI stay as they are. Windows first, macOS later. Installed
    per user without admin rights (NSIS into `%LOCALAPPDATA%\Programs`,
    HKCU entries only), plus a portable exe; this amends "no installer"
    in 12. Windows signing through the SignPath Foundation once approved,
    unsigned until then (2026-10-03).
83. The desktop window loads codec from a loopback server it starts
    itself (`127.0.0.1:8769`, the same handlers and token as
    `codec serve`), not through Wails' asset handler: on Windows that
    handler buffers each response until it ends, so Server-Sent Events
    never arrive. The port is fixed so the window's origin, and the
    display preferences in its local storage, survive restarts; when it
    is taken a free port is used for that run. Wails' JS runtime is
    injected into the page and refuses file drags at the page root
    unless a drop zone stops the event first, as the log drop zone does
    (2026-10-04).
84. Markdown preview in 3.3.0, rendered in the browser (`marked` and
    `DOMPurify`) from the editor's text, so what-if edits show; no Go
    renderer. Repository Markdown is untrusted: raw HTML is off and the
    output is sanitised before it reaches the page. Remote images are
    blocked until the user loads them, so nothing leaves the machine
    unasked (2026-10-05).
85. Update check in 3.4.0: codec may ask GitHub's releases API for the
    latest version and show a notice; it never downloads or installs on
    its own. Off by default, a setting turns it on, and "Check now"
    works either way. It is codec's second network use after schemas
    (40); the request carries nothing but codec's version in the
    User-Agent, and nothing is collected (2026-10-06).
86. Log viewer in 3.1.0, ahead of 84 and 85: a Logs tool reads
    structured logs of any common format (ECS, other JSON such as Go's
    slog, zap, logrus and zerolog, logfmt, klog, text with stack
    traces) into one entry shape, with no settings. Argo is one source,
    not the design (replaces the Argo-only plan of 2026-10-10). A pure
    engine `internal/logview` parses, indexes and queries in Go. The
    parsed log stays in the server's memory under a handle, so the
    browser fetches only what it shows; it is never written to disk,
    and is dropped after an idle hour, when logs pass 1 GB in all
    (oldest first) or on restart, and the UI re-sends what it still
    holds (19 still applies: nothing in browser storage). Queries use a
    small `field:value` syntax that the UI's chips write. JSON lines
    are read by a scanner of our own: it keeps fields in the order
    written (`encoding/json`'s maps lose it), shares the input's memory
    and is about 11× faster; a fuzz test holds it to what
    `encoding/json` accepts, so no `fastjson`. logfmt is ours too. No
    new dependencies. codec never talks to a cluster. UI first; the CLI
    comes later on the same engine (2026-10-22).
87. Argo workflow logs in 3.2.0, on top of the Log viewer (86): pod
    names become steps, and an optional `argo get -o yaml|json` (a file
    or pasted) gives the step tree with phases and exit codes, so steps
    that never logged still show. Live follow reads a log file in the
    open folder as it grows; codec still never talks to the cluster
    (2026-10-22).
88. Two runs are compared by message, not line by line: each entry's
    message (and error) is fingerprinted as error groups are, numbers,
    IDs, quoted values and the random part of a generated Kubernetes
    name masked, and any masked value matches any other. Runs of one
    job log the same steps with different values, so a line diff would
    mark everything; sources are matched by their names' fingerprints
    the same way. The comparison is worked out on the server from the
    two held logs (40 ms to fingerprint 100k entries, once; 5 ms to
    compare) and lives in the tab's memory (2026-10-23).
89. Argo runs in the Log viewer (3.2.0, on 87): an entry's step is its
    argo_step_name, else its pod's, else the pod's name; a run's status
    (`argo get`) is matched to the log by the pod names Argo makes
    (`<wf>-<template>-<fnv32a of the node name>`, older runs the node
    ID), else by step name, so a retry's attempts are told apart. Live
    follow polls the files' size and time once a second rather than
    relying on the watcher: the folder index skips files over 8 MB,
    which a followed log soon is, and polling also works on mounts. A
    followed log is read again whole, not appended: simple and still
    fast (100k entries in about 0.25 s). Statuses stay in the tab's
    memory (19) (2026-10-24).
90. Utilities round two, split by theme into 3.4.0 (network and text
    tools), 3.6.0 (JSON and table tools) and 3.7.0 (generators and
    checks), with the update check (85) between them as 3.5.0: it is
    small and an installed copy otherwise stays old unnoticed. Small
    local tools in the style of 2.3.0 (78–80), nothing stored (19), each
    group engine first, then UI, Smart paste learning each group's
    shapes in its own release. They extend what exists where they can
    (JSON, Time, Encode & hash) and add Network, Text & data and Make
    under Utilities. curl ⇄ fetch only, no camera for the QR reader,
    YAML ⇄ JSON lives in the JSON tool rather than a tool of its own,
    and the checksum tool streams a dropped file through the server
    without keeping it. The QR library is the only new dependency and is
    agreed before it is added (2026-10-25).
91. A focus timer in 3.5.0, beside the update check: a Pomodoro clock
    and an eye-break reminder (20 minutes of work, a 20-second look
    away), with a chime and a breathing animation, in the browser UI and
    the desktop app alike. Frontend only: the time left comes from the
    clock, not counted ticks; no new dependency (Web Audio makes the
    sound), no tray, no system notification, no long-session nudge, no
    history or statistics. Off by default; only the chosen lengths are
    stored (19), never the running timer. It knows only about codec; for
    other applications a system-wide break tool is the answer
    (2026-10-31).
92. How the Markdown preview (84) is built, 3.3.0: the preview takes
    every link click, because the app routes by URL hash; a file link
    opens a codec tab, never leaving the open folder. Images in the
    folder come from `GET /files/image` (images only, bytes checked,
    10 MB, sandbox CSP), fetched with the token and shown as blob URLs,
    SVG cleaned with DOMPurify first, so the token never goes in a URL.
    Remote images are allowed per file until codec closes, never stored
    (19). The desktop app opens web links in the system browser through
    `POST /desktop/open-url` (http, https, mailto only), since WebView2
    would open a bare popup. Code blocks share the editor's colours
    (`lib/components/syntax.ts`). The hostile-Markdown cases run in a
    browser console for now; the frontend has no test runner yet
    (2026-10-31).
93. How 3.4.0 was built (90): placeholder commit SHAs, asked for on
    2026-10-31, joined Secrets & UUID as T1 rather than waiting for the
    generators of 3.7.0. Network and Text & data are tabbed tools like
    Time and Encode & hash; the Network tab that builds URLs is "URL
    builder" so it isn't taken for Encode & hash → URL. Network engines
    sit in `internal/netutil` (on `net/netip`, counts as decimal strings
    for IPv6) and `internal/httpkit` (its own shell word splitter and a
    small reader for literal JavaScript, no new dependency); their fuzz
    targets check round trips, and the curl one found seven edge cases
    before release. Text diff adds no engine: it uses `POST /compare`
    with two paste sides and the Compare view's TextDiff, which gained
    next and previous change for both. Name cases and rules live in
    `internal/names` beside "did you mean". Time zones and formats extend
    `internal/timeutil`; the overlap strip samples whole hours of the
    first zone. `codec auto` now runs the same utility detection as
    smart paste, which it had never done (2026-10-31).
94. Comfort comes next, as 3.5.0 (asked for 2026-10-31): bigger icons
    and controls through an Interface size setting (Comfortable is the
    new default, Compact keeps the old sizes), and Dusk, a third theme
    beside Dark and Light, which do not change. Dusk is colourful but
    soft: lower contrast than Dark for long days (body text about
    9–11:1, never under 4.5:1), pastel colours, no pure white. Colour
    has three roles kept apart: a hue per tool, a tone per action and
    the status colours. The later releases move up one: the update
    check and focus timer (85, 91) become 3.6.0, the JSON and table
    tools 3.7.0 and the generators 3.8.0 (90) (2026-10-31).
95. Midnight, a fourth theme in 3.5.0 (asked for 2026-10-31 after
    seeing Dusk): Dusk's icons, buttons, tabs and text, which the user
    likes best, on a darker blue background. It shares Dusk's token
    block and overrides only surfaces, borders and the main text, so
    the two can't drift apart; it obeys Dusk's contrast rules (text 7–12:1)
    (2026-10-31).
96. Wellness, a sidebar section, in 3.6.0 (asked for 2026-10-31, widening
    91): one tool, Focus & breaks, with a full focus timer (presets and
    custom lengths, rounds, a task label, today's totals) and break
    reminders that run on their own (eye, stretch, water, posture and
    custom; each with its interval, length, sound and a full-window,
    card or toast look, with guided breathing and look-far and stretch
    animations). It stays frontend only, except system notifications in
    the desktop app through the Wails notifications service already in
    the module. Unlike 91, a running timer and today's totals are kept
    in the browser's storage, so a reload doesn't lose them; still no
    history beyond today and nothing leaves the machine (2026-10-31).
97. Work tabs in 3.7.0 (asked for 2026-10-31): Smart paste, Base64 and
    Compare get a tab strip like the Log viewer's, several pastes or
    comparisons open at once, each tab with its own state. One shared
    tab strip and store, the Log viewer moved onto it, so they behave
    alike. Tabs live for the window only; nothing pasted is stored (19).
    It is T1, ahead of the JSON work, so Smart paste's new detection
    arrives already tabbed (2026-10-31).
98. Work tabs for the Ansible log tool and JSON & YAML too, in 3.7.0
    (asked for 2026-10-31, T6 and T7 before the release). Ansible: one
    log state per tab, as the Log viewer. JSON & YAML: two levels, the
    work tabs are documents and the sub-tabs (Format, Tree…) views of
    the current one; each document keeps its sub-tab and its own
    inputs; indent and sort stay shared preferences (2026-10-31).
99. 3.9.0 is Log to source and CI logs (agreed 2026-11-01), ahead of
    Kubernetes insight. A log line leads to the code that wrote it:
    clickable file and line references, a selection searched in the open
    folder, and a source finder built from the message's fixed parts.
    Results open in a Source drawer with a read-only peek inside the Log
    viewer first; a separate Open in Files button goes to the normal
    Files view only when wanted. Only the open folder is searched, with
    the Find in Files engine; `*.log` files are left out. The Log viewer
    gains pipeline (Azure DevOps, GitHub Actions, GitLab, Jenkins), build
    and infrastructure, and platform log formats. Logs are pasted or
    opened only: nothing fetched by URL, no tokens (3, 19) (2026-11-01).
100. File and folder icons like VS Code's Material Icon Theme (asked
    for 2026-11-03, 3.9.0 T7). The set's SVGs (MIT) are bundled, never
    fetched at runtime, and only the icons a tree shows are loaded. Its
    colours are its own, the one exception to "components use tokens";
    text, selection and backgrounds stay on tokens. codec's detected
    YAML types keep their logos over an extension icon. A Simple
    setting keeps the previous quiet icons (2026-11-03).
101. 3.8.1 is a patch release with a feature, against 73 (asked for
    2026-11-03): the Material file and folder icons (100) and top tabs
    in their tool's colour, released ahead of 3.9.0's log work. They
    change looks only, no data or behaviour. The icons are served from
    `public/file-icons` (never inlined into the bundle) and the name
    mapping is a chunk loaded on first use; folders use the set's
    `-open` icon when expanded (2026-11-03).
102. How 3.9.0 reads a log into source and steps (built 2026-11-06,
    under 99). References are found by pattern in `internal/logsrc`
    (pure) and matched to the folder by trailing path segments, rated
    exact, strong or possible; offsets go to the UI in UTF-16 units.
    Find source cuts a message at its variable parts and searches all
    fixed parts in one pass, then rates hits by what is around them
    (string, logging call, placeholder, other parts, field names; tests
    and docs lower); a wrapped error is searched layer by layer. In the
    reader, CI marks come first, then structured payloads, then platform
    and build lines, so text inside JSON never changes how it is read;
    each pattern sits behind a cheap test of the line's start. A step
    comes from the CI's sections, else its groups, else a build tool's
    module or task. The tools' own lines are output (folded), never
    dropped: every line stays in exactly one entry. A line's own source
    (syslog's app, an upstream) stays when no prefix gives one. Smart
    paste counts a step or a tool's line as a sign of a log (2026-11-06).
103. Code colours in 3.9.0 (asked for 2026-11-06, as T7): CodeMirror's
    legacy modes, line tokenisers already in the bundle's dependencies,
    over the full Lezer language packages: codec only shows files, so
    colours matter more than a parse tree, and no new package is
    downloaded. Each language is its own chunk, loaded the first time a
    file, code block or peek needs it; YAML and JSON keep their parsers.
    Code folds by indentation. One new token, --syn-func, for names
    being defined or called; the rest map onto the YAML tokens
    (keywords the purple of booleans, types the gold of tags). A Lezer
    package can replace one language later where folding by structure
    is worth it (2026-11-06).
104. 3.10.0 is one release (agreed 2026-11-06): Commands first, then
    Quote and Sanitize in Text & data, breaks that rest outside active
    hours, more sounds and five new themes. Commands is a Utilities
    tool that explains and builds commands two ways, with a cheat sheet
    searched by purpose; version 1 covers git, kubectl, helm, docker and
    compose, and about 35 Linux commands (others later). Its reference is
    codec's own words, embedded, checked against each tool's `--help`;
    the search is recipes, word roots and synonyms, not AI. Sanitize
    replaces each value by the same stand-in by default (masking is an
    option) and keeps nothing. At the start of active hours each break
    starts a fresh interval. All five themes (Paper, Forest, Rosé,
    Ocean, High contrast); the theme picker becomes a dropdown
    (2026-11-06).
105. The interface refresh is two patch releases, 3.10.1 and 3.10.2,
    against 73 (asked for 2026-11-12, after a review of the whole
    frontend): a refresh of what exists, not a redesign, frontend only.
    3.10.1 is the foundation every screen uses (tokens, shared parts,
    panes that resize, the shell); 3.10.2 the views, one area at a
    time. The tool hues show in Dark and Light too, restrained; type
    grows with Interface size; a pane's size is a display preference
    and is remembered, a tool's input still is not [19]. New features
    the review suggested wait under "Later" (2026-11-12).
106. Spectrum, the interface redesign, is two minor releases, 3.11.0
    and 3.12.0 (asked for 2026-11-27, from the owner's design canvas):
    the look redrawn, the information architecture kept, frontend
    only, so a minor release by 73 and not a major one; nothing
    breaks. Colours by option 3 of the canvas: Dark and Light take the
    Spectrum values, the Dusk family keeps today's, Paper, Mist and
    High contrast take its small tweaks; the contrast rules stay as
    they are. 3.11.0 is the system, the shell and the workspace;
    3.12.0 the lens views, logs, tools and wellness. Small additions
    the artboards show are in (a Problems summary, the cron week, the
    CIDR bit grid, Mermaid as PNG and the like); behaviour they don't
    show is not (2026-11-27).
107. 3.13.0 gathers small things from use (asked for 2026-12-04): the
    Outline count beside the key, a Durations tab in Time, the Git
    branch of the open folder, and scripts inside YAML highlighted in
    their own language. A minor release by 73, since three are new
    features. The branch is read from `.git/HEAD` without running git,
    so it works in the container image; no dirty-state marker, which
    would need git or the index (2026-12-04).
108. Replay (3.14.0, asked for 2027-01-01, from the owner's design
    canvas) plays an Argo run back. One player, shared by the Log viewer
    and the Argo view, and no new tool on the rail; the shared `Graph`
    extended, not copied. Argo only, from files the user gives: codec
    never asks the cluster [87]. A wait for a pod is an estimate, from
    its creation to its first log entry, and is always called one; from
    a log alone no result is claimed and no graph drawn. What-if sliders
    wait for later (2027-01-02).
