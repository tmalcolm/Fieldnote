package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

func TestEnsureLibraryRootCreatesDedicatedFolder(t *testing.T) {
	bundleRoot := t.TempDir()

	libraryRoot, err := ensureLibraryRoot(bundleRoot)
	if err != nil {
		t.Fatalf("ensureLibraryRoot returned an error: %v", err)
	}
	if libraryRoot != filepath.Join(bundleRoot, "library") {
		t.Fatalf("got library folder %q, want it beside the offline site", libraryRoot)
	}
	info, err := os.Stat(libraryRoot)
	if err != nil {
		t.Fatalf("could not stat library folder: %v", err)
	}
	if !info.IsDir() {
		t.Fatal("library path is not a directory")
	}
}

func TestEnsureLibraryRootRejectsSymbolicLink(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("creating symbolic links may require elevated privileges on Windows")
	}

	bundleRoot := t.TempDir()
	outsideRoot := t.TempDir()
	if err := os.Symlink(outsideRoot, filepath.Join(bundleRoot, "library")); err != nil {
		t.Fatalf("create symbolic link: %v", err)
	}
	if _, err := ensureLibraryRoot(bundleRoot); err == nil {
		t.Fatal("expected a symbolic-link library folder to be rejected")
	}
}

func TestLibraryHandlerAllowsNetworkReadAndHostOnlyChanges(t *testing.T) {
	libraryRoot, err := ensureLibraryRoot(t.TempDir())
	if err != nil {
		t.Fatalf("ensureLibraryRoot returned an error: %v", err)
	}
	handler := newLibraryHandler(libraryRoot)
	content := "X:1\nT:Shared tune\nM:4/4\nL:1/8\nK:D\nDEFG|\n"

	remoteUpload := sendLibraryRequest(handler, http.MethodPost, libraryFileURL("remote.abc"), "192.168.1.25:4000", content)
	if remoteUpload.Code != http.StatusForbidden {
		t.Fatalf("remote upload status = %d, want %d", remoteUpload.Code, http.StatusForbidden)
	}

	hostUpload := sendLibraryRequest(handler, http.MethodPost, libraryFileURL("shared.abc"), "127.0.0.1:4000", content)
	if hostUpload.Code != http.StatusCreated {
		t.Fatalf("host upload status = %d, want %d; body: %s", hostUpload.Code, http.StatusCreated, hostUpload.Body.String())
	}

	remoteListing := sendLibraryRequest(handler, http.MethodGet, libraryRoute, "192.168.1.25:4000", "")
	if remoteListing.Code != http.StatusOK {
		t.Fatalf("remote listing status = %d, want %d", remoteListing.Code, http.StatusOK)
	}
	var listing libraryListing
	if err := json.Unmarshal(remoteListing.Body.Bytes(), &listing); err != nil {
		t.Fatalf("decode library listing: %v", err)
	}
	if listing.CanManage {
		t.Fatal("network client must not be allowed to manage the library")
	}
	if len(listing.Files) != 1 || listing.Files[0].Name != "shared.abc" {
		t.Fatalf("unexpected library listing: %+v", listing.Files)
	}

	download := sendLibraryRequest(handler, http.MethodGet, libraryFileURL("shared.abc"), "192.168.1.25:4000", "")
	if download.Code != http.StatusOK || download.Body.String() != content {
		t.Fatalf("remote download status/body = %d/%q", download.Code, download.Body.String())
	}
	if !strings.Contains(download.Header().Get("Content-Disposition"), "shared.abc") {
		t.Fatalf("download is missing its filename header: %q", download.Header().Get("Content-Disposition"))
	}

	remoteDelete := sendLibraryRequest(handler, http.MethodDelete, libraryFileURL("shared.abc"), "192.168.1.25:4000", "")
	if remoteDelete.Code != http.StatusForbidden {
		t.Fatalf("remote delete status = %d, want %d", remoteDelete.Code, http.StatusForbidden)
	}
	hostDelete := sendLibraryRequest(handler, http.MethodDelete, libraryFileURL("shared.abc"), "127.0.0.1:4000", "")
	if hostDelete.Code != http.StatusNoContent {
		t.Fatalf("host delete status = %d, want %d; body: %s", hostDelete.Code, http.StatusNoContent, hostDelete.Body.String())
	}
}

