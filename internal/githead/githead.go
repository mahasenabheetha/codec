// Package githead tells which Git branch a folder is on, by reading
// .git/HEAD: no git program is run, so it works in the container image
// too (decision 107). It reads nothing else: no index, no refs, no
// remote, so it can't say whether the work tree has changes.
package githead

import (
	"bytes"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

// Head is where a repository's HEAD points. Zero when the folder is not
// in a repository.
type Head struct {
	// Branch is the checked-out branch, e.g. "main" or "feature/x".
	Branch string `json:"branch,omitempty"`
	// Commit is the short hash when HEAD is detached (no branch).
	Commit string `json:"commit,omitempty"`
}

// Detached is true when HEAD names a commit, not a branch.
func (h Head) Detached() bool { return h.Branch == "" && h.Commit != "" }

var hash = regexp.MustCompile(`^[0-9a-f]{40}([0-9a-f]{24})?$`)

// Read finds the repository dir is in (dir itself or a folder above it)
// and returns its HEAD. A worktree's or submodule's .git file is
// followed to its git directory. Zero Head when there is none, or when
// HEAD can't be read.
func Read(dir string) Head {
	gitDir := find(dir)
	if gitDir == "" {
		return Head{}
	}
	b, err := readSmall(filepath.Join(gitDir, "HEAD"))
	if err != nil {
		return Head{}
	}
	return parse(string(bytes.TrimSpace(b)))
}

func parse(s string) Head {
	if ref, ok := strings.CutPrefix(s, "ref:"); ok {
		ref = strings.TrimSpace(ref)
		if b, ok := strings.CutPrefix(ref, "refs/heads/"); ok && b != "" {
			return Head{Branch: b}
		}
		return Head{}
	}
	if hash.MatchString(s) {
		return Head{Commit: s[:7]}
	}
	return Head{}
}

// find returns the git directory for dir: the nearest .git folder, or
// the folder a .git file points to ("gitdir: ..."), going up from dir.
func find(dir string) string {
	dir, err := filepath.Abs(dir)
	if err != nil {
		return ""
	}
	for {
		p := filepath.Join(dir, ".git")
		if fi, err := os.Stat(p); err == nil {
			if fi.IsDir() {
				return p
			}
			if b, err := readSmall(p); err == nil {
				if target, ok := strings.CutPrefix(strings.TrimSpace(string(b)), "gitdir:"); ok {
					target = strings.TrimSpace(target)
					if !filepath.IsAbs(target) {
						target = filepath.Join(dir, target)
					}
					return filepath.Clean(target)
				}
			}
			return ""
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			return ""
		}
		dir = parent
	}
}

// readSmall reads at most 4 KiB: HEAD and .git files are one line.
func readSmall(p string) ([]byte, error) {
	f, err := os.Open(p)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	return io.ReadAll(io.LimitReader(f, 4096))
}
