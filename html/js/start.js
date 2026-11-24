// ===== UC-01 Start Interaction =====
makeLights("lights", 16);
makeSnow(15);

var match = location.search.match(/step=(\w+)/);
showScreen(match ? match[1] : "welcome");

// back from a game
if (match && match[1] === "activities") document.getElementById("actTitle").innerHTML = "What's next?";

// the dialog changes the screen with ALMemory event "pepperScreen"
onPepperEvent("pepperScreen", function (value) { showScreen(value); });

// Welcome: tapping "Say Hi Pepper" = saying hi
function sayHi() {
    showScreen("ask");
    send("sayHi");
}

// Yes / No: change screen immediately, then tell Pepper
function answer(name, nextScreen) {
    if (screenLocked) return;
    var back = currentScreen ? currentScreen.id : "";
    screenLocked = true;
    showScreen(nextScreen);
    screenLocked = true;
    send(name, 1, function () { screenLocked = false; }, function () { if (back) showScreen(back); });   // Pepper never answered: tap again
}

// Activity: tell Pepper, then open its page
function choose(name, page, button) {
    if (screenLocked) return;
    screenLocked = true;
    if (button) button.className += " chosen";
    send(name, 1, function () {
        if (!page) return;
        document.body.className += " leaving";          // soft fade, then open the game
        setTimeout(function () { location.href = page; }, 250);
    }, function () {                                     // Pepper never answered: tap again
        screenLocked = false;
        if (button) button.className = button.className.replace(" chosen", "");
    });
}
