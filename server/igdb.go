package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"strings"
	"time"
	"unicode/utf8"

	"golang.org/x/oauth2"
	"golang.org/x/oauth2/clientcredentials"
)

func registerIGDBSearch(mux *http.ServeMux) {
	clientID := os.Getenv("IGDB_CLIENT_ID")
	clientSecret := os.Getenv("IGDB_CLIENT_SECRET")

	// Set up one client for the server so searches can reuse its Twitch token.
	config := clientcredentials.Config{
		ClientID:     clientID,
		ClientSecret: clientSecret,
		TokenURL:     "https://id.twitch.tv/oauth2/token",
		AuthStyle:    oauth2.AuthStyleInParams,
	}
	ctx := context.WithValue(
		context.Background(),
		oauth2.HTTPClient,
		&http.Client{Timeout: 10 * time.Second},
	)
	client := config.Client(ctx)
	client.Timeout = 10 * time.Second
	registerIGDBDetails(mux, client, clientID, clientID != "" && clientSecret != "")

	mux.HandleFunc("GET /games/search", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", webOrigin)

		// Keep the title inside IGDB's quoted search string.
		title := r.URL.Query().Get("q")
		title = strings.NewReplacer(`"`, " ", `\`, " ").Replace(title)
		title = strings.Join(strings.Fields(title), " ")

		if title == "" || utf8.RuneCountInString(title) > 100 {
			http.Error(w, "Enter a search from 1 to 100 characters.", http.StatusBadRequest)
			return
		}

		if clientID == "" || clientSecret == "" {
			http.Error(w, "IGDB credentials are missing on the server.", http.StatusServiceUnavailable)
			return
		}

		// Return up to 20 matches for now. The client can add paging later.
		query := fmt.Sprintf(`search "%s"; fields name,cover.image_id; limit 20;`, title,)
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

		resp, err := client.Do(req)
		if err != nil {
			http.Error(w, "Could not reach Twitch or IGDB.", http.StatusBadGateway)
			return
		}
		defer resp.Body.Close()

		if resp.StatusCode != http.StatusOK {
			log.Printf("IGDB search returned %s", resp.Status)
			http.Error(w, "IGDB search failed.", http.StatusBadGateway)
			return
		}

		// Start with the two fields we verified in the terminal test.
		results := make([]struct {
			ID    int    `json:"id"`
			Name  string `json:"name"`
			Cover *struct {
				ImageID string `json:"image_id"`
			} `json:"cover,omitempty"`
		}, 0)

		if err := json.NewDecoder(resp.Body).Decode(&results); err != nil {
			http.Error(w, "Could not read the IGDB results.", http.StatusBadGateway)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		if err := json.NewEncoder(w).Encode(results); err != nil {
			log.Printf("Could not write search results: %v", err)
		}
	})
}