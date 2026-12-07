import assert from 'node:assert/strict'
import { test } from 'node:test'
import { expressions, findScripts, interpreterLang } from './scripts.ts'

// Each script as [language, its text]; its ranges carry their newlines.
const found = (yaml) => findScripts(yaml).map((s) => [s.lang, s.ranges.map((r) => yaml.slice(r.from, r.to)).join('')])

test('GitHub run steps, in the step’s shell', () => {
  const y = `jobs:
  build:
    defaults:
      run:
        shell: bash
    steps:
      - run: npm ci
      - name: Windows
        shell: pwsh
        run: |
          Write-Host "\${{ github.ref }}"
          Get-ChildItem
      - shell: python
        run: print(1)
      - shell: cmd
        run: dir
      - run: |
          #!/usr/bin/env python3
          print(2)
`
  assert.deepEqual(found(y), [
    ['shell', 'npm ci'],
    ['powershell', 'Write-Host "${{ github.ref }}"\nGet-ChildItem'],
    ['python', 'print(1)'],
    ['python', '#!/usr/bin/env python3\nprint(2)'],
  ])
})

test('GitLab and Azure scripts, github-script, Azure tasks', () => {
  const y = `build:
  before_script:
    - apt-get update
  script:
    - make
    - |
      echo one
      echo two
steps:
  - pwsh: Get-Date
  - bash: echo hi
  - task: PowerShell@2
    inputs:
      targetType: inline
      script: Write-Output 1
  - task: AzureCLI@2
    inputs:
      scriptType: pscore
      inlineScript: az account show
  - uses: actions/github-script@v7
    with:
      script: core.info('x')
`
  assert.deepEqual(found(y), [
    ['shell', 'apt-get update'],
    ['shell', 'make'],
    ['shell', 'echo one\necho two'],
    ['powershell', 'Get-Date'],
    ['shell', 'echo hi'],
    ['powershell', 'Write-Output 1'],
    ['powershell', 'az account show'],
    ['javascript', "core.info('x')"],
  ])
})

test('Argo script templates and containers with sh -c', () => {
  const y = `templates:
  - name: py
    script:
      image: python:3.12
      command: [python]
      source: |
        import sys
        print(sys.argv)
  - name: by-image
    script:
      image: node:22
      source: console.log(1)
  - name: c
    container:
      image: alpine
      command: [sh, -c]
      args: ["echo {{inputs.parameters.msg}}"]
  - name: d
    container:
      command: ["/bin/bash", "-c", "set -e; ls"]
  - name: e
    container:
      command: [bash]
      args: ["-c", "pwd"]
`
  assert.deepEqual(found(y), [
    ['python', 'import sys\nprint(sys.argv)'],
    ['javascript', 'console.log(1)'],
    ['shell', 'echo {{inputs.parameters.msg}}'],
    ['shell', 'set -e; ls'],
    ['shell', 'pwd'],
  ])
})

test('Compose, Ansible and ConfigMap files of code', () => {
  const y = `services:
  web:
    command: npm start
    entrypoint: ["sh", "-c", "exec node app.js"]
    healthcheck:
      test: ["CMD-SHELL", "curl -f http://localhost"]
  db:
    healthcheck:
      test: pg_isready
tasks:
  - shell: ls -la
  - ansible.windows.win_shell: Get-Service
  - ansible.builtin.shell:
      cmd: whoami
data:
  entrypoint.sh: |
    #!/bin/sh
    exec "$@"
  main.py: |-
    print(3)
  settings.json: |
    {}
`
  assert.deepEqual(found(y), [
    ['shell', 'npm start'],
    ['shell', 'exec node app.js'],
    ['shell', 'curl -f http://localhost'],
    ['shell', 'pg_isready'],
    ['shell', 'ls -la'],
    ['powershell', 'Get-Service'],
    ['shell', 'whoami'],
    ['shell', '#!/bin/sh\nexec "$@"'],
    ['python', 'print(3)'],
  ])
})

test('leaves alone what is not a script', () => {
  const y = `name: x
spec:
  containers:
    - name: app
      command: [/app/server, --port, "8080"]
      args: [--verbose]
on:
  push:
    branches: [main]
`
  assert.deepEqual(found(y), [])
})

test('interpreters and expressions', () => {
  assert.equal(interpreterLang('/usr/bin/env python3'), 'python')
  assert.equal(interpreterLang('/bin/bash -e'), 'shell')
  assert.equal(interpreterLang('pwsh.exe'), 'powershell')
  assert.equal(interpreterLang('/app/server'), undefined)
  const t = 'echo ${{ a }} {{b}} $[[ inputs.x ]] $(c)'
  assert.deepEqual(expressions(t).map((r) => t.slice(r.from, r.to)), ['${{ a }}', '{{b}}', '$[[ inputs.x ]]'])
})

test('scriptOf answers for one node of a tree, as the editor asks', async () => {
  const { parser } = await import('@lezer/yaml')
  const { scriptOf } = await import('./scripts.ts')
  const y = `steps:
  - shell: pwsh
    run: |
      Get-Date
  - name: run
`
  const tree = parser.parse(y)
  const seen = []
  tree.iterate({
    enter(n) {
      const s = scriptOf(n.node, (a, b) => y.slice(a, b))
      if (s) seen.push([n.name, s.lang, y.slice(s.ranges[0].from, s.ranges[0].to)])
    },
  })
  // The block is a script; the key "run" and the value "run" are not.
  assert.deepEqual(seen, [['BlockLiteral', 'powershell', 'Get-Date']])
})

test('Argo args run in templateDefaults’ command when a template names none', () => {
  const y = `apiVersion: argoproj.io/v1alpha1
kind: WorkflowTemplate
metadata:
  name: t
spec:
  templateDefaults:
    container:
      command: ["/bin/bash", "-lc"]
  templates:
    - name: by-default
      container:
        args:
          - |
            set -eo pipefail
            echo "{{inputs.parameters.x}}"
    - name: own
      container:
        command: [/app/server]
        args: [--port, "8080"]
---
apiVersion: argoproj.io/v1alpha1
kind: Workflow
spec:
  templates:
    - name: other-document
      container:
        args: ["echo not a script here"]
`
  assert.deepEqual(found(y), [['shell', 'set -eo pipefail\necho "{{inputs.parameters.x}}"']])
  // A template on its own (the Argo pane's) with the command given.
  const t = `name: by-default
container:
  args:
    - |
      echo hi
`
  assert.deepEqual(findScripts(t, undefined, ['/bin/bash', '-lc']).map((s) => s.lang), ['shell'])
  assert.deepEqual(findScripts(t).map((s) => s.lang), [])
})

test('a blank line leaves no two ranges touching (CodeMirror loops on them)', () => {
  const y = `steps:
  - run: |
      echo one

      echo two


      echo three
`
  const [s] = findScripts(y)
  for (let i = 1; i < s.ranges.length; i++) assert.ok(s.ranges[i].from > s.ranges[i - 1].to, `ranges ${i - 1} and ${i} touch`)
  assert.equal(s.ranges.map((r) => y.slice(r.from, r.to)).join(''), 'echo one\n\necho two\n\n\necho three')
})
