package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"unicode"
	"unicode/utf8"
)

const maxLibraryFileBytes = 10 << 20

const (
	libraryRoute     = "/__fieldnote/library"
	libraryFileRoute = "/__fieldnote/library/file"
)

type libraryEntry struct {
	Name       string `json:"name"`
	Size       int64  `json:"size"`
	ModifiedAt string `json:"modifiedAt"`
}

type libraryListing struct {
	Files     []libraryEntry `json:"files"`
	CanManage bool           `json:"canManage"`
}

type libraryHandler struct {
	root string
}

func ensureLibraryRoot(bundleRoot string) (string, error) {
	absoluteBundleRoot, err := filepath.Abs(bundleRoot)
	if err != nil {
		return "", fmt.Errorf("resolve bundle folder: %w", err)
	}
	resolvedBundleRoot, err := filepath.EvalSymlinks(absoluteBundleRoot)
	if err != nil {
		return "", fmt.Errorf("resolve bundle folder: %w", err)
	}

	libraryRoot := filepath.Join(resolvedBundleRoot, "library")
	info, err := os.Lstat(libraryRoot)
	if errors.Is(err, os.ErrNotExist) {
		if err := os.Mkdir(libraryRoot, 0700); err != nil && !errors.Is(err, os.ErrExist) {
			return "", fmt.Errorf("create library folder: %w", err)
		}
		info, err = os.Lstat(libraryRoot)
	}
	if err != nil {
		return "", fmt.Errorf("inspect library folder: %w", err)
	}
	if info.Mode()&os.ModeSymlink != 0 {
		return "", errors.New("library folder cannot be a symbolic link")
	}
	if !info.IsDir() {
		return "", errors.New("library path is not a folder")
	}

	resolvedLibraryRoot, err := filepath.EvalSymlinks(libraryRoot)
	if err != nil {
		return "", fmt.Errorf("resolve library folder: %w", err)
	}
	if filepath.Dir(resolvedLibraryRoot) != resolvedBundleRoot {
		return "", errors.New("library folder must remain beside the offline site")
	}
	return resolvedLibraryRoot, nil
}

func newLibraryHandler(root string) http.Handler {
	return &libraryHandler{root: root}
}

func (h *libraryHandler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	switch r.URL.Path {
	case libraryRoute:
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			http.Error(w, "Method not allowed.", http.StatusMethodNotAllowed)
			return
		}
		h.list(w, r)
	case libraryFileRoute:
		switch r.Method {
		case http.MethodGet, http.MethodHead:
			h.download(w, r)
		case http.MethodPost:
			h.upload(w, r)
		case http.MethodDelete:
			h.delete(w, r)
		default:
			http.Error(w, "Method not allowed.", http.StatusMethodNotAllowed)
		}
	default:
		http.NotFound(w, r)
	}
}

func (h *libraryHandler) list(w http.ResponseWriter, r *http.Request) {
	directoryEntries, err := os.ReadDir(h.root)
	if err != nil {
		http.Error(w, "The shared ABC library could not be read.", http.StatusInternalServerError)
		return
	}

	files := make([]libraryEntry, 0, len(directoryEntries))
	for _, directoryEntry := range directoryEntries {
		name := directoryEntry.Name()
		if !isValidLibraryName(name) || directoryEntry.Type()&os.ModeSymlink != 0 || directoryEntry.IsDir() {
			continue
		}
		info, err := directoryEntry.Info()
		if err != nil || !info.Mode().IsRegular() {
			continue
		}
		files = append(files, libraryEntry{
			Name:       name,
			Size:       info.Size(),
			ModifiedAt: info.ModTime().UTC().Format("2006-01-02T15:04:05Z"),
		})
	}

	sort.Slice(files, func(i, j int) bool {
		return strings.ToLower(files[i].Name) < strings.ToLower(files[j].Name)
	})
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	if r.Method == http.MethodHead {
		w.WriteHeader(http.StatusOK)
		return
	}
	if err := json.NewEncoder(w).Encode(libraryListing{
		Files:     files,
		CanManage: requestIsLoopback(r),
	}); err != nil {
		return
	}
}

func (h *libraryHandler) download(w http.ResponseWriter, r *http.Request) {
	name, ok := requestedLibraryName(w, r)
	if !ok {
		return
	}
	path, info, err := h.regularFile(name)
	if errors.Is(err, os.ErrNotExist) {
		http.NotFound(w, r)
		return
	}
	if err != nil {
		http.Error(w, "The requested library entry is not a regular ABC file.", http.StatusBadRequest)
		return
	}

	file, err := os.Open(path)
	if err != nil {
		http.Error(w, "The requested ABC file could not be opened.", http.StatusInternalServerError)
		return
	}
	defer file.Close()
	openedInfo, err := file.Stat()
	if err != nil || !os.SameFile(info, openedInfo) {
		http.Error(w, "The requested ABC file changed while it was opening.", http.StatusConflict)
		return
	}

	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	w.Header().Set("Content-Disposition", mime.FormatMediaType("attachment", map[string]string{"filename": name}))
	http.ServeContent(w, r, name, info.ModTime(), file)
}

