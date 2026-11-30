package main

import (
	"path"
	"strings"
)

func isPoE2(image, title string) bool {
	image = strings.ToLower(strings.ReplaceAll(image, `\`, "/"))
	exe := path.Base(image)
	switch exe {
	case "pathofexile2.exe", "pathofexile2steam.exe", "pathofexile2_x64.exe", "pathofexile2_x64steam.exe", "pathofexile2epic.exe", "pathofexile2_x64epic.exe":
		return true
	}
	if !strings.HasPrefix(exe, "pathofexile") || !strings.HasSuffix(exe, ".exe") {
		return false
	}
	if strings.Contains(image, "/path of exile 2/") {
		return true
	}
	title = strings.ToLower(strings.TrimSpace(title))
	return title == "path of exile 2" || strings.HasPrefix(title, "path of exile 2 ") || strings.HasPrefix(title, "path of exile 2:")
}
