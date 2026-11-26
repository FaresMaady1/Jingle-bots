// ===== UC-03 Memory Cards =====
var images = ["\uD83C\uDF84", "\uD83C\uDF85", "\uD83C\uDF81", "\u26C4"]; // tree, Santa, gift, snowman
var deck = images.concat(images);
for (var i = deck.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = deck[i];
    deck[i] = deck[j];
    deck[j] = t;
}

var first = null,
    second = null,
    lock = false,
    ended = false;
var tries = 0,
    pairs = 0,
    idleTimer = null;

function updateInfo() {
    document.getElementById("info").innerHTML = "Attempts: " + tries + " &nbsp; Pairs: " + pairs + " / 4";
}

function endGame() {
    document.getElementById("board").style.display = "none";
    document.getElementById("title").style.display = "none";
    document.getElementById("endBtn").style.display = "none";
    var info = document.getElementById("info");
    info.className = "final";
    info.innerHTML = "Pairs found: " + pairs + " / 4<br>Attempts: " + tries;
}

// Pepper finished cheering ($cheerDone in the dialog): end song + dance together with the speech
var party = null;
onPepperEvent("cheerDone", function () {
    if (party) party.stop();
});

// all pairs found: party screen + Jingle Bells + Pepper dances and cheers, then the closing
function winParty() {
    document.getElementById("board").style.display = "none";
    document.getElementById("title").style.display = "none";
    document.getElementById("info").style.display = "none";
    document.getElementById("endBtn").style.display = "none";
    document.getElementById("partyText").innerHTML = "All 4 pairs in " + tries + " tries!";
    document.getElementById("party").style.display = "block";
    confetti();
    setTimeout(confetti, 4000);
    setTimeout(confetti, 8000);
    send("gameWon", tries); // Pepper cheers while dancing
    party = celebrate(function () {
        send("gameFinished", tries);
    }); // then go to the closing
}

// "End game" button (or saying "stop"): show the score, then Pepper moves to the closing
function endEarly() {
    if (ended) return;
    ended = true;
    lock = true;
    clearTimeout(idleTimer);
    endGame();
    send("memoEnd", pairs, null, function () {
        // Pepper never answered: let the patient tap again
        ended = false;
        document.getElementById("endBtn").style.display = "block";
    });
}

// the dialog asks the page to end the game when the patient says "stop"
onPepperEvent("memoScreen", function (value) {
    if (value === "end") endEarly();
});

function resetIdle() {
    clearTimeout(idleTimer);
    if (pairs < 4 && !ended) {
        idleTimer = setTimeout(function () {
            raise("noTap");
            resetIdle();
        }, 15000);
    }
}

function makeCard(index) {
    var card = document.createElement("div");
    card.className = "card";
    card.innerHTML = "?";
    card.onclick = function () {
        if (ended || lock || card.className.indexOf("open") >= 0 || card.className.indexOf("found") >= 0) return;
        resetIdle();
        card.className = "card open";
        card.innerHTML = deck[index];
        card.value = deck[index];

        if (first === null) {
            first = card;
            return;
        }

        second = card;
        tries++;
        if (first.value === second.value) {
            first.className = "card found";
            second.className = "card found";
            first = null;
            second = null;
            pairs++;
            updateInfo();
            if (pairs === 4) {
                ended = true;
                clearTimeout(idleTimer);
                setTimeout(winParty, 900);
            } else {
                raise("pairFound");
            }
        } else {
            lock = true;
            updateInfo();
            raise("pairMissed");
            setTimeout(function () {
                first.className = "card";
                first.innerHTML = "?";
                second.className = "card";
                second.innerHTML = "?";
                first = null;
                second = null;
                if (!ended) lock = false;
            }, 1200);
        }
    };
    return card;
}

var board = document.getElementById("board");
for (var k = 0; k < deck.length; k++) {
    board.appendChild(makeCard(k));
}
resetIdle();