func (h *libraryHandler) upload(w http.ResponseWriter, r *http.Request) {
	if !requestIsLoopback(r) {
		http.Error(w, "Only the computer running Fieldnote can add library files.", http.StatusForbidden)
		return
	}
	name, ok := requestedLibraryName(w, r)
	if !ok {
		return
	}
	if r.ContentLength > maxLibraryFileBytes {
		http.Error(w, "ABC files must be 10 MB or smaller.", http.StatusRequestEntityTooLarge)
		return
	}

	content, err := io.ReadAll(io.LimitReader(r.Body, maxLibraryFileBytes+1))
	if err != nil {
		http.Error(w, "The ABC file could not be read.", http.StatusBadRequest)
		return
	}
	if len(content) > maxLibraryFileBytes {
		http.Error(w, "ABC files must be 10 MB or smaller.", http.StatusRequestEntityTooLarge)
		return
	}
	if len(content) == 0 || !utf8.Valid(content) || bytes.IndexByte(content, 0) >= 0 {
		http.Error(w, "Choose a non-empty UTF-8 ABC text file.", http.StatusUnsupportedMediaType)
		return
	}

	if h.hasNameIgnoringCase(name) {
		http.Error(w, "A file with that name already exists in the library.", http.StatusConflict)
		return
	}
	path := filepath.Join(h.root, name)
	file, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err != nil {
		if errors.Is(err, os.ErrExist) {
			http.Error(w, "A file with that name already exists in the library.", http.StatusConflict)
			return
		}
		http.Error(w, "The ABC file could not be saved to the library.", http.StatusInternalServerError)
		return
	}
	writeErr := writeAndClose(file, content)
	if writeErr != nil {
		_ = os.Remove(path)
		http.Error(w, "The ABC file could not be saved to the library.", http.StatusInternalServerError)
		return
	}
	w.WriteHeader(http.StatusCreated)
}

func (h *libraryHandler) delete(w http.ResponseWriter, r *http.Request) {
	if !requestIsLoopback(r) {
		http.Error(w, "Only the computer running Fieldnote can remove library files.", http.StatusForbidden)
		return
	}
	name, ok := requestedLibraryName(w, r)
	if !ok {
		return
	}
	path, _, err := h.regularFile(name)
	if errors.Is(err, os.ErrNotExist) {
		http.NotFound(w, r)
		return
	}
	if err != nil {
		http.Error(w, "The requested library entry is not a regular ABC file.", http.StatusBadRequest)
		return
	}
	if err := os.Remove(path); err != nil {
		http.Error(w, "The ABC file could not be removed from the library.", http.StatusInternalServerError)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *libraryHandler) regularFile(name string) (string, os.FileInfo, error) {
	if !isValidLibraryName(name) {
		return "", nil, errors.New("invalid library filename")
	}
	path := filepath.Join(h.root, name)
	info, err := os.Lstat(path)
	if err != nil {
		return "", nil, err
	}
	if info.Mode()&os.ModeSymlink != 0 || !info.Mode().IsRegular() {
		return "", nil, errors.New("library entry is not a regular file")
	}
	resolved, err := filepath.EvalSymlinks(path)
	if err != nil {
		return "", nil, err
	}
	relative, err := filepath.Rel(h.root, resolved)
	if err != nil || relative != name {
		return "", nil, errors.New("library entry is outside the library folder")
	}
	return path, info, nil
}

func (h *libraryHandler) hasNameIgnoringCase(name string) bool {
	entries, err := os.ReadDir(h.root)
	if err != nil {
		return false
	}
	for _, entry := range entries {
		if strings.EqualFold(entry.Name(), name) {
			return true
		}
	}
	return false
}

func requestedLibraryName(w http.ResponseWriter, r *http.Request) (string, bool) {
	name := r.URL.Query().Get("name")
	if !isValidLibraryName(name) {
		http.Error(w, "Choose a valid .abc filename.", http.StatusBadRequest)
		return "", false
	}
	return name, true
}

func isValidLibraryName(name string) bool {
	if name == "" || len(name) > 240 || !utf8.ValidString(name) || strings.TrimSpace(name) != name {
		return false
	}
	if name == "." || name == ".." || strings.HasPrefix(name, ".") || strings.HasSuffix(name, ".") {
		return false
	}
	if strings.ContainsAny(name, `/\<>:"|?*`) {
		return false
	}
	for _, character := range name {
		if unicode.IsControl(character) {
			return false
		}
	}
	if !strings.EqualFold(filepath.Ext(name), ".abc") {
		return false
	}
	base := strings.ToUpper(strings.SplitN(name, ".", 2)[0])
	switch base {
	case "CON", "PRN", "AUX", "NUL",
		"COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8", "COM9",
		"LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9":
		return false
	}
	return true
}

func requestIsLoopback(r *http.Request) bool {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return false
	}
	ip := net.ParseIP(host)
	if ip == nil {
		return false
	}
	if ipv4 := ip.To4(); ipv4 != nil {
		ip = ipv4
	}
	return ip.IsLoopback()
}

func writeAndClose(file *os.File, content []byte) error {
	if _, err := file.Write(content); err != nil {
		_ = file.Close()
		return err
	}
	if err := file.Sync(); err != nil {
		_ = file.Close()
		return err
	}
	return file.Close()
}
