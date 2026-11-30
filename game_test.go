package main

import "testing"

func TestRecognizesPoE2Foreground(t *testing.T) {
	cases := []struct {
		exe, title string
		want       bool
	}{
		{`C:\SteamLibrary\steamapps\common\Path of Exile 2\PathOfExileSteam.exe`, "", true},
		{`D:\Games\Custom\PathOfExile_x64Steam.exe`, "Path of Exile 2", true},
		{`D:\Games\Custom\PathOfExile_x64.exe`, "Path of Exile 2: Forbidden Rites", true},
		{`D:\Games\Path of Exile\PathOfExileSteam.exe`, "Path of Exile", false},
		{`C:\Browser\Browser.exe`, "Path of Exile 2", false},
		{`D:\Games\Client\PathOfExile2.exe`, "", true},
	}
	for _, tc := range cases {
		if got := isPoE2(tc.exe, tc.title); got != tc.want {
			t.Errorf("isPoE2(%q, %q) = %t; want %t", tc.exe, tc.title, got, tc.want)
		}
	}
}
