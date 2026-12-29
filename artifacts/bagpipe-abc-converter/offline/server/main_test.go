package main

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestLocalNetworkOnlyFiltersRemoteAddresses(t *testing.T) {
	handler := localNetworkOnly(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	}))

	tests := []struct {
		name       string
		remoteAddr string
		wantStatus int
	}{
		{name: "loopback", remoteAddr: "127.0.0.1:1234", wantStatus: http.StatusNoContent},
		{name: "private wifi", remoteAddr: "192.168.1.25:1234", wantStatus: http.StatusNoContent},
		{name: "private ethernet", remoteAddr: "10.0.0.12:1234", wantStatus: http.StatusNoContent},
		{name: "link local", remoteAddr: "169.254.12.5:1234", wantStatus: http.StatusNoContent},
		{name: "public address", remoteAddr: "8.8.8.8:1234", wantStatus: http.StatusForbidden},
		{name: "invalid address", remoteAddr: "not-an-address", wantStatus: http.StatusForbidden},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			request := httptest.NewRequest(http.MethodGet, "/", nil)
			request.RemoteAddr = test.remoteAddr
			recorder := httptest.NewRecorder()

			handler.ServeHTTP(recorder, request)

			if recorder.Code != test.wantStatus {
				t.Fatalf("got status %d, want %d", recorder.Code, test.wantStatus)
			}
		})
	}
}
