/* ===== pepper.js - helpers shared by every tablet page (load after /libs/qi/2/qi.js) =====
 *
 *   send(name, value, ok, fail)   tablet tap -> dialog event, repeated until the dialog confirms
 *   raise(name, value)            one dialog event, no confirmation
 *   onPepperEvent(key, callback)  react to ^sCall(ALMemory.raiseEvent(key, value)) from a dialog
 *   withService(name, callback)   use any NAOqi service
 *   celebrate(done)               song + dance + rainbow eyes, then done()
 *   confetti(), makeSnow(n), makeLights(id, n)   decorations
 */

// ---------- connection to Pepper ----------
var Pepper = { session: null, memory: null, waiting: [] };

Pepper.onReady = function (callback) {
    if (Pepper.memory) callback(Pepper.memory);
    else Pepper.waiting.push(callback);
};

try {
    QiSession(function (session) {
        Pepper.session = session;
        session.service("ALMemory").then(function (memory) {
            Pepper.memory = memory;
            for (var i = 0; i < Pepper.waiting.length; i++) Pepper.waiting[i](memory);
            Pepper.waiting = [];
        });
    });
} catch (e) {
    console.warn("Pepper is not connected (page opened outside the robot)");
}

function withService(name, callback) {
    Pepper.onReady(function () {
        Pepper.session.service(name).then(callback, function (e) {
            console.warn(name + " not available", e);
        });
    });
}

function onPepperEvent(key, callback) {
    Pepper.onReady(function (memory) {
        memory.subscriber(key).then(function (subscriber) {
            subscriber.signal.connect(callback);
        });
    });
}

function raise(name, value) {
    if (Pepper.memory) Pepper.memory.raiseEvent(name, value === undefined ? 1 : value);
}

// ---------- tablet tap -> dialog, reliably ----------
// Pepper can miss an event while it talks or while a dialog is loading. send() stops Pepper
// talking, raises the event and repeats it every 2 s until the dialog confirms with
// ^sCall(ALMemory.raiseEvent("pepperAck", 1)). After 5 tries it calls fail(), so a page never stays stuck.
var ackWaiting = [];

onPepperEvent("pepperAck", function () {
    var waiting = ackWaiting;
    ackWaiting = [];
    for (var i = 0; i < waiting.length; i++) waiting[i]();
});

function send(name, value, ok, fail) {
    var tries = 0;
    var done = false;
    ackWaiting.push(function () {
        if (done) return;
        done = true;
        if (ok) ok();
    });
    function attempt() {
        if (done) return;
        if (tries >= 5) {
            done = true;
            if (fail) fail();
            return;
        }
        tries++;
        withService("ALTextToSpeech", function (tts) {
            tts.stopAll();
        });
        setTimeout(function () {
            if (!done) raise(name, value);
        }, 200);
        setTimeout(attempt, 2000);
    }
    attempt();
}

