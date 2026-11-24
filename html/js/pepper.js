// ===== Shared Pepper helpers (load after qi.js) =====

// ---- connection to Pepper ----
var Pepper = { session: null, memory: null, _ready: [] };

Pepper.onReady = function (callback) {
    if (Pepper.memory) callback(Pepper.memory);
    else Pepper._ready.push(callback);
};

try {
    QiSession(function (session) {
        Pepper.session = session;
        session.service("ALMemory").then(function (m) {
            Pepper.memory = m;
            for (var i = 0; i < Pepper._ready.length; i++) Pepper._ready[i](m);
            Pepper._ready = [];
        });
    });
} catch (e) {}

// send an event to the dialog (e:name)
function raise(name, value) {
    if (Pepper.memory) Pepper.memory.raiseEvent(name, value === undefined ? 1 : value);
}

// ---- tablet tap -> dialog, reliably ----
// Pepper may miss an event while it talks or while a dialog is loading.
// send(): stop Pepper talking, raise the event, and repeat it until the dialog
// confirms with ^sCall(ALMemory.raiseEvent("pepperAck", 1)). Never leaves the page stuck.
var _ackWaiting = [];
function stopTalking() { withService("ALTextToSpeech", function (t) { t.stopAll(); }); }
function send(name, value, ok, fail) {
    var tries = 0, done = false;
    _ackWaiting.push(function () { if (!done) { done = true; if (ok) ok(); } });
    function attempt() {
        if (done) return;
        if (tries >= 5) { done = true; if (fail) fail(); return; }
        tries++;
        stopTalking();
        setTimeout(function () { if (!done) raise(name, value); }, 200);
        setTimeout(attempt, 2000);
    }
    attempt();
}

// listen to an event raised by the dialog (^sCall(ALMemory.raiseEvent(...)))
function onPepperEvent(key, callback) {
    Pepper.onReady(function (m) {
        m.subscriber(key).then(function (sub) { sub.signal.connect(callback); });
    });
}

// use any NAOqi service, e.g. withService("ALAudioPlayer", function (p) { ... })
function withService(name, callback) {
    Pepper.onReady(function () {
        Pepper.session.service(name).then(callback, function (e) { console.warn(name + " not available", e); });
    });
}

// path of a file of this app on the robot, e.g. robotPath("sounds/hooray.ogg")
function robotPath(file) {
    var m = location.pathname.match(/\/apps\/([^\/]+)\//);
    return m ? "/home/nao/.local/share/PackageManager/apps/" + decodeURIComponent(m[1]) + "/html/" + file : "";
}

// background music (started by the "Christmas music" box): volume 0-1, or -1 = normal again
function setMusicVolume(volume) {
    Pepper.onReady(function (m) {
        m.getData("XmasMusic/Id").then(function (id) {
            if (id === null || id < 0) return;
            m.getData("XmasMusic/Volume").then(function (normal) {
                withService("ALAudioPlayer", function (p) { p.setVolume(id, volume < 0 ? normal : volume); });
            }, function () {});
        }, function () {});
    });
}

onPepperEvent("pepperAck", function () {
    var w = _ackWaiting; _ackWaiting = [];
    for (var i = 0; i < w.length; i++) w[i]();
});

// ---- celebration: Jingle Bells + a dance (several happy moves in a row) + rainbow eyes ----
var DANCE = ["animations/Stand/Emotions/Positive/Winner_2",
             "animations/Stand/Emotions/Positive/Happy_4",
             "animations/Stand/Emotions/Positive/Excited_1",
             "animations/Stand/Gestures/Enthusiastic_4",
             "animations/Stand/Emotions/Positive/Ecstatic_1",
             "animations/Stand/Emotions/Positive/Happy_1"];

function celebrate(done) {
    var finished = false, move = 0, misses = 0, player = null, songId = null;
    function finish() {                             // song over, or Pepper finished cheering
        if (finished) return;
        finished = true;
        if (player && songId !== null) {            // quick fade-out, then stop the song
            var id = songId;
            for (var k = 1; k <= 5; k++) (function (k) {
                setTimeout(function () { player.setVolume(id, 0.6 * (1 - k / 5)); if (k === 5) player.stop(id); }, k * 120);
            })(k);
        }
        setMusicVolume(-1);
        done();
    }
    setTimeout(finish, 17000);                      // safety net
    setMusicVolume(0.03);
    withService("ALAudioPlayer", function (p) {     // 0.6: Pepper can talk over the song
        player = p;
        p.loadFile(robotPath("sounds/hooray.ogg")).then(function (id) {
            songId = id;
            if (finished) { p.stop(id); return; }
            p.play(id, 0.6, 0.0).then(function () { setTimeout(finish, 300); }, finish);
        }, finish);
    });
    withService("ALAnimationPlayer", function (a) {
        function nextMove() {                       // dance until the celebration ends
            if (finished || misses >= DANCE.length) return;
            var name = DANCE[move % DANCE.length];
            move++;
            a.run(name).then(function () { misses = 0; setTimeout(nextMove, 100); },
                             function () { misses++; setTimeout(nextMove, 100); });  // move not on this robot: skip
        }
        nextMove();
    });
    withService("ALLeds", function (l) { l.rasta(8); });
    return { stop: finish };
}

// ---- screens (divs with class="screen") ----
var currentScreen = null;
var screenLocked = false;
function showScreen(name) {
    var el = document.getElementById(name);
    if (!el) return;
    if (currentScreen) currentScreen.style.display = "none";
    el.style.display = "block";
    currentScreen = el;
    screenLocked = false;
}

// ---- decorations ----
function makeLights(containerId, count) {
    var box = document.getElementById(containerId);
    if (!box) return;
    for (var i = 0; i < count; i++) {
        var b = document.createElement("span");
        b.className = "bulb";
        box.appendChild(b);
    }
}

function makeSnow(count) {
    for (var i = 0; i < count; i++) {
        var f = document.createElement("div");
        f.className = "flake";
        f.innerHTML = "&#x2744;";
        f.style.left = Math.floor(Math.random() * 100) + "%";
        f.style.fontSize = (14 + Math.floor(Math.random() * 16)) + "px";
        var dur = (6 + Math.random() * 6).toFixed(1) + "s";
        var del = (-Math.random() * 10).toFixed(1) + "s";
        f.style.webkitAnimationDuration = dur; f.style.animationDuration = dur;
        f.style.webkitAnimationDelay = del;    f.style.animationDelay = del;
        document.body.appendChild(f);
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
        pieces.push({ el: el,
            x: Math.random() * window.innerWidth, y: -20 - Math.random() * 300,
            vx: Math.random() * 4 - 2, vy: 4 + Math.random() * 4,
            r: Math.random() * 360, vr: Math.random() * 10 - 5 });
    }
    var timer = setInterval(function () {
        var alive = false;
        for (var i = 0; i < pieces.length; i++) {
            var p = pieces[i];
            p.x += p.vx; p.y += p.vy; p.r += p.vr;
            p.el.style.left = p.x + "px";
            p.el.style.top = p.y + "px";
            p.el.style.webkitTransform = "rotate(" + p.r + "deg)";
            p.el.style.transform = "rotate(" + p.r + "deg)";
            if (p.y < window.innerHeight + 20) alive = true;
        }
        if (!alive) {
            clearInterval(timer);
            for (var k = 0; k < pieces.length; k++) document.body.removeChild(pieces[k].el);
        }
    }, 40);
}