package main

import (
	"encoding/json"
	"log"
	"net/http"
)

// Let the Expo web app read API responses during local development.
const webOrigin = "http://localhost:8081"

type Game struct {
	ID          string `json:"id"`
	Title       string `json:"title"`
	Year        int    `json:"year"`
	Genre       string `json:"genre"`
	Description string `json:"description"`
}

// Keep these IDs stable. The app uses them for URLs and saved activity.
var games = []Game{
	{
		ID:          "hades",
		Title:       "Hades",
		Year:        2020,
		Genre:       "Action roguelike",
		Description: "Fight your way out of the underworld and try different powers on each escape attempt.",
	},
	{
		ID:          "celeste",
		Title:       "Celeste",
		Year:        2018,
		Genre:       "Platformer",
		Description: "Help Madeline climb a mountain through levels built around precise jumps and dashes.",
	},
	{
		ID:          "portal-2",
		Title:       "Portal 2",
		Year:        2011,
		Genre:       "Puzzle",
		Description: "Solve puzzles with a portal gun in a solo campaign or a separate co-op campaign.",
	},
}

func main() {
	mux := http.NewServeMux()
	registerIGDBSearch(mux)

	// Quick check that the server is responding.
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"status":"ok"}`))
	})

	// Discover uses this route to load the full catalog.
	mux.HandleFunc("GET /games", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", webOrigin)
		w.Header().Set("Content-Type", "application/json")

		if err := json.NewEncoder(w).Encode(games); err != nil {
			log.Printf("Could not send the game catalog: %v", err)
		}
	})

	mux.HandleFunc("GET /games/{id}", func(w http.ResponseWriter, r *http.Request) {
		// Set this before looking up the game so Expo can also read a 404.
		w.Header().Set("Access-Control-Allow-Origin", webOrigin)
		id := r.PathValue("id")

		for _, game := range games {
			if game.ID == id {
				w.Header().Set("Content-Type", "application/json")

				if err := json.NewEncoder(w).Encode(game); err != nil {
					log.Printf("Could not send game details: %v", err)
				}
				return
			}
		}

		http.NotFound(w, r)
	})

	// The routes are registered. Now start listening for requests.
	log.Println("Starting GameBox API on http://localhost:8080")
	log.Fatal(http.ListenAndServe(":8080", mux))
}