// ---------- sounds ----------
// file of this app on the robot, e.g. robotPath("sounds/hooray.ogg")
function robotPath(file) {
    var match = location.pathname.match(/\/apps\/([^\/]+)\//);
    return match ? "/home/nao/.local/share/PackageManager/apps/" + decodeURIComponent(match[1]) + "/html/" + file : "";
}

// background music (started by the "Christmas music" box): volume 0-1, or -1 = back to normal
function setMusicVolume(volume) {
    Pepper.onReady(function (memory) {
        memory.getData("XmasMusic/Id").then(
            function (id) {
                if (id === null || id < 0) return;
                memory.getData("XmasMusic/Volume").then(
                    function (normal) {
                        withService("ALAudioPlayer", function (player) {
                            player.setVolume(id, volume < 0 ? normal : volume);
                        });
                    },
                    function () {}
                );
            },
            function () {}
        );
    });
}

// ---------- celebration: Jingle Bells + a dance + rainbow eyes ----------
var DANCE = [
    "animations/Stand/Emotions/Positive/Winner_2",
    "animations/Stand/Emotions/Positive/Happy_4",
    "animations/Stand/Emotions/Positive/Excited_1",
    "animations/Stand/Gestures/Enthusiastic_4",
    "animations/Stand/Emotions/Positive/Ecstatic_1",
    "animations/Stand/Emotions/Positive/Happy_1"
];

// returns { stop: function } to end it early (e.g. when Pepper has finished cheering)
function celebrate(done) {
    var finished = false;
    var player = null;
    var songId = null;

    function finish() {
        if (finished) return;
        finished = true;
        if (player && songId !== null) fadeOut(player, songId);
        setMusicVolume(-1);
        done();
    }

    setTimeout(finish, 17000); // safety net
    setMusicVolume(0.03);
    withService("ALAudioPlayer", function (p) {
        player = p;
        p.loadFile(robotPath("sounds/hooray.ogg")).then(function (id) {
            songId = id;
            if (finished) {
                p.stop(id);
                return;
            }
            p.play(id, 0.6, 0.0).then(function () {
                setTimeout(finish, 300);
            }, finish); // 0.6: Pepper can talk over it
        }, finish);
    });
    withService("ALAnimationPlayer", function (animations) {
        var move = 0;
        var misses = 0;
        function nextMove() {
            // dance until the celebration ends
            if (finished || misses >= DANCE.length) return;
            animations.run(DANCE[move++ % DANCE.length]).then(
                function () {
                    misses = 0;
                    setTimeout(nextMove, 100);
                },
                function () {
                    // move not installed on this robot: skip it
                    misses++;
                    setTimeout(nextMove, 100);
                }
            );
        }
        nextMove();
    });
    withService("ALLeds", function (leds) {
        leds.rasta(8);
    });
    return { stop: finish };
}

function fadeOut(player, id) {
    for (var step = 1; step <= 5; step++) {
        (function (step) {
            setTimeout(function () {
                player.setVolume(id, 0.6 * (1 - step / 5));
                if (step === 5) player.stop(id);
            }, step * 120);
        })(step);
    }
}

// ---------- decorations ----------
function makeLights(containerId, count) {
    var box = document.getElementById(containerId);
    if (!box) return;
    for (var i = 0; i < count; i++) {
        var bulb = document.createElement("span");
        bulb.className = "bulb";
        box.appendChild(bulb);
    }
}

function makeSnow(count) {
    for (var i = 0; i < count; i++) {
        var flake = document.createElement("div");
        var duration = (6 + Math.random() * 6).toFixed(1) + "s";
        var delay = (-Math.random() * 10).toFixed(1) + "s";
        flake.className = "flake";
        flake.innerHTML = "&#x2744;";
        flake.style.left = Math.floor(Math.random() * 100) + "%";
        flake.style.fontSize = 14 + Math.floor(Math.random() * 16) + "px";
        flake.style.webkitAnimationDuration = duration;
        flake.style.animationDuration = duration;
        flake.style.webkitAnimationDelay = delay;
        flake.style.animationDelay = delay;
        document.body.appendChild(flake);
    }
}

function confetti() {
    var colors = ["#f2cf70", "#d63842", "#fff8e8", "#8bcb84", "#ffd766"];
    var pieces = [];
    for (var i = 0; i < 40; i++) {
        var el = document.createElement("div");
        el.className = "confetti";
        el.style.background = colors[i % colors.length];
        document.body.appendChild(el);
        pieces.push({
            el: el,
            x: Math.random() * window.innerWidth,
            y: -20 - Math.random() * 300,
            vx: Math.random() * 4 - 2,
            vy: 4 + Math.random() * 4,
            r: Math.random() * 360,
            vr: Math.random() * 10 - 5
        });
    }
    var timer = setInterval(function () {
        var visible = false;
        for (var i = 0; i < pieces.length; i++) {
            var p = pieces[i];
            p.x += p.vx;
            p.y += p.vy;
            p.r += p.vr;
            p.el.style.left = p.x + "px";
            p.el.style.top = p.y + "px";
            p.el.style.webkitTransform = "rotate(" + p.r + "deg)";
            p.el.style.transform = "rotate(" + p.r + "deg)";
            if (p.y < window.innerHeight + 20) visible = true;
        }
        if (!visible) {
            clearInterval(timer);
            for (var k = 0; k < pieces.length; k++) document.body.removeChild(pieces[k].el);
        }
    }, 40);
}
