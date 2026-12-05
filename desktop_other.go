//go:build !windows

package main

import "context"

func runDesktop(_ string) { waitForParent() }

func gameForeground() foregroundState { return foregroundState{} }

func copyHoveredItem(_ context.Context) string { return "inactive" }
