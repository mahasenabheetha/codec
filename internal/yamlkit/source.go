package yamlkit

import (
	"bytes"
	"sort"
	"unicode/utf8"
)

var bom = []byte{0xEF, 0xBB, 0xBF}

// stripBOM removes a leading UTF-8 byte-order mark. Editors and browser
// decoders hide it, so positions are reported without it too.
func stripBOM(src []byte) ([]byte, bool) {
	if bytes.HasPrefix(src, bom) {
		return src[len(bom):], true
	}
	return src, false
}

// lineIndex converts between byte offsets and line/column positions.
// Columns count runes, so non-ASCII text lines up with what an editor
// shows; a trailing \r (CRLF files) is not part of a line's text.
type lineIndex struct {
	src    []byte
	starts []int // byte offset where each line begins; starts[0] == 0
	// marks is the byte offset of every markEvery-th rune of src, kept
	// only when a line is long. JSON is often one line for the whole file,
	// and counting its columns from the line's start for every value takes
	// time in the square of its length.
	marks []int
}

const markEvery = 256

func newLineIndex(src []byte) *lineIndex {
	li := &lineIndex{src: src, starts: []int{0}}
	start, long := 0, false
	for i, b := range src {
		if b == '\n' {
			long = long || i-start > 4*markEvery
			start = i + 1
			li.starts = append(li.starts, start)
		}
	}
	if long || len(src)-start > 4*markEvery {
		for off, n := 0, 0; off < len(src); n++ {
			if n%markEvery == 0 {
				li.marks = append(li.marks, off)
			}
			_, size := utf8.DecodeRune(src[off:])
			off += size
		}
	}
	return li
}

// runes counts the runes of src before offset; only with marks.
func (li *lineIndex) runes(offset int) int {
	k := sort.SearchInts(li.marks, offset+1) - 1 // the last mark at or before offset
	return k*markEvery + utf8.RuneCount(li.src[li.marks[k]:offset])
}

func (li *lineIndex) lines() int { return len(li.starts) }

// pos converts a byte offset into a Pos.
func (li *lineIndex) pos(offset int) Pos {
	offset = max(0, min(offset, len(li.src)))
	// The line is the last start at or before offset.
	i := sort.Search(len(li.starts), func(i int) bool { return li.starts[i] > offset }) - 1
	return Pos{Offset: offset, Line: i + 1, Col: li.col(li.starts[i], offset)}
}

// col is the column of offset on the line that begins at start.
func (li *lineIndex) col(start, offset int) int {
	if li.marks != nil && offset-start > 2*markEvery {
		return li.runes(offset) - li.runes(start) + 1
	}
	return utf8.RuneCount(li.src[start:offset]) + 1
}

// at converts a 1-based line and rune column into a Pos, clamping to
// the line's end.
func (li *lineIndex) at(line, col int) Pos {
	line = max(1, min(line, len(li.starts)))
	off := li.starts[line-1]
	end := len(li.src)
	if line < len(li.starts) {
		end = li.starts[line] - 1
	}
	c := 1
	if li.marks != nil && col > 2*markEvery {
		// Start from the last mark before the column, if it is on this line.
		before := li.runes(off)
		if k := min((before+col-1)/markEvery, len(li.marks)-1); li.marks[k] > off && li.marks[k] <= end {
			off, c = li.marks[k], k*markEvery-before+1
		} else if li.marks[k] > end {
			return li.pos(end)
		}
	}
	for ; c < col && off < end; c++ {
		_, size := utf8.DecodeRune(li.src[off:end])
		off += size
	}
	return li.pos(off)
}

// span builds a Range from byte offsets.
func (li *lineIndex) span(start, end int) Range {
	return Range{Start: li.pos(start), End: li.pos(end)}
}
