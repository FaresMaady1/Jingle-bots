// ===== UC-05 Story: Pepper's Christmas story (tablet) =====
// The dialog raises "storyScene" (start, ready, village, walk, dog, dogAsk, rescue, name, question, home, end).
// Taps go to the dialog with send() (pepper.js): Pepper stops talking and confirms with "pepperAck".

var SCENES = {
    start: { image: "start.jpg" },
    ready: {
        image: "start.jpg",
        status: "Say it or tap it!",
        choices: [
            { text: "✔ I'm ready!", event: "onStoryReady", color: "green", left: 46, top: 74, width: 24 },
            { text: "⏳ Wait", event: "onStoryWait", color: "red", left: 72, top: 74, width: 20 }
        ]
    },
    village: { image: "village.jpg" },
    walk: { image: "walk.jpg" },
    dog: { image: "dog.jpg" },
    dogAsk: {
        image: "dog.jpg",
        status: "What should Leo do?",
        choices: [
            { text: "🐶 Help him", event: "onStoryHelp", color: "green", left: 49, top: 70, width: 21 },
            { text: "🚶 Walk away", event: "onStoryLeave", color: "red", left: 72, top: 70, width: 25 }
        ]
    },
    rescue: { image: "rescue.jpg" },
    name: {
        image: "name.jpg",
        status: "Say or tap a name!",
        choices: [
            {
                text: "Buddy",
                event: "onStoryNameBuddy",
                color: "blue",
                left: 5.4,
                top: 44.7,
                width: 27.8,
                height: 19.5
            },
            {
                text: "Snowy",
                event: "onStoryNameSnowy",
                color: "green",
                left: 34.3,
                top: 44.7,
                width: 27.8,
                height: 19.5
            },
            { text: "Cocoa", event: "onStoryNameCocoa", color: "brown", left: 5.4, top: 65, width: 27.8, height: 19.5 },
            { text: "Merry", event: "onStoryNameMerry", color: "red", left: 34.3, top: 65, width: 27.8, height: 19.5 }
        ]
    },
    question: {
        image: "question.jpg",
        status: "Say or tap yes / no",
        choices: [
            { text: "✔ YES", event: "onStoryKindYes", color: "green", left: 9.3, top: 65, width: 27.4, height: 21.5 },
            { text: "✖ NO", event: "onStoryKindNo", color: "red", left: 38, top: 65, width: 27.4, height: 21.5 }
        ]
    },
    home: { image: "home.jpg" },
    end: { image: "end.jpg" }
};

var image = document.getElementById("sceneImage");
var choicesBox = document.getElementById("choices");
var statusBox = document.getElementById("status");
var current = "";

// ---- answer buttons over the picture ----
function makeChoice(choice) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "choice " + choice.color;
    button.innerHTML = choice.text;
    button.style.left = choice.left + "%";
    button.style.top = choice.top + "%";
    button.style.width = choice.width + "%";
    if (choice.height) button.style.height = choice.height + "%";
    button.onclick = function () {
        var all = choicesBox.getElementsByTagName("button");
        for (var i = 0; i < all.length; i++) all[i].disabled = true;
        button.className += " chosen";
        statusBox.innerHTML = "Pepper heard you!";
        send(choice.event, 1, null, function () {
            // Pepper never answered: tap again
            for (var i = 0; i < all.length; i++) all[i].disabled = false;
            button.className = button.className.replace(" chosen", "");
            statusBox.innerHTML = "Please tap again";
        });
    };
    choicesBox.appendChild(button);
}

// ---- change scene (soft fade when the picture changes) ----
function showScene(name) {
    var scene = SCENES[name];
    if (!scene) return; // same scene again (e.g. "ready" after "wait"): new buttons
    current = name;
    choicesBox.innerHTML = "";
    statusBox.innerHTML = scene.status || "Follow Pepper's story";
    var src = "../pics/story/" + scene.image;
    function addChoices() {
        if (current !== name || !scene.choices) return;
        for (var i = 0; i < scene.choices.length; i++) makeChoice(scene.choices[i]);
    }
    if (image.getAttribute("src") === src) {
        addChoices();
        return;
    }
    image.className = "fade";
    setTimeout(function () {
        image.src = src;
        image.className = "";
        addChoices();
    }, 250);
}

// safety net: if the story is still on "The End" after 15 s, ask Pepper to go back to the menu
var endTimer = null;
function watchEnd(name) {
    clearTimeout(endTimer);
    if (name === "end")
        endTimer = setTimeout(function () {
            send("onStoryEnd");
        }, 15000);
}

onPepperEvent("storyScene", function (value) {
    showScene(String(value));
    watchEnd(String(value));
});
showScene("start");

// ---- light snow over the pictures ----
var snow = document.getElementById("snow");
for (var f = 0; f < 22; f++) {
    var flake = document.createElement("div");
    flake.className = "flake";
    flake.innerHTML = f % 3 === 0 ? "&#x2744;" : "&bull;";
    flake.style.left = Math.floor(Math.random() * 100) + "%";
    flake.style.fontSize = 12 + Math.floor(Math.random() * 13) + "px";
    var duration = (8 + Math.random() * 8).toFixed(1) + "s";
    var delay = (-Math.random() * 12).toFixed(1) + "s";
    flake.style.webkitAnimationDuration = duration;
    flake.style.animationDuration = duration;
    flake.style.webkitAnimationDelay = delay;
    flake.style.animationDelay = delay;
    snow.appendChild(flake);
}
