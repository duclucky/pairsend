package escrow

import "testing"

func TestBoundary(t *testing.T) {
	if expired(19, 20) || !expired(20, 20) || !expired(21, 20) {
		t.Fatal("the deadline belongs exclusively to the sender")
	}
}

func TestCanonical(t *testing.T) {
	if canonical("ab", "c") == canonical("a", "bc") || canonical("a", "bc") != "1:a2:bc" {
		t.Fatal("fields need byte length framing")
	}
}
