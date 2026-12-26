package main

import (
	"context"
	"flag"
	"fmt"
	"log"
	"mime"
	"net"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"runtime"
	"time"
)

func main() {
	rootFlag := flag.String("root", ".", "folder containing the offline site")
	openBrowserFlag := flag.Bool("open-browser", false, "open the app in the default browser")
	flag.Parse()

	root, err := filepath.Abs(*rootFlag)
	if err != nil {
		log.Fatalf("Could not resolve the offline site folder: %v", err)
	}
	if info, err := os.Stat(filepath.Join(root, "index.html")); err != nil || info.IsDir() {
		log.Fatalf("The offline site has no index.html: %s", root)
	}

	_ = mime.AddExtensionType(".wasm", "application/wasm")
	_ = mime.AddExtensionType(".mjs", "text/javascript; charset=utf-8")
	_ = mime.AddExtensionType(".py", "text/plain; charset=utf-8")

	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		log.Fatalf("Could not start the local server: %v", err)
	}

	mux := http.NewServeMux()
	mux.Handle("/", localFiles(http.FileServer(http.Dir(root))))
	server := &http.Server{
		Handler:           mux,
		ReadHeaderTimeout: 10 * time.Second,
	}

	serverErrors := make(chan error, 1)
	go func() {
		serverErrors <- server.Serve(listener)
	}()

	appURL := "http://" + listener.Addr().String() + "/"
	fmt.Printf("Bagpipe ABC Converter is available at %s\n", appURL)
	fmt.Println("This server listens only on this computer. Press Ctrl+C to stop it.")

	if *openBrowserFlag {
		if err := openBrowser(appURL); err != nil {
			fmt.Printf("The browser could not be opened automatically: %v\nOpen this address manually: %s\n", err, appURL)
		}
	}

	interrupt := make(chan os.Signal, 1)
	signal.Notify(interrupt, os.Interrupt)
	select {
	case <-interrupt:
		fmt.Println("\nStopping the local server.")
	case err := <-serverErrors:
		if err != nil && err != http.ErrServerClosed {
			log.Fatalf("The local server stopped unexpectedly: %v", err)
		}
		return
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := server.Shutdown(ctx); err != nil {
		log.Printf("The local server did not shut down cleanly: %v", err)
	}
}

func localFiles(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			http.Error(w, "Only GET and HEAD requests are supported.", http.StatusMethodNotAllowed)
			return
		}
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cache-Control", "no-store")
		next.ServeHTTP(w, r)
	})
}

func openBrowser(target string) error {
	var command *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		command = exec.Command("rundll32", "url.dll,FileProtocolHandler", target)
	case "darwin":
		command = exec.Command("open", target)
	case "linux":
		command = exec.Command("xdg-open", target)
	default:
		return fmt.Errorf("automatic browser launch is not supported on %s", runtime.GOOS)
	}
	return command.Start()
}
