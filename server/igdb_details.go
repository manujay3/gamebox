package main

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"
)

func registerIGDBDetails(mux *http.ServeMux, client *http.Client, clientID string, configured bool) {
	mux.HandleFunc("GET /games/igdb/{id}", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", webOrigin)

		// Parse the ID before adding it to the IGDB query.
		id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
		if err != nil || id <= 0 {
			http.Error(w, "Expected a positive IGDB game ID.", http.StatusBadRequest)
			return
		}

		if !configured {
			http.Error(w, "IGDB credentials are missing on the server.", http.StatusServiceUnavailable)
			return
		}

		query := fmt.Sprintf(
			"fields name,first_release_date,genres.name,summary; where id = %d; limit 1;",
			id,
		)
		req, err := http.NewRequestWithContext(
			r.Context(),
			http.MethodPost,
			"https://api.igdb.com/v4/games",
			strings.NewReader(query),
		)
		if err != nil {
			http.Error(w, "Could not build the IGDB request.", http.StatusInternalServerError)
			return
		}

		req.Header.Set("Client-ID", clientID)
		req.Header.Set("Content-Type", "text/plain")
		req.Header.Set("Accept", "application/json")

		// Reuse the authenticated client from search.
		resp, err := client.Do(req)
		if err != nil {
			http.Error(w, "Could not reach Twitch or IGDB.", http.StatusBadGateway)
			return
		}
		defer resp.Body.Close()

		if resp.StatusCode != http.StatusOK {
			log.Printf("IGDB details returned %s", resp.Status)
			http.Error(w, "IGDB details request failed.", http.StatusBadGateway)
			return
		}

		// IGDB returns an array even when we ask for a single game.
		var matches []struct {
			Name             string `json:"name"`
			FirstReleaseDate *int64 `json:"first_release_date"`
			Summary          string `json:"summary"`
			Genres           []struct {
				Name string `json:"name"`
			} `json:"genres"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&matches); err != nil {
			http.Error(w, "Could not read the IGDB result.", http.StatusBadGateway)
			return
		}
		if len(matches) == 0 {
			http.NotFound(w, r)
			return
		}

		match := matches[0]

		// A missing release date leaves the year at zero.
		year := 0
		if match.FirstReleaseDate != nil {
			year = time.Unix(*match.FirstReleaseDate, 0).UTC().Year()
		}

		var genres []string
		for _, genre := range match.Genres {
			genres = append(genres, genre.Name)
		}

		game := Game{
			// Keep IGDB IDs distinct from the sample IDs used by saved activity.
			ID:          fmt.Sprintf("igdb-%d", id),
			Title:       match.Name,
			Year:        year,
			Genre:       strings.Join(genres, ", "),
			Description: match.Summary,
		}

		w.Header().Set("Content-Type", "application/json")
		if err := json.NewEncoder(w).Encode(game); err != nil {
			log.Printf("Could not write game details: %v", err)
		}
	})
}