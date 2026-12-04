package web

import (
	"io/fs"
	"testing"
)

// Dist читается и без собранного фронта (в git лежит dist/.gitkeep).
func TestDistReadable(t *testing.T) {
	if _, err := fs.ReadDir(Dist(), "."); err != nil {
		t.Fatalf("ReadDir(Dist()) = %v", err)
	}
}
