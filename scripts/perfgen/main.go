// Command perfgen writes the performance fixtures scripts/perf.sh times:
// a 10k-file repo, a 5 MB YAML file, a chart that renders 500
// documents and a 100k-line log (budgets: design/architecture.md, "Performance").
//
//	go run ./scripts/perfgen DIR
package main

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/goccy/go-yaml"
)

func must(err error) {
	if err != nil {
		panic(err)
	}
}

func write(p, s string) {
	must(os.MkdirAll(filepath.Dir(p), 0o755))
	must(os.WriteFile(p, []byte(s), 0o644))
}

func deployment(name string, i int) string {
	return fmt.Sprintf(`apiVersion: apps/v1
kind: Deployment
metadata:
  name: %[1]s
  labels:
    app.kubernetes.io/name: %[1]s
    team: team-%[2]d
spec:
  replicas: %[3]d
  selector:
    matchLabels:
      app.kubernetes.io/name: %[1]s
  template:
    metadata:
      labels:
        app.kubernetes.io/name: %[1]s
    spec:
      securityContext:
        runAsNonRoot: true
      containers:
        - name: app
          image: registry.example.com/%[1]s:1.%[2]d.0
          ports:
            - name: http
              containerPort: 8080
          env:
            - name: LOG_LEVEL
              value: info
            - name: SERVICE_NAME
              value: %[1]s
          readinessProbe:
            httpGet:
              path: /healthz
              port: http
          resources:
            requests:
              cpu: 100m
              memory: 128Mi
            limits:
              memory: 256Mi
`, name, i%50, 1+i%5)
}

func service(name string) string {
	return fmt.Sprintf(`apiVersion: v1
kind: Service
metadata:
  name: %[1]s
spec:
  selector:
    app.kubernetes.io/name: %[1]s
  ports:
    - name: http
      port: 80
      targetPort: http
`, name)
}

