/* ===== UC-01 Start Interaction (start.html) =====
 * Screens: welcome -> ask (Yes / No) -> activities -> bye / done.
 * The greeting dialog changes the screen with the event "pepperScreen".
 * Each game page is opened by its own "Web" box in Choregraphe, not from here.
 */

var currentScreen = null;
var locked = false; // one tap at a time, until Pepper confirms

function showScreen(name) {
    var screen = document.getElementById(name);
    if (!screen) return;
    if (currentScreen) currentScreen.style.display = "none";
    screen.style.display = "block";
    currentScreen = screen;
    locked = false;
}

// "Say Hi Pepper" bubble = saying hi
function sayHi() {
    showScreen("ask");
    send("sayHi");
}

// Yes / No / I'm done: show the next screen at once, then tell Pepper
function answer(eventName, nextScreen) {
    if (locked) return;
    var previous = currentScreen ? currentScreen.id : "";
    showScreen(nextScreen);
    locked = true;
    send(
        eventName,
        1,
        function () {
            locked = false;
        },
        function () {
            // Pepper never answered: back, tap again
            if (previous) showScreen(previous);
        }
    );
}

// Activity button: tell Pepper; the dialog starts the game and its page
function choose(eventName, button) {
    if (locked) return;
    locked = true;
    button.className += " chosen";
    function release() {
        locked = false;
        button.className = button.className.replace(" chosen", "");
    }
    send(
        eventName,
        1,
        function () {
            setTimeout(release, 4000); // the game page replaces this one; if not (Dance), unlock
        },
        release
    );
}

// ---------- start ----------
makeLights("lights", 16);
makeSnow(15);

var step = location.search.match(/step=(\w+)/);
showScreen(step ? step[1] : "welcome");
if (step && step[1] === "activities") {
    // back from a game
    document.getElementById("actTitle").innerHTML = "What's next?";
}

onPepperEvent("pepperScreen", showScreen);
