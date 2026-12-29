package main

import (
	"context"
	"encoding/json"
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
	"sort"
	"strconv"
	"time"
)

type connectionInfo struct {
	LocalURL    string   `json:"localUrl"`
	NetworkURLs []string `json:"networkUrls"`
}

func main() {
	rootFlag := flag.String("root", ".", "folder containing the offline site")
	openBrowserFlag := flag.Bool("open-browser", false, "open the app in the default browser")
	portFlag := flag.Int("port", 0, "TCP port to listen on; 0 chooses an available port")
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

	listener, err := net.Listen("tcp", net.JoinHostPort("0.0.0.0", strconv.Itoa(*portFlag)))
	if err != nil {
		log.Fatalf("Could not start the local server: %v", err)
	}
	port := listener.Addr().(*net.TCPAddr).Port
	info := getConnectionInfo(port)

	mux := http.NewServeMux()
	mux.HandleFunc("/__fieldnote/network", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		if err := json.NewEncoder(w).Encode(info); err != nil {
			log.Printf("Could not send connection details: %v", err)
		}
	})
	libraryRoot, libraryErr := ensureLibraryRoot(filepath.Dir(root))
	var library http.Handler
	if libraryErr != nil {
		log.Printf("The shared ABC library is unavailable: %v", libraryErr)
		library = http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			http.Error(w, "The shared ABC library is unavailable on this computer.", http.StatusServiceUnavailable)
		})
	} else {
		library = newLibraryHandler(libraryRoot)
	}
	mux.Handle("/__fieldnote/library", library)
	mux.Handle("/__fieldnote/library/", library)
	mux.Handle("/", http.FileServer(http.Dir(root)))
	server := &http.Server{
		Handler:           localNetworkOnly(localFiles(mux)),
		ReadHeaderTimeout: 10 * time.Second,
	}

	serverErrors := make(chan error, 1)
	go func() {
		serverErrors <- server.Serve(listener)
	}()

	appURL := info.LocalURL
	fmt.Printf("Fieldnote is available on this computer at %s\n", appURL)
	if len(info.NetworkURLs) > 0 {
		fmt.Println("Connect another device on the same local network:")
		for _, networkURL := range info.NetworkURLs {
			fmt.Printf("  %s\n", networkURL)
		}
	} else {
		fmt.Println("No private IPv4 network address was found. Check that Wi-Fi or Ethernet is connected.")
	}
	if libraryErr == nil {
		fmt.Printf("Shared ABC library folder: %s\n", libraryRoot)
	}
	fmt.Println("Use a trusted private network only. Do not expose this server to the public internet.")
	fmt.Println("Press Ctrl+C to stop the server.")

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

func getConnectionInfo(port int) connectionInfo {
	info := connectionInfo{
		LocalURL: fmt.Sprintf("http://127.0.0.1:%d/", port),
	}
	for _, address := range privateIPv4Addresses() {
		info.NetworkURLs = append(info.NetworkURLs, fmt.Sprintf("http://%s:%d/", address, port))
	}
	return info
}

func privateIPv4Addresses() []string {
	addresses, err := net.InterfaceAddrs()
	if err != nil {
		return nil
	}

	unique := make(map[string]struct{})
	for _, address := range addresses {
		var ip net.IP
		switch value := address.(type) {
		case *net.IPNet:
			ip = value.IP
		case *net.IPAddr:
			ip = value.IP
		}
		ip = ip.To4()
		if ip == nil || (!ip.IsPrivate() && !ip.IsLinkLocalUnicast()) {
			continue
		}
		unique[ip.String()] = struct{}{}
	}

	result := make([]string, 0, len(unique))
	for address := range unique {
		result = append(result, address)
	}
	sort.Strings(result)
	return result
}

func localNetworkOnly(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		host, _, err := net.SplitHostPort(r.RemoteAddr)
		ip := net.ParseIP(host)
		if err != nil || ip == nil || !isLocalNetworkIP(ip) {
			http.Error(w, "This server accepts connections only from this computer or a local network.", http.StatusForbidden)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func isLocalNetworkIP(ip net.IP) bool {
	if ipv4 := ip.To4(); ipv4 != nil {
		ip = ipv4
	}
	return ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast()
}

func localFiles(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		isLibraryMutation := r.URL.Path == "/__fieldnote/library/file" &&
			(r.Method == http.MethodPost || r.Method == http.MethodDelete)
		if r.Method != http.MethodGet && r.Method != http.MethodHead && !isLibraryMutation {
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
