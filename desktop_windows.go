package main

import (
	"syscall"
	"unsafe"
)

var user32 = syscall.NewLazyDLL("user32.dll")
var kernel32 = syscall.NewLazyDLL("kernel32.dll")
var foregroundWindow = user32.NewProc("GetForegroundWindow")
var getWindowText = user32.NewProc("GetWindowTextW")
var getWindowRect = user32.NewProc("GetWindowRect")
var setDPIContext = user32.NewProc("SetProcessDpiAwarenessContext")
var getWindowProcess = user32.NewProc("GetWindowThreadProcessId")
var openProcess = kernel32.NewProc("OpenProcess")
var queryImage = kernel32.NewProc("QueryFullProcessImageNameW")
var foregroundAvailable bool

func init() {
	for _, proc := range []*syscall.LazyProc{foregroundWindow, getWindowProcess, openProcess, queryImage, getWindowText, getWindowRect} {
		if proc.Find() != nil {
			return
		}
	}
	foregroundAvailable = true
	if setDPIContext.Find() == nil {
		setDPIContext.Call(^uintptr(3))
	}
}

func gameForeground() foregroundState {
	if !foregroundAvailable {
		return foregroundState{}
	}
	window, _, _ := foregroundWindow.Call()
	if window == 0 {
		return foregroundState{}
	}
	var pid uint32
	getWindowProcess.Call(window, uintptr(unsafe.Pointer(&pid)))
	handle, _, _ := openProcess.Call(0x1000, 0, uintptr(pid))
	if handle == 0 {
		return foregroundState{}
	}
	defer syscall.CloseHandle(syscall.Handle(handle))
	var name [1024]uint16
	size := uint32(len(name))
	ok, _, _ := queryImage.Call(handle, 0, uintptr(unsafe.Pointer(&name[0])), uintptr(unsafe.Pointer(&size)))
	if ok == 0 {
		return foregroundState{}
	}
	var title [256]uint16
	getWindowText.Call(window, uintptr(unsafe.Pointer(&title[0])), uintptr(len(title)))
	if !isPoE2(syscall.UTF16ToString(name[:size]), syscall.UTF16ToString(title[:])) {
		return foregroundState{}
	}
	var rect struct{ Left, Top, Right, Bottom int32 }
	ok, _, _ = getWindowRect.Call(window, uintptr(unsafe.Pointer(&rect)))
	if ok == 0 {
		return foregroundState{Active: true}
	}
	return foregroundState{Active: true, X: int(rect.Left + (rect.Right-rect.Left)/2), Y: int(rect.Top + (rect.Bottom-rect.Top)/2), Point: true}
}
func runDesktop(_ string) { waitForParent() }
