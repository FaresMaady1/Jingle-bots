// ===== UC-05 Story: Pepper's Christmas story (tablet) =====
// The dialog (story_enu.top) raises "storyScene": start, ready, village, prepareAsk, walk, dog, dogAsk, rescue,
// name, activity, question, home, end. Each scene shows a picture and, for questions, answer buttons.
// Taps go to the dialog with send() (pepper.js): Pepper stops talking and confirms with "pepperAck".

var SCENES = {
    start: { image: "start.jpg" },
    ready: {
        image: "start.jpg",
        status: "Say it or tap it!",
        choices: [
            { text: "✔ I'm ready!", event: "onStoryReady", color: "green", left: 56, top: 81, width: 22 },
            { text: "✖ Not yet", event: "onStoryWait", color: "red", left: 80, top: 81, width: 18 }
        ]
    },
    village: { image: "village.jpg" },
    prepareAsk: {
        image: "prepare.jpg",
        status: "What should Leo take?",
        choices: [
            { text: "Scarf", event: "onStoryScarf", color: "red", left: 28, top: 78, width: 21, height: 13 },
            { text: "Gloves", event: "onStoryGloves", color: "blue", left: 52, top: 78, width: 21, height: 13 },
            { text: "Backpack", event: "onStoryBackpack", color: "green", left: 75, top: 78, width: 21, height: 13 }
        ]
    },
    walk: { image: "walk.jpg" },
    dog: { image: "dog.jpg" },
    dogAsk: {
        image: "dog.jpg",
        status: "What should Leo do?",
        choices: [
            { text: "🐶 Help him", event: "onStoryHelp", color: "green", left: 60, top: 70, width: 18 },
            { text: "🚶 Walk away", event: "onStoryLeave", color: "red", left: 79, top: 70, width: 20 }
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
    nameMoment: { image: "nameMoment.jpg" },
    activityMoment: { image: "activityMoment.jpg" },
    activity: {
        image: "home.jpg",
        status: "Choose a Christmas activity!",
        choices: [
            {
                text: "🎄 Decorate the tree",
                event: "onStoryDecorate",
                color: "green",
                left: 4,
                top: 75,
                width: 29,
                height: 9
            },
            {
                text: "❄ Play in the snow",
                event: "onStoryPlaySnow",
                color: "blue",
                left: 35,
                top: 75,
                width: 29,
                height: 9
            },
            {
                text: "🎁 Open presents",
                event: "onStoryPresents",
                color: "red",
                left: 66,
                top: 75,
                width: 29,
                height: 9
            }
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
    if (!scene) return;
    current = name; // the same scene again (e.g. "ready" after "not yet") gets fresh buttons
    choicesBox.innerHTML = "";
    statusBox.innerHTML = scene.status || "Follow Pepper's story";
    var src = "../pics/story/" + scene.image + "?v=3"; // ?v=: new pictures, not the tablet's cached ones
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

// ---- "The End": Pepper waves; safety net back to the menu if the story is still here after 15 s ----
var endTimer = null;
function onEnd() {
    withService("ALAnimationPlayer", function (animations) {
        animations.run("animations/Stand/Gestures/Hey_1").then(null, function () {});
    });
    clearTimeout(endTimer);
    endTimer = setTimeout(function () {
        send("onStoryEnd");
    }, 15000);
}

onPepperEvent("storyScene", function (value) {
    var name = String(value);
    showScene(name);
    if (name === "end") onEnd();
});
showScene("start");
statusBox.innerHTML = "Pepper is getting ready...";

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
