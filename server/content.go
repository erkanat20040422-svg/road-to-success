package main

import (
	"embed"
	"io/fs"
	"sync"

	"careergame/prompts"
)

// Данные игры для промптов: копия shared/*.json, которую кладут make sync-data и Dockerfile.
//
//go:embed content/holland.json content/professions.json content/skills.json
var contentFS embed.FS

// defaultPrompts собирает Builder из встроенных данных один раз за процесс.
var defaultPrompts = sync.OnceValues(func() (*prompts.Builder, error) {
	sub, err := fs.Sub(contentFS, "content")
	if err != nil {
		return nil, err
	}
	c, err := prompts.LoadContent(sub)
	if err != nil {
		return nil, err
	}
	return prompts.New(c)
})
