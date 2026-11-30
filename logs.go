package main

import "strings"

func appendLines(content string) string {
	parts := strings.Split(content, "\n")
	for _, line := range parts[:len(parts)-1] {
		line = strings.TrimSpace(line)
		if len(line) > 4096 || !(strings.Contains(line, "You have entered ") || strings.Contains(line, "Generating level ") || strings.Contains(line, "@From ") || strings.Contains(line, " has been slain")) {
			continue
		}
		logs.Sequence++
		logs.Lines = append(logs.Lines, logLine{logs.Sequence, line})
	}
	if len(logs.Lines) > 500 {
		logs.Lines = append([]logLine(nil), logs.Lines[len(logs.Lines)-500:]...)
	}
	tail := parts[len(parts)-1]
	if len(tail) > 4096 {
		return ""
	}
	return tail
}
