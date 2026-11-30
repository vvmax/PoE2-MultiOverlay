package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"sync"
	"time"
)

const tradeOrigin = "https://www.pathofexile.com"

var upstream = &http.Client{Timeout: 12 * time.Second}
var lookup sync.Mutex
var lastTrade time.Time
var cooldown time.Time
var ratesLock sync.Mutex
var cachedRates = map[string]rateEntry{}

type rateEntry struct {
	data []byte
	time time.Time
}

var statsLock sync.Mutex
var cachedTradeData = map[string]rateEntry{}

func request(method, address string, body []byte) ([]byte, error) {
	req, err := http.NewRequest(method, address, bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "PoE2-All-in-One/1.0 (desktop companion)")
	req.Header.Set("Accept", "application/json")
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	resp, err := upstream.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return nil, fmt.Errorf("source returned HTTP %d", resp.StatusCode)
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, 32<<20))
	if err != nil || !json.Valid(data) {
		return nil, fmt.Errorf("invalid source response")
	}
	return data, nil
}

func serveRates(w http.ResponseWriter, league, kind string) error {
	ratesLock.Lock()
	defer ratesLock.Unlock()
	key := league + "\x00" + kind
	entry := cachedRates[key]
	if time.Since(entry.time) > 5*time.Minute {
		data, err := request("GET", "https://poe.ninja/poe2/api/economy/exchange/current/overview?"+url.Values{"league": {league}, "type": {kind}}.Encode(), nil)
		if err != nil && entry.data == nil {
			return err
		}
		if err == nil {
			entry = rateEntry{data, time.Now()}
			if len(cachedRates) >= 32 {
				cachedRates = map[string]rateEntry{}
			}
			cachedRates[key] = entry
		}
	}
	return json.NewEncoder(w).Encode(map[string]any{"data": json.RawMessage(entry.data), "updated": entry.time})
}
func serveTradeData(w http.ResponseWriter, kind string) error {
	statsLock.Lock()
	defer statsLock.Unlock()
	entry := cachedTradeData[kind]
	ttl := 24 * time.Hour
	if kind == "leagues" {
		ttl = 10 * time.Minute
	}
	if time.Since(entry.time) > ttl {
		data, err := request("GET", tradeOrigin+"/api/trade2/data/"+kind, nil)
		if err != nil && entry.data == nil {
			return err
		}
		if err == nil {
			entry = rateEntry{data, time.Now()}
			cachedTradeData[kind] = entry
		}
	}
	_, err := w.Write(entry.data)
	return err
}

var searchIdentifier = regexp.MustCompile("^[A-Za-z0-9_-]+$")
var listingIdentifier = regexp.MustCompile("^[A-Fa-f0-9]{8,128}$")

func serveTrade(w http.ResponseWriter, r *http.Request) error {
	var input struct {
		League string
		Query  json.RawMessage
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 32<<10)).Decode(&input) != nil || input.League == "" || len(input.League) > 100 || !json.Valid(input.Query) {
		return fmt.Errorf("invalid trade search")
	}
	if !lookup.TryLock() {
		return fmt.Errorf("another trade search is running")
	}
	defer lookup.Unlock()
	if time.Now().Before(cooldown) || time.Since(lastTrade) < 4*time.Second {
		return fmt.Errorf("wait before another search")
	}
	lastTrade = time.Now()
	data, err := request("POST", tradeOrigin+"/api/trade2/search/poe2/"+url.PathEscape(input.League), input.Query)
	if err != nil {
		if strings.Contains(err.Error(), "HTTP 429") {
			cooldown = time.Now().Add(time.Minute)
		}
		return err
	}
	var result struct {
		ID     string
		Result []string
		Total  int
	}
	if json.Unmarshal(data, &result) != nil || len(result.ID) > 6000 || !searchIdentifier.MatchString(result.ID) {
		return fmt.Errorf("search URL unavailable")
	}
	ids := make([]string, 0, 10)
	for _, id := range result.Result {
		if listingIdentifier.MatchString(id) {
			ids = append(ids, id)
		}
		if len(ids) == 10 {
			break
		}
	}
	var listings json.RawMessage
	var warning string
	if len(ids) > 0 {
		fetched, err := request("GET", tradeOrigin+"/api/trade2/fetch/"+strings.Join(ids, ",")+"?query="+url.QueryEscape(result.ID)+"&realm=poe2", nil)
		if err == nil {
			listings = fetched
		} else {
			warning = err.Error()
			if strings.Contains(warning, "HTTP 429") {
				cooldown = time.Now().Add(time.Minute)
			}
		}
	}
	return json.NewEncoder(w).Encode(map[string]any{"url": tradeOrigin + "/trade2/search/poe2/" + url.PathEscape(input.League) + "/" + result.ID, "total": result.Total, "listings": listings, "warning": warning})
}
