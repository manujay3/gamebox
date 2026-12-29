package main

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"
)

func main() {
	clientID := os.Getenv("IGDB_CLIENT_ID")
	clientSecret := os.Getenv("IGDB_CLIENT_SECRET")
	if clientID == "" || clientSecret == "" {
		log.Fatal("Set IGDB_CLIENT_ID and IGDB_CLIENT_SECRET before running this command.")
	}

	// Give both requests a time limit so the command can't hang indefinitely.
	client := &http.Client{Timeout: 10 * time.Second}

	token, err := getAccessToken(client, clientID, clientSecret)
	if err != nil {
		log.Fatalf("Twitch token request failed: %v", err)
	}

	// Start with a fixed search and only ask for the fields we need to verify it.
	query := `search "Halo"; fields name; limit 5;`
	req, err := http.NewRequest(
		http.MethodPost,
		"https://api.igdb.com/v4/games",
		strings.NewReader(query),
	)
	if err != nil {
		log.Fatal(err)
	}

	req.Header.Set("Client-ID", clientID)
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", "text/plain")

	resp, err := client.Do(req)
	if err != nil {
		log.Fatalf("IGDB search failed: %v", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		log.Fatalf("IGDB search returned %s", resp.Status)
	}

	// IGDB includes the game ID in each result. Print only IDs and titles.
	var games []struct {
		ID   int    `json:"id"`
		Name string `json:"name"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&games); err != nil {
		log.Fatalf("Could not read IGDB results: %v", err)
	}

	fmt.Printf("IGDB returned %d games:\n", len(games))
	for _, game := range games {
		fmt.Printf("%d: %s\n", game.ID, game.Name)
	}
}

func getAccessToken(client *http.Client, clientID, clientSecret string) (string, error) {
	// Send credentials as form data and keep the returned token in memory.
	form := url.Values{
		"client_id":     {clientID},
		"client_secret": {clientSecret},
		"grant_type":    {"client_credentials"},
	}

	resp, err := client.PostForm("https://id.twitch.tv/oauth2/token", form)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("Twitch returned %s", resp.Status)
	}

	var result struct {
		AccessToken string `json:"access_token"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return "", err
	}
	if result.AccessToken == "" {
		return "", fmt.Errorf("Twitch response did not include an access token")
	}

	return result.AccessToken, nil
}