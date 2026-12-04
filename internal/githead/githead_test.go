package githead

import (
	"os"
	"path/filepath"
	"testing"
)

func write(t *testing.T, path, text string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(text), 0o644); err != nil {
		t.Fatal(err)
	}
}

func TestRead(t *testing.T) {
	root := t.TempDir()
	repo := filepath.Join(root, "repo")
	write(t, filepath.Join(repo, ".git", "HEAD"), "ref: refs/heads/feature/mab/v3.13.0\n")
	write(t, filepath.Join(repo, "charts", "shop", "Chart.yaml"), "name: shop\n")

	if got := Read(repo); got.Branch != "feature/mab/v3.13.0" {
		t.Errorf("repo root: %+v", got)
	}
	// A folder inside the repository finds it above.
	if got := Read(filepath.Join(repo, "charts", "shop")); got.Branch != "feature/mab/v3.13.0" {
		t.Errorf("subfolder: %+v", got)
	}
	// Not a repository.
	plain := filepath.Join(root, "plain")
	write(t, filepath.Join(plain, "a.yaml"), "a: 1\n")
	if got := Read(plain); got != (Head{}) {
		t.Errorf("plain folder: %+v", got)
	}
}

func TestDetachedAndWorktree(t *testing.T) {
	root := t.TempDir()
	main := filepath.Join(root, "main")
	write(t, filepath.Join(main, ".git", "HEAD"), "8ebff18c0a1b2c3d4e5f60718293a4b5c6d7e8f9\n")
	got := Read(main)
	if !got.Detached() || got.Commit != "8ebff18" {
		t.Errorf("detached: %+v", got)
	}

	// A worktree: .git is a file pointing into the main repository.
	wt := filepath.Join(root, "wt")
	write(t, filepath.Join(main, ".git", "worktrees", "wt", "HEAD"), "ref: refs/heads/fix/outline\n")
	write(t, filepath.Join(wt, ".git"), "gitdir: ../main/.git/worktrees/wt\n")
	if got := Read(wt); got.Branch != "fix/outline" {
		t.Errorf("worktree: %+v", got)
	}
}

func TestParse(t *testing.T) {
	for in, want := range map[string]Head{
		"ref: refs/heads/main":     {Branch: "main"},
		"ref:refs/heads/a/b":       {Branch: "a/b"},
		"ref: refs/remotes/x/main": {},
		"ref: refs/heads/":         {},
		"not a head":               {},
		"abc":                      {},
	} {
		if got := parse(in); got != want {
			t.Errorf("parse(%q) = %+v, want %+v", in, got, want)
		}
	}
}
