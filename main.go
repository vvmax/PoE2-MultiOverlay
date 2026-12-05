package main

import (
	"crypto/rand"
	"embed"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

//go:embed ui/*
var assets embed.FS

type foregroundState struct {
	Active bool `json:"active"`
	X      int  `json:"x"`
	Y      int  `json:"y"`
	Point  bool `json:"point"`
}

type logLine struct {
	ID   int    `json:"id"`
	Text string `json:"text"`
}

var logs struct {
	sync.Mutex
	Lines    []logLine
	Path     string
	Error    string
	Sequence int
}

func main() {
	dir, err := os.UserConfigDir()
	if err != nil {
		log.Fatal(err)
	}
	dir = filepath.Join(dir, "PoE2-All-in-One")
	if err := os.MkdirAll(dir, 0700); err != nil {
		log.Fatal(err)
	}
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		log.Fatal(err)
	}
	key := make([]byte, 24)
	if _, err := rand.Read(key); err != nil {
		log.Fatal(err)
	}
	token := hex.EncodeToString(key)
	address := "http://" + listener.Addr().String()
	stateFile := filepath.Join(dir, "state.json")
	mux := http.NewServeMux()
	mux.Handle("/ui/", staticUI())
	mux.HandleFunc("/api/", func(w http.ResponseWriter, r *http.Request) {
		if r.Host != listener.Addr().String() || r.Header.Get("X-Overlay-Key") != token {
			http.Error(w, "Forbidden", 403)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		switch {
		case r.URL.Path == "/api/state" && r.Method == "GET":
			data, err := os.ReadFile(stateFile)
			if os.IsNotExist(err) {
				data = []byte("{}")
				err = nil
			}
			if err != nil {
				http.Error(w, err.Error(), 500)
				return
			}
			w.Write(data)
		case r.URL.Path == "/api/state" && r.Method == "PUT":
			data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 8<<20))
			if err != nil || !json.Valid(data) {
				http.Error(w, "Invalid state", 400)
				return
			}
			f, err := os.CreateTemp(dir, "state-*.tmp")
			if err != nil {
				http.Error(w, err.Error(), 500)
				return
			}
			defer os.Remove(f.Name())
			_, err = f.Write(data)
			closeErr := f.Close()
			if err == nil {
				err = closeErr
			}
			if err == nil {
				err = os.Rename(f.Name(), stateFile)
			}
			if err != nil {
				http.Error(w, err.Error(), 500)
				return
			}
			fmt.Fprint(w, "{}")
		case r.URL.Path == "/api/config" && r.Method == "PUT":
			var config struct{ Path string }
			if json.NewDecoder(http.MaxBytesReader(w, r.Body, 16384)).Decode(&config) != nil {
				http.Error(w, "Invalid config", 400)
				return
			}
			logs.Lock()
			logs.Path = config.Path
			logs.Unlock()
			fmt.Fprint(w, "{}")
		case r.URL.Path == "/api/copy-item" && r.Method == "POST":
			json.NewEncoder(w).Encode(map[string]string{"status": copyHoveredItem(r.Context())})
		case r.URL.Path == "/api/foreground" && r.Method == "GET":
			json.NewEncoder(w).Encode(gameForeground())
		case r.URL.Path == "/api/events" && r.Method == "GET":
			logs.Lock()
			json.NewEncoder(w).Encode(map[string]any{"lines": logs.Lines, "logError": logs.Error})
			logs.Unlock()
		case r.URL.Path == "/api/rates" && r.Method == "GET":
			league := r.URL.Query().Get("league")
			kind := r.URL.Query().Get("type")
			if league == "" || len(league) > 100 || (kind != "Currency" && kind != "Fragments") {
				http.Error(w, "Invalid query", 400)
				return
			}
			if err := serveRates(w, league, kind); err != nil {
				http.Error(w, err.Error(), 502)
			}
		case r.URL.Path == "/api/trade" && r.Method == "POST":
			if err := serveTrade(w, r); err != nil {
				http.Error(w, err.Error(), 502)
			}
		case (r.URL.Path == "/api/trade/stats" || r.URL.Path == "/api/trade/leagues" || r.URL.Path == "/api/trade/items") && r.Method == "GET":
			if err := serveTradeData(w, filepath.Base(r.URL.Path)); err != nil {
				http.Error(w, err.Error(), 502)
			}
		case r.URL.Path == "/api/craft" && r.Method == "GET":
			if err := serveCraft(w, r); err != nil {
				http.Error(w, err.Error(), 502)
			}
		default:
			http.Error(w, "Unknown endpoint", 404)
		}
	})
	go func() { log.Print(http.Serve(listener, mux)) }()
	go tailLog()
	url := address + "/ui/#" + token
	fmt.Println(url)
	runDesktop(url)
}

func tailLog() {
	var path string
	var offset int64
	var pending string
	var previous os.FileInfo
	for range time.Tick(750 * time.Millisecond) {
		logs.Lock()
		current := logs.Path
		logs.Unlock()
		if current != path {
			path = current
			offset = 0
			pending = ""
			previous = nil
			logs.Lock()
			logs.Lines = nil
			logs.Error = ""
			logs.Unlock()
		}
		if path == "" {
			continue
		}
		file, err := os.Open(path)
		if err != nil {
			logs.Lock()
			logs.Error = err.Error()
			logs.Unlock()
			continue
		}
		info, err := file.Stat()
		if err != nil || !info.Mode().IsRegular() {
			file.Close()
			logs.Lock()
			logs.Error = "Client.txt must be a regular file"
			logs.Unlock()
			continue
		}
		initial := previous == nil
		if initial {
			offset = max(0, info.Size()-(64<<10))
		} else if !os.SameFile(previous, info) || info.Size() < offset {
			offset = 0
			pending = ""
		}
		previous = info
		_, err = file.Seek(offset, io.SeekStart)
		var data []byte
		if err == nil {
			data, err = io.ReadAll(io.LimitReader(file, 256<<10))
		}
		file.Close()
		logs.Lock()
		if err != nil {
			logs.Error = err.Error()
			logs.Unlock()
			continue
		}
		logs.Error = ""
		offset += int64(len(data))
		if initial {
			for _, line := range strings.Split(string(data), "\n") {
				if strings.Contains(line, "You have entered ") {
					pending = line + "\n"
				}
			}
			pending = appendLines(pending)
		} else {
			pending = appendLines(pending + string(data))
		}
		logs.Unlock()
	}
}

func waitForParent() {
	if os.Getenv("POE_OVERLAY_PARENT") != "" {
		var buf [1]byte
		_, _ = os.Stdin.Read(buf[:])
		return
	}
	for range time.Tick(time.Hour) {
	}
}

func staticUI() http.Handler {
	ui := http.FileServer(http.FS(assets))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Referrer-Policy", "no-referrer")
		switch filepath.Ext(r.URL.Path) {
		case ".js", ".mjs":
			w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
		case ".css":
			w.Header().Set("Content-Type", "text/css; charset=utf-8")
		case ".json":
			w.Header().Set("Content-Type", "application/json")
		}
		ui.ServeHTTP(w, r)
	})
}
