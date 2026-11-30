package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"
)

const craftOrigin = "https://repoe-fork.github.io/poe2/"

type craftBase struct {
	Name      string   `json:"name"`
	Domain    string   `json:"domain"`
	Class     string   `json:"item_class"`
	DropLevel int      `json:"drop_level"`
	Released  string   `json:"release_state"`
	Implicits []string `json:"implicits,omitempty"`
	Tags      []string `json:"tags"`
}
type craftMod struct {
	Name        string   `json:"name"`
	Text        string   `json:"text"`
	Groups      []string `json:"groups"`
	Level       int      `json:"required_level"`
	Domain      string   `json:"domain"`
	Side        string   `json:"generation_type"`
	EssenceOnly bool     `json:"is_essence_only"`
	Spawn       []struct {
		Tag    string `json:"tag"`
		Weight int    `json:"weight"`
	} `json:"spawn_weights"`
}
type modRow struct {
	Name  string `json:"name"`
	Text  string `json:"text"`
	Side  string `json:"side"`
	Group string `json:"group"`
	Level int    `json:"level"`
}

var craftData struct {
	sync.Mutex
	Bases   map[string]craftBase
	Mods    map[string]craftMod
	Updated time.Time
}
var gameMarkup = regexp.MustCompile(`\[(?:[^\[\]\|]+\|)?([^\[\]\|]+)\]`)

func serveCraft(w http.ResponseWriter, r *http.Request) error {
	search := strings.TrimSpace(r.URL.Query().Get("base"))
	if search == "" || len(search) > 160 {
		return fmt.Errorf("enter an item base")
	}
	craftData.Lock()
	defer craftData.Unlock()
	if craftData.Bases == nil {
		data, err := request("GET", craftOrigin+"base_items.json", nil)
		if err != nil {
			return err
		}
		if err = json.Unmarshal(data, &craftData.Bases); err != nil {
			craftData.Bases = nil
			return err
		}
	}
	candidates := make(map[string]craftBase)
	matches := make(map[string]craftBase)
	for _, base := range craftData.Bases {
		if base.Released != "released" || base.Name == "" {
			continue
		}
		if strings.EqualFold(base.Name, search) {
			matches[base.Class+base.Name] = base
		}
		if strings.Contains(strings.ToLower(base.Name), strings.ToLower(search)) {
			candidates[base.Name] = base
		}
	}
	if len(matches) != 1 {
		options := make([]string, 0, len(candidates))
		for name := range candidates {
			options = append(options, name)
		}
		sort.Strings(options)
		if len(options) > 30 {
			options = options[:30]
		}
		return json.NewEncoder(w).Encode(map[string]any{"suggestions": options})
	}
	var base craftBase
	for _, match := range matches {
		base = match
	}
	if craftData.Mods == nil {
		data, err := request("GET", craftOrigin+"mods.json", nil)
		if err != nil {
			return err
		}
		if err = json.Unmarshal(data, &craftData.Mods); err != nil {
			craftData.Mods = nil
			return err
		}
		craftData.Updated = time.Now()
	}
	tags := make(map[string]bool)
	for _, tag := range base.Tags {
		tags[tag] = true
	}
	rows := make([]modRow, 0)
	for _, mod := range craftData.Mods {
		if mod.Domain != base.Domain || mod.EssenceOnly || (mod.Side != "prefix" && mod.Side != "suffix") || mod.Text == "" {
			continue
		}
		for _, weight := range mod.Spawn {
			if !tags[weight.Tag] {
				continue
			}
			if weight.Weight > 0 {
				rows = append(rows, modRow{mod.Name, gameMarkup.ReplaceAllString(mod.Text, "$1"), mod.Side, strings.Join(mod.Groups, " / "), mod.Level})
			}
			break
		}
	}
	sort.Slice(rows, func(i, j int) bool {
		if rows[i].Side != rows[j].Side {
			return rows[i].Side < rows[j].Side
		}
		if rows[i].Group != rows[j].Group {
			return rows[i].Group < rows[j].Group
		}
		if rows[i].Level != rows[j].Level {
			return rows[i].Level > rows[j].Level
		}
		if rows[i].Text != rows[j].Text {
			return rows[i].Text < rows[j].Text
		}
		return rows[i].Name < rows[j].Name
	})
	implicits := make([]string, 0, len(base.Implicits))
	for _, id := range base.Implicits {
		if mod, ok := craftData.Mods[id]; ok && mod.Text != "" {
			implicits = append(implicits, gameMarkup.ReplaceAllString(mod.Text, "$1"))
		}
	}
	return json.NewEncoder(w).Encode(map[string]any{"base": base, "mods": rows, "implicit": implicits, "updated": craftData.Updated})
}
