//go:build !windows

package main

func runDesktop(_ string) { waitForParent() }

func gameForeground() foregroundState { return foregroundState{} }
