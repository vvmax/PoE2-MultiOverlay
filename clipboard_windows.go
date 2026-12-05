package main

import (
	"context"
	"sync"
	"time"
	"unsafe"
)

var sendInput = user32.NewProc("SendInput")
var asyncKeyState = user32.NewProc("GetAsyncKeyState")
var clipboardSequence = user32.NewProc("GetClipboardSequenceNumber")
var itemCopy sync.Mutex

// INPUT has a 32-byte union after its aligned type field on Windows x64.
type keyboardInput struct {
	kind        uint32
	_           uint32
	key, scan   uint16
	flags, time uint32
	extra       uintptr
	_           uint64
}

func copyHoveredItem(ctx context.Context) string {
	if !itemCopy.TryLock() {
		return "busy"
	}
	defer itemCopy.Unlock()
	if sendInput.Find() != nil || asyncKeyState.Find() != nil || clipboardSequence.Find() != nil || !gameForeground().Active {
		return "inactive"
	}
	target, _, _ := foregroundWindow.Call()
	if !waitForCopy(ctx, 750*time.Millisecond, func() bool {
		for _, key := range []uintptr{0x10, 0x11, 0x12, 0x5b, 0x5c, 0x43} {
			state, _, _ := asyncKeyState.Call(key)
			if state&0x8000 != 0 {
				return false
			}
		}
		return true
	}) {
		return "keys-held"
	}
	current, _, _ := foregroundWindow.Call()
	if ctx.Err() != nil || target != current || !gameForeground().Active {
		return "inactive"
	}

	before, _, _ := clipboardSequence.Call()
	const keyboard = 1
	const keyUp = 2
	inputs := [...]keyboardInput{
		{kind: keyboard, key: 0x11},
		{kind: keyboard, key: 0x43},
		{kind: keyboard, key: 0x43, flags: keyUp},
		{kind: keyboard, key: 0x11, flags: keyUp},
	}
	sent, _, _ := sendInput.Call(uintptr(len(inputs)), uintptr(unsafe.Pointer(&inputs[0])), unsafe.Sizeof(inputs[0]))
	if sent != uintptr(len(inputs)) {
		if sent > 0 {
			release := inputs[2:]
			sendInput.Call(uintptr(len(release)), uintptr(unsafe.Pointer(&release[0])), unsafe.Sizeof(release[0]))
		}
		return "blocked"
	}
	if !waitForCopy(ctx, 650*time.Millisecond, func() bool {
		sequence, _, _ := clipboardSequence.Call()
		return sequence != before
	}) {
		return "empty"
	}
	current, _, _ = foregroundWindow.Call()
	if current != target {
		return "inactive"
	}
	return "copied"
}

func waitForCopy(ctx context.Context, timeout time.Duration, condition func() bool) bool {
	ctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	tick := time.NewTicker(15 * time.Millisecond)
	defer tick.Stop()
	for ctx.Err() == nil {
		if condition() {
			return true
		}
		select {
		case <-ctx.Done():
			return false
		case <-tick.C:
		}
	}
	return false
}
