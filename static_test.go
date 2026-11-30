package main

import (
	"mime"
	"net/http/httptest"
	"testing"
)

func TestStaticScriptsIgnoreSystemMIMEOverrides(t *testing.T) {
	for _, extension := range []string{".js", ".mjs"} {
		original := mime.TypeByExtension(extension)
		t.Cleanup(func() { _ = mime.AddExtensionType(extension, original) })
		if err := mime.AddExtensionType(extension, "text/plain"); err != nil {
			t.Fatal(err)
		}
	}
	for _, file := range []string{"startup.js", "app.mjs", "domain.mjs", "data.mjs", "english.mjs"} {
		response := httptest.NewRecorder()
		staticUI().ServeHTTP(response, httptest.NewRequest("GET", "/ui/"+file, nil))
		if response.Code != 200 || response.Header().Get("Content-Type") != "text/javascript; charset=utf-8" {
			t.Errorf("%s: status %d, type %q", file, response.Code, response.Header().Get("Content-Type"))
		}
	}
}