func main() {
	root := os.Args[1]

	// 10k files: 1,000 services × 10 files (6 YAML, 4 other).
	repo := filepath.Join(root, "repo10k")
	for i := range 1000 {
		name := fmt.Sprintf("svc-%04d", i)
		d := filepath.Join(repo, "services", fmt.Sprintf("group-%02d", i/40), name)
		write(filepath.Join(d, "deploy", "deployment.yaml"), deployment(name, i))
		write(filepath.Join(d, "deploy", "service.yaml"), service(name))
		write(filepath.Join(d, "deploy", "kustomization.yaml"), "resources:\n  - deployment.yaml\n  - service.yaml\n")
		write(filepath.Join(d, "config.yaml"), fmt.Sprintf("name: %s\nfeatures:\n  a: true\n  b: false\nlimits:\n  rps: %d\n", name, i))
		write(filepath.Join(d, ".github", "workflows", "ci.yml"), "on: [push]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v5\n      - run: make test\n")
		write(filepath.Join(d, "compose.yaml"), fmt.Sprintf("services:\n  %s:\n    image: %s:dev\n    ports:\n      - \"8080\"\n", name, name))
		write(filepath.Join(d, "README.md"), "# "+name+"\n\nA service.\n")
		write(filepath.Join(d, "main.go"), "package main\n\nfunc main() {}\n")
		write(filepath.Join(d, "go.mod"), "module example.com/"+name+"\n\ngo 1.26\n")
		write(filepath.Join(d, "Makefile"), "test:\n\tgo test ./...\n")
	}

	// A 100k-line ECS log for the Log viewer, one error in 50.
	var lg strings.Builder
	for i := range 100_000 {
		level, status := "info", 200+i%3*100
		if i%50 == 0 {
			level = "error"
		}
		fmt.Fprintf(&lg, `{"@timestamp":"2026-10-22T10:%02d:%02d.%03dZ","log.level":"%s","message":"handled request %d","ecs.version":"1.6.0","service.name":"orders","http":{"request":{"method":"GET"},"response":{"status_code":%d}},"url.path":"/api/orders/%d","event.duration":%d,"trace.id":"4bf92f3577b34da6a3ce929d0e0e%04d"}`+"\n",
			i/1000%60, i/17%60, i%1000, level, i, status, i, i*1000, i%10000)
	}
	write(filepath.Join(root, "logs", "app.ndjson"), lg.String())

	// An Argo run of 2,000 nodes: twenty loops of 99 items, one after another.
	var wf, next strings.Builder
	wf.WriteString("kind: Workflow\nmetadata: {name: big-run}\nstatus:\n  nodes:\n    w: {id: w, name: big-run, type: DAG, phase: Succeeded, children: [g0]}\n")
	for g := range 20 {
		next.Reset()
		if g < 19 {
			fmt.Fprintf(&next, ", children: [g%d]", g+1)
		}
		at := func(s int) string { return fmt.Sprintf("2026-12-01T10:%02d:%02dZ", g*2+s/60, s%60) }
		var items []string
		for i := range 99 {
			items = append(items, fmt.Sprintf("g%d-%d", g, i))
			fmt.Fprintf(&wf, "    g%d-%d: {id: g%d-%d, boundaryID: w, name: \"big-run.task-%d(%d:x)\", displayName: \"task-%d(%d:x)\", type: Pod, templateName: work, phase: Succeeded, startedAt: %q, finishedAt: %q%s}\n",
				g, i, g, i, g, i, g, i, at(i/10), at(60+i%50), next.String())
		}
		fmt.Fprintf(&wf, "    g%d: {id: g%d, boundaryID: w, name: big-run.task-%d, displayName: task-%d, type: TaskGroup, phase: Succeeded, startedAt: %q, finishedAt: %q, children: [%s]}\n",
			g, g, g, g, at(0), at(110), strings.Join(items, ", "))
	}
	wf.WriteString("  phase: Succeeded\n")
	request := func(name, text string) { // as the browser sends it
		body, err := json.Marshal(map[string]string{"text": text})
		if err != nil {
			panic(err)
		}
		write(filepath.Join(root, "argo", name), string(body))
	}
	request("run.json", wf.String())
	// The same as JSON on one line, which is how Argo compresses it.
	line, err := yaml.YAMLToJSON([]byte(wf.String()))
	if err != nil {
		panic(err)
	}
	request("run-line.json", strings.TrimSpace(string(line)))

	// A 5 MB file: Deployments and Services in one multi-document file.
	var b strings.Builder
	for i := 0; b.Len() < 5<<20; i++ {
		name := fmt.Sprintf("big-%05d", i)
		if i > 0 {
			b.WriteString("---\n")
		}
		b.WriteString(deployment(name, i))
		b.WriteString("---\n")
		b.WriteString(service(name))
	}
	write(filepath.Join(root, "big", "big.yaml"), b.String())

	// A chart rendering 500 documents: a Deployment and a Service for
	// each of 250 values entries.
	chart := filepath.Join(root, "chart500", "many")
	write(filepath.Join(chart, "Chart.yaml"), "apiVersion: v2\nname: many\nversion: 1.0.0\n")
	var v strings.Builder
	v.WriteString("image: registry.example.com/app\nservices:\n")
	for i := range 250 {
		fmt.Fprintf(&v, "  - name: app-%03d\n    replicas: %d\n    port: %d\n", i, 1+i%3, 8000+i)
	}
	write(filepath.Join(chart, "values.yaml"), v.String())
	write(filepath.Join(chart, "templates", "apps.yaml"), `{{- range .Values.services }}
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ .name }}
  labels:
    app.kubernetes.io/name: {{ .name }}
    app.kubernetes.io/instance: {{ $.Release.Name }}
spec:
  replicas: {{ .replicas }}
  selector:
    matchLabels:
      app.kubernetes.io/name: {{ .name }}
  template:
    metadata:
      labels:
        app.kubernetes.io/name: {{ .name }}
    spec:
      containers:
        - name: app
          image: "{{ $.Values.image }}:{{ $.Chart.Version }}"
          ports:
            - name: http
              containerPort: {{ .port }}
          resources:
            requests: {cpu: 50m, memory: 64Mi}
            limits: {memory: 128Mi}
---
apiVersion: v1
kind: Service
metadata:
  name: {{ .name }}
spec:
  selector:
    app.kubernetes.io/name: {{ .name }}
  ports:
    - name: http
      port: 80
      targetPort: http
{{- end }}
`)
	fmt.Println("done")
}
