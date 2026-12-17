package escrow

import (
 "testing"
 "strconv"
 "strings"
)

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

// Local codec and pagination checks. No bank writes or external calls.
func TestMixedPages(t *testing.T) {
	if len(pageHeader) != pageSize*4 {
		t.Fatal("wrong offset table size")
	}
	const sender = "g1ghr0ew8cm530t8rfrh7k6dfl23c6umstjhk7jr"
	const recipient = "g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg"
	const key = "123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0"
	const max = "9223372036854775807"
	const common = sender+"|"+recipient+"|"
	for i := 1; i <= 37; i++ {
		count++
		fields := "1|99|"
		if i%2 == 0 {
			fields = max+"|"+max+"|"
		}
		appendRow(i, "L"+common+fields+key+"|"+strconv.Itoa(i-1))
		indexPayment(address(sender), i)
	}
	if Receipt(0) != "" || Receipt(-1) != "" || Receipt(38) != "" {
		t.Fatal("unknown record crossed a page boundary")
	}
	for i := 37; i > 0; i-- {
		p := readPayment(i)
		if p.from != address(sender) || p.to != address(recipient) || p.via != i-1 || p.key != key || p.status != "locked" {
			t.Fatal("row decoding failed")
		}
		if i%2 == 0 {
			if num(p.amount) != max || num(p.cutoff) != max {
				t.Fatal("loss of precision")
			}
			settle(i, "R")
		} else {
			if p.amount != 1 || p.cutoff != 99 {
				t.Fatal("wrong numbers")
			}
			settle(i, "P")
		}
	}
	for i := 1; i <= 37; i++ {
		want := common+"1|99|"+key+"|paid|"
		if i%2 == 0 {
			want = common+max+"|"+max+"|"+key+"|refunded|"
		}
		if Receipt(i) != strconv.Itoa(i)+"|"+want+strconv.Itoa(i-1) {
			t.Fatal("settlement changed another record")
		}
	}
	if History(recipient,0) != "0;" || History(sender+":12",0) != "0;" {
		t.Fatal("history key alias")
	}
	if !strings.HasPrefix(History(sender,13),"1;13|") || !strings.HasPrefix(History(sender,0),"25;37|") {
		t.Fatal("non-aligned history cursor")
	}
}