func TestLibraryHandlerRejectsTraversalAndDoesNotListOtherFiles(t *testing.T) {
	bundleRoot := t.TempDir()
	libraryRoot, err := ensureLibraryRoot(bundleRoot)
	if err != nil {
		t.Fatalf("ensureLibraryRoot returned an error: %v", err)
	}
	if err := os.WriteFile(filepath.Join(bundleRoot, "outside.abc"), []byte("private"), 0600); err != nil {
		t.Fatalf("write outside file: %v", err)
	}
	if err := os.WriteFile(filepath.Join(libraryRoot, "readme.txt"), []byte("not a score"), 0600); err != nil {
		t.Fatalf("write non-ABC file: %v", err)
	}
	if err := os.WriteFile(filepath.Join(libraryRoot, "inside.abc"), []byte("X:1\nK:C\nC|\n"), 0600); err != nil {
		t.Fatalf("write ABC file: %v", err)
	}
	if err := os.Mkdir(filepath.Join(libraryRoot, "folder.abc"), 0700); err != nil {
		t.Fatalf("create directory: %v", err)
	}
	handler := newLibraryHandler(libraryRoot)

	traversal := sendLibraryRequest(handler, http.MethodGet, libraryFileURL("../outside.abc"), "192.168.1.25:4000", "")
	if traversal.Code != http.StatusBadRequest {
		t.Fatalf("traversal request status = %d, want %d", traversal.Code, http.StatusBadRequest)
	}
	listingResponse := sendLibraryRequest(handler, http.MethodGet, libraryRoute, "192.168.1.25:4000", "")
	var listing libraryListing
	if err := json.Unmarshal(listingResponse.Body.Bytes(), &listing); err != nil {
		t.Fatalf("decode library listing: %v", err)
	}
	if len(listing.Files) != 1 || listing.Files[0].Name != "inside.abc" {
		t.Fatalf("listing exposed non-ABC files or folders: %+v", listing.Files)
	}
}

func TestLibraryHandlerSkipsSymbolicLinks(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("creating symbolic links may require elevated privileges on Windows")
	}

	bundleRoot := t.TempDir()
	libraryRoot, err := ensureLibraryRoot(bundleRoot)
	if err != nil {
		t.Fatalf("ensureLibraryRoot returned an error: %v", err)
	}
	outsideFile := filepath.Join(bundleRoot, "outside.abc")
	if err := os.WriteFile(outsideFile, []byte("outside"), 0600); err != nil {
		t.Fatalf("write outside file: %v", err)
	}
	if err := os.Symlink(outsideFile, filepath.Join(libraryRoot, "linked.abc")); err != nil {
		t.Fatalf("create ABC symbolic link: %v", err)
	}

	handler := newLibraryHandler(libraryRoot)
	listingResponse := sendLibraryRequest(handler, http.MethodGet, libraryRoute, "192.168.1.25:4000", "")
	var listing libraryListing
	if err := json.Unmarshal(listingResponse.Body.Bytes(), &listing); err != nil {
		t.Fatalf("decode library listing: %v", err)
	}
	if len(listing.Files) != 0 {
		t.Fatalf("symbolic-linked file appeared in library listing: %+v", listing.Files)
	}
	download := sendLibraryRequest(handler, http.MethodGet, libraryFileURL("linked.abc"), "192.168.1.25:4000", "")
	if download.Code != http.StatusBadRequest {
		t.Fatalf("symbolic-link download status = %d, want %d", download.Code, http.StatusBadRequest)
	}
}

func TestIsValidLibraryName(t *testing.T) {
	validNames := []string{"Amazing Grace.abc", "piobaireachd-1.ABC", "Ceòl.abc"}
	for _, name := range validNames {
		if !isValidLibraryName(name) {
			t.Errorf("expected %q to be accepted", name)
		}
	}

	invalidNames := []string{
		"", ".", "..", "../outside.abc", `..\outside.abc`,
		"folder/song.abc", "song.txt", ".hidden.abc", "CON.abc",
		"bad:name.abc", "trailing.abc.",
	}
	for _, name := range invalidNames {
		if isValidLibraryName(name) {
			t.Errorf("expected %q to be rejected", name)
		}
	}
}

func sendLibraryRequest(handler http.Handler, method, target, remoteAddr, body string) *httptest.ResponseRecorder {
	request := httptest.NewRequest(method, target, strings.NewReader(body))
	request.RemoteAddr = remoteAddr
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)
	return recorder
}

func libraryFileURL(name string) string {
	return libraryFileRoute + "?name=" + url.QueryEscape(name)
}
