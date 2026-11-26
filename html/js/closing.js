/* ===== closing.js - UC-06 Close Interaction (tablet page) =====
   - The dialog changes the screen with $closingStage (ALMemory event "closingStage").
   - The photo is taken with Pepper's camera and saved on Pepper (html/pages/photo_xxx.jpg).
   - The QR code is made on the tablet (qr.js) and points to Pepper itself:
       http://<Pepper's Wi-Fi IP>/apps/<app>/pages/photo.html?p=photo_xxx.jpg
     No computer or internet needed; the phone must be on the same Wi-Fi as Pepper. */
(function () {
    "use strict";

    function byId(id) {
        return document.getElementById(id);
    }
    function showStatus(id, message, isError) {
        var node = byId(id);
        if (!node) return;
        node.textContent = message;
        if (isError) node.classList.add("error");
        else node.classList.remove("error");
    }

    // ---------- one connection to Pepper, shared by the whole page ----------
    var pepperSession = null,
        connecting = false,
        waiting = [];

    function flush(ok, value) {
        var list = waiting;
        waiting = [];
        for (var i = 0; i < list.length; i++) {
            var callback = ok ? list[i].ok : list[i].fail;
            if (callback) callback(value);
        }
    }

    function withSession(ok, fail) {
        if (pepperSession) {
            ok(pepperSession);
            return;
        }
        if (typeof window.QiSession !== "function") {
            if (fail) fail("Pepper (QiSession) is not available");
            return;
        }
        waiting.push({ ok: ok, fail: fail });
        if (connecting) return;
        connecting = true;
        try {
            window.QiSession(
                function (session) {
                    connecting = false;
                    pepperSession = session;
                    flush(true, session);
                },
                function () {
                    connecting = false;
                    pepperSession = null;
                    flush(false, "Connection to Pepper lost");
                }
            );
        } catch (error) {
            connecting = false;
            flush(false, error);
        }
    }

    function withService(name, ok, fail) {
        withSession(function (session) {
            session.service(name).then(ok, function (error) {
                if (fail) fail(error);
            });
        }, fail);
    }

    function raisePepperEvent(name, value) {
        withService(
            "ALMemory",
            function (memory) {
                memory.raiseEvent(name, value === undefined ? 1 : value);
            },
            function (error) {
                console.warn("Pepper event not sent: " + name, error);
            }
        );
    }

    // tablet tap -> dialog, reliably: stop Pepper talking, raise the event and repeat it
    // until the dialog confirms with "pepperAck" (Pepper can miss an event while it talks)
    var ackWaiting = [];
    function sendPepperEvent(name, value, fail) {
        var tries = 0,
            done = false;
        ackWaiting.push(function () {
            done = true;
        });
        function attempt() {
            if (done) return;
            if (tries >= 5) {
                done = true;
                if (fail) fail();
                return;
            }
            tries++;
            withService("ALTextToSpeech", function (t) {
                t.stopAll();
            });
            window.setTimeout(function () {
                if (!done) raisePepperEvent(name, value);
            }, 200);
            window.setTimeout(attempt, 2000);
        }
        attempt();
    }

    // ---------- Pepper holds still, head slightly up (photo, poses) ----------
    // HeadPitch in radians, negative = up. 0 is "dead ahead", too low for a person's face.
    var HEAD_UP_CAMERA = -0.25; // about 7 degrees up: Pepper's own photo
    var HEAD_UP_POSE = -0.25; // about 10 degrees up: a person takes a photo next to Pepper
    var held = false,
        posed = false,
        headPitch = 0,
        headTimer = null;
    function robot(service, method, args, ok) {
        // call a NAOqi method, ignore errors
        withService(
            service,
            function (s) {
                function next() {
                    if (ok) ok();
                }
                try {
                    if (typeof s[method] !== "function") {
                        next();
                        return;
                    }
                    var r = s[method].apply(s, args || []);
                    if (r && typeof r.then === "function")
                        r.then(next, function (e) {
                            console.warn(service + "." + method, e);
                            next();
                        });
                    else next();
                } catch (e) {
                    console.warn(service + "." + method, e);
                    next();
                }
            },
            function () {
                if (ok) ok();
            }
        );
    }
    // freeze Pepper (no face tracking, no breathing, no idle moves), head centred and tilted up;
    // ok() is called once the head has reached its position
    function holdStill(pitch, ok) {
        headPitch = pitch;
        if (!held) {
            held = true;
            withService("ALBasicAwareness", function (a) {
                // stop following faces / sounds (method names differ between NAOqi versions)
                var stops = ["pauseAwareness", "stopAwareness"];
                for (var i = 0; i < stops.length; i++) {
                    try {
                        if (typeof a[stops[i]] === "function") a[stops[i]]();
                    } catch (e) {}
                }
                try {
                    if (typeof a.setEnabled === "function") a.setEnabled(false);
                } catch (e) {}
            });
            robot("ALAutonomousMoves", "setBackgroundStrategy", ["none"]);
            robot("ALAutonomousMoves", "setExpressiveListeningEnabled", [false]);
            robot("ALListeningMovement", "setEnabled", [false]);
            robot("ALSpeakingMovement", "setEnabled", [false]);
            robot("ALMotion", "setBreathEnabled", ["Body", false]);
            // keep the head there: put it back every 0.5 s, whatever else tries to move it
            headTimer = window.setInterval(function () {
                robot("ALMotion", "setAngles", [["HeadYaw", "HeadPitch"], [0, headPitch], 0.2]);
            }, 500);
        }
        robot("ALMotion", "angleInterpolationWithSpeed", [["HeadYaw", "HeadPitch"], [0, pitch], 0.5], ok);
    }
    function releaseStill() {
        if (!held && !posed) return;
        function restore() {
            if (!held) return;
            held = false;
            if (headTimer) {
                window.clearInterval(headTimer);
                headTimer = null;
            }
            robot("ALMotion", "setBreathEnabled", ["Body", true]);
            robot("ALListeningMovement", "setEnabled", [true]);
            robot("ALSpeakingMovement", "setEnabled", [true]);
            robot("ALAutonomousMoves", "setBackgroundStrategy", ["backToNeutral"]);
            robot("ALAutonomousMoves", "setExpressiveListeningEnabled", [true]);
            withService("ALBasicAwareness", function (a) {
                try {
                    if (typeof a.setEnabled === "function") a.setEnabled(true);
                } catch (e) {}
                var starts = ["resumeAwareness", "startAwareness"];
                for (var i = 0; i < starts.length; i++) {
                    try {
                        if (typeof a[starts[i]] === "function") a[starts[i]]();
                    } catch (e) {}
                }
            });
        }
        if (posed) {
            posed = false;
            robot("ALRobotPosture", "goToPosture", ["Stand", 0.5], restore);
        } else restore();
    }

    // ---------- screens ----------
    var STAGES = [
        "number",
        "photo-offer",
        "photo",
        "pose-offer",
        "pose-choose",
        "pose",
        "pose-done",
        "feedback",
        "complete"
    ];

    function setStage(stage) {
        if (STAGES.indexOf(stage) === -1) stage = "number";
        var previousStage = window.closingCurrentStage || "";
        window.closingCurrentStage = stage;
        var screens = document.querySelectorAll(".stage-screen");
        Array.prototype.forEach.call(screens, function (screen) {
            screen.classList.toggle("active", screen.getAttribute("data-stage") === stage);
        });
        document.body.className = "closing-body page-" + stage;
        window.scrollTo(0, 0);
        // left the photo / pose: Pepper moves freely again
        if (stage !== "photo" && stage !== "pose" && stage !== "pose-done") releaseStill();
        if (stage !== "pose" && typeof window.stopPoseTimer === "function") window.stopPoseTimer();
        // Both the spoken "yes" and the tablet Yes button lead here: start the photo countdown.
        if (stage === "photo" && previousStage !== "photo" && typeof window.startPepperPhotoCapture === "function") {
            window.startPepperPhotoCapture();
        }
    }

    // closing.html?stage=photo-offer (handy to preview a screen in a PC browser)
    function routeFromQuery() {
        var match = (window.location.search || "").match(/[?&]stage=([^&]*)/);
        var stage = "number";
        if (match && match[1]) {
            try {
                stage = decodeURIComponent(match[1].replace(/\+/g, " "));
            } catch (ignore) {
                stage = match[1];
            }
        }
        setStage(stage);
    }

    // QiChat "$closingStage=..." raises the ALMemory event "closingStage"
    function subscribeToClosingStage() {
        var stageMap = {
            number: "number",
            photoOffer: "photo-offer",
            photo: "photo",
            poseOffer: "pose-offer",
            poseChoose: "pose-choose",
            poseDone: "pose-done",
            feedback: "feedback",
            complete: "complete"
        };
        withService(
            "ALMemory",
            function (memory) {
                memory.subscriber("closingStage").then(
                    function (subscriber) {
                        subscriber.signal.connect(function (value) {
                            var key = String(value);
                            setStage(stageMap[key] || key);
                        });
                    },
                    function (error) {
                        console.error("Could not subscribe to closingStage:", error);
                    }
                );
                // spoken number: the dialog raises "luckyNumber" when Pepper starts the sentence
                memory.subscriber("pepperAck").then(function (subscriber) {
                    subscriber.signal.connect(function () {
                        var w = ackWaiting;
                        ackWaiting = [];
                        for (var i = 0; i < w.length; i++) w[i]();
                    });
                });
                memory.subscriber("luckyNumber").then(function (subscriber) {
                    subscriber.signal.connect(function (value) {
                        showLucky(value);
                    });
                });
                // photo with Pepper: the dialog says which pose (tap or voice), "hold longer", or "done"
                memory.subscriber("posePick").then(function (subscriber) {
                    subscriber.signal.connect(function (value) {
                        if (window.startPose) window.startPose(String(value));
                    });
                });
                memory.subscriber("poseMore").then(function (subscriber) {
                    subscriber.signal.connect(function () {
                        if (window.holdPoseLonger) window.holdPoseLonger();
                    });
                });
                memory.subscriber("poseRelease").then(function (subscriber) {
                    subscriber.signal.connect(function () {
                        releaseStill();
                    });
                });
            },
            function (error) {
                console.info("Pepper not connected; staying on the first screen.", error);
            }
        );
    }

    // ---------- Pepper's Wi-Fi address (used in the QR code) ----------
    var robotLanIp = "",
        robotWifiName = "";

    function toObject(pairs) {
        // NAOqi gives [[key, value], ...]
        var out = {};
        if (!pairs) return out;
        if (!(pairs instanceof Array)) return pairs;
        for (var i = 0; i < pairs.length; i++) {
            if (pairs[i] && pairs[i].length === 2) out[pairs[i][0]] = pairs[i][1];
        }
        return out;
    }

    function usableIp(ip) {
        // 198.18.x.x is only the tablet <-> robot link
        return !!ip && /^\d+\.\d+\.\d+\.\d+$/.test(ip) && ip.indexOf("198.18.") !== 0 && ip.indexOf("127.") !== 0;
    }

    function findRobotLanIp(done) {
        if (robotLanIp) {
            done(robotLanIp);
            return;
        }
        var host = window.location.hostname || "";
        if (usableIp(host)) {
            robotLanIp = host;
            done(host);
            return;
        } // page opened with Pepper's IP
        withService(
            "ALConnectionManager",
            function (manager) {
                manager.services().then(
                    function (services) {
                        var ip = "";
                        for (var i = 0; services && i < services.length && !ip; i++) {
                            var info = toObject(services[i]);
                            if (info.State === "online" || info.State === "ready") {
                                var address = toObject(info.IPv4).Address;
                                if (usableIp(address)) {
                                    ip = address;
                                    robotWifiName = info.Name || "";
                                }
                            }
                        }
                        robotLanIp = ip;
                        done(ip);
                    },
                    function () {
                        done("");
                    }
                );
            },
            function () {
                done("");
            }
        );
    }

    function newPhotoName() {
        // random name, so an old QR code never shows a new patient
        return "photo_" + new Date().getTime().toString(36) + Math.random().toString(36).slice(2, 8);
    }

    // ---------- photo consent ----------
    function initPhotoConsent() {
        var yes = byId("photoConsentYes");
        var no = byId("photoConsentNo");
        if (yes)
            yes.addEventListener("click", function () {
                showStatus("consentStatus", "Wonderful!", false);
                sendPepperEvent("onPhotoConsentYes", 1, function () {
                    showStatus("consentStatus", "Please tap again.", false);
                });
            });
        if (no)
            no.addEventListener("click", function () {
                showStatus("consentStatus", "That's okay!", false);
                sendPepperEvent("onPhotoConsentNo", 1, function () {
                    showStatus("consentStatus", "Please tap again.", false);
                });
            });
    }

    // ---------- lucky number ----------
    // Same sentences as the dialog (close_interaction_enu.top), shown on the screen while Pepper says them.
    var LUCKY = [
        "",
        "Your smile brings extra sparkle to the world!",
        "May your day be filled with twice the joy!",
        "You deserve peace, kindness and happiness!",
        "Sending you a warm Christmas hug!",
        "You make this moment brighter!",
        "Like a snowflake, you are wonderfully unique!",
        "May some Christmas magic find you today!",
        "Wishing you warmth, love and good health!",
        "This moment with you is a lovely gift!",
        "A perfect ten, for a perfect person!"
    ];

    function showLucky(number) {
        number = parseInt(number, 10);
        if (!(number >= 1 && number <= 10)) return;
        var grid = document.querySelector(".number-grid");
        if (grid) grid.classList.add("hidden");
        var sub = document.querySelector("#screen-number .header-subtitle");
        if (sub) sub.classList.add("hidden");
        byId("luckyNumber").textContent = number;
        byId("luckyText").textContent = LUCKY[number];
        byId("luckyCard").classList.remove("hidden");
    }

    function initNumberPage() {
        var buttons = document.querySelectorAll(".number-button");
        if (!buttons.length) return;
        Array.prototype.forEach.call(buttons, function (button) {
            button.addEventListener("click", function () {
                var number = parseInt(button.getAttribute("data-number"), 10);
                if (!(number >= 1 && number <= 10)) return;
                Array.prototype.forEach.call(buttons, function (other) {
                    other.classList.remove("selected");
                });
                button.classList.add("selected");
                showLucky(number);
                sendPepperEvent("onLuckyNumber" + number, 1, function () {
                    // Pepper never answered: pick again
                    button.classList.remove("selected");
                    byId("luckyCard").classList.add("hidden");
                    var grid = document.querySelector(".number-grid");
                    if (grid) grid.classList.remove("hidden");
                    var sub = document.querySelector("#screen-number .header-subtitle");
                    if (sub) sub.classList.remove("hidden");
                });
            });
        });
    }

    // ---------- photo, frame and QR code ----------
    function initPhotoPage() {
        var canvas = byId("photoCanvas");
        var preview = byId("photoPreview");
        var input = byId("photoInput");
        if (!canvas || !preview || !input) return;

        var photoName = ""; // file saved on Pepper, e.g. photo_lq3x9k2a7b.jpg
        var pepperCaptureInProgress = false;
        var captureSequence = 0;

        function showManualFallback(message) {
            pepperCaptureInProgress = false;
            byId("photoPlaceholder").classList.remove("hidden");
            byId("choosePhoto").classList.remove("hidden");
            byId("photoReviewActions").classList.add("hidden");
            showStatus("photoStatus", message + " You can choose a photo from the tablet instead.", true);
        }

        function resetPreview() {
            photoName = "";
            preview.classList.add("hidden");
            preview.removeAttribute("src");
            canvas.classList.add("hidden");
            byId("photoPlaceholder").classList.remove("hidden");
            byId("photoStage").classList.remove("has-preview");
            byId("photoReviewActions").classList.add("hidden");
            byId("choosePhoto").classList.add("hidden");
            input.value = "";
        }

        function showCapturedImage(fromPepperCamera) {
            pepperCaptureInProgress = false;
            preview.classList.add("hidden");
            byId("photoPlaceholder").classList.add("hidden");
            canvas.classList.remove("hidden");
            byId("photoReviewActions").classList.remove("hidden");
            byId("choosePhoto").classList.add("hidden");
            showStatus("photoStatus", "", false);
            if (fromPepperCamera) raisePepperEvent("onPepperPhotoCaptured", 1);
        }

        function getPackageUid() {
            var path = window.location && window.location.pathname ? window.location.pathname : "";
            var match = path.match(/\/apps\/([^/]+)\//);
            if (!match || !match[1]) return "";
            try {
                return decodeURIComponent(match[1]);
            } catch (ignore) {
                return match[1];
            }
        }

        function captureWithPepper() {
            if (pepperCaptureInProgress) return;
            var uid = getPackageUid();
            if (typeof window.QiSession !== "function" || !uid) {
                showManualFallback("Pepper’s camera service is not available on this page.");
                return;
            }

            pepperCaptureInProgress = true;
            var thisCapture = captureSequence;
            var name = newPhotoName();
            showStatus("photoStatus", "", false);
            byId("photoPlaceholder").classList.remove("hidden");
            byId("photoReviewActions").classList.add("hidden");
            byId("choosePhoto").classList.add("hidden");

            function failed(error) {
                if (thisCapture !== captureSequence) return;
                console.error("Pepper camera capture failed:", error);
                releaseStill();
                showManualFallback("Pepper could not take the photo automatically.");
            }

            function loadCapturedPhoto() {
                if (thisCapture !== captureSequence) return;
                var image = new Image();
                image.onload = function () {
                    if (thisCapture !== captureSequence) return;
                    var w = image.naturalWidth || image.width,
                        h = image.naturalHeight || image.height;
                    var scale = Math.min(1, 1600 / Math.max(w, h));
                    canvas.width = Math.max(1, Math.round(w * scale));
                    canvas.height = Math.max(1, Math.round(h * scale));
                    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
                    photoName = name + ".jpg";
                    releaseStill();
                    showCapturedImage(true);
                };
                image.onerror = function () {
                    failed("Pepper captured the image, but the tablet could not load the preview.");
                };
                image.src = name + ".jpg?capture=" + new Date().getTime(); // saved next to this page
            }

            withService(
                "ALPhotoCapture",
                function (photoCapture) {
                    // One still image with Pepper's top camera, saved in the app's html/pages folder.
                    var folderPath = "/home/nao/.local/share/PackageManager/apps/" + uid + "/html/pages/";
                    function call(method, args, next, bad) {
                        try {
                            var result = photoCapture[method].apply(photoCapture, args);
                            if (result && typeof result.then === "function") result.then(next, bad);
                            else next(result);
                        } catch (error) {
                            bad(error);
                        }
                    }
                    function shoot(resolution) {
                        // 3 = 1280x960, sharper on phones; 2 = 640x480 if 3 fails
                        var bad =
                            resolution > 2
                                ? function () {
                                      shoot(2);
                                  }
                                : failed;
                        call(
                            "setResolution",
                            [resolution],
                            function () {
                                call(
                                    "setPictureFormat",
                                    ["jpg"],
                                    function () {
                                        call("takePicture", [folderPath, name], loadCapturedPhoto, bad);
                                    },
                                    bad
                                );
                            },
                            bad
                        );
                    }
                    call(
                        "setCameraID",
                        [0],
                        function () {
                            shoot(3);
                        },
                        failed
                    );
                },
                failed
            );
        }

        function showCount(text) {
            byId("photoPlaceholder").classList.add("hidden");
            var box = byId("countdown");
            box.textContent = text;
            box.className = "countdown";
            void box.offsetWidth; // restart the pop animation
            box.className = "countdown pop" + (text.length > 2 ? " word" : "");
        }

        function flash() {
            var f = byId("flash");
            f.className = "flash";
            void f.offsetWidth;
            f.className = "flash go";
        }

        function startPepperPhotoCapture() {
            captureSequence += 1;
            var scheduledCapture = captureSequence;
            pepperCaptureInProgress = false;
            resetPreview();
            showStatus("photoStatus", "", false);
            var steps = [
                ["3", "Three!"],
                ["2", "Two!"],
                ["1", "One!"],
                ["Cheese!", "Cheese!"]
            ];

            function stillHere() {
                return scheduledCapture === captureSequence && window.closingCurrentStage === "photo";
            }

            function say(text, next) {
                var done = false;
                function go() {
                    if (!done) {
                        done = true;
                        next();
                    }
                }
                window.setTimeout(go, 2500); // never wait forever
                withService(
                    "ALTextToSpeech",
                    function (tts) {
                        var spoken = tts.say("\\rspd=95\\ \\vct=112\\ " + text); // same voice as the dialogs
                        if (spoken && typeof spoken.then === "function") spoken.then(go, go);
                        else window.setTimeout(go, 900);
                    },
                    function () {
                        window.setTimeout(go, 900);
                    }
                );
            }

            function step(i) {
                if (!stillHere()) return;
                if (i >= steps.length) {
                    byId("countdown").className = "countdown hidden";
                    flash();
                    captureWithPepper();
                    return;
                }
                showCount(steps[i][0]);
                say(steps[i][1], function () {
                    window.setTimeout(function () {
                        step(i + 1);
                    }, 350);
                });
            }

            if (typeof window.QiSession !== "function") {
                showManualFallback("Pepper’s speech and camera services are not available on this page.");
                return;
            }
            // freeze first: "3" starts only when the head is in place (at most 2 s)
            var started = false;
            function startCountdown() {
                if (started) return;
                started = true;
                window.setTimeout(function () {
                    step(0);
                }, 300);
            }
            holdStill(HEAD_UP_CAMERA, startCountdown);
            window.setTimeout(startCountdown, 2000);
        }

        // Fallback only: a photo chosen on the tablet is not saved on Pepper, so it has no QR code.
        function loadPhoto(file) {
            if (!file) return;
            if (!file.type || file.type.indexOf("image/") !== 0) {
                showStatus("photoStatus", "Please choose an image file.", true);
                return;
            }
            var reader = new FileReader();
            reader.onload = function (event) {
                var image = new Image();
                image.onload = function () {
                    var scale = Math.min(1, 1600 / Math.max(image.width, image.height));
                    canvas.width = Math.max(1, Math.round(image.width * scale));
                    canvas.height = Math.max(1, Math.round(image.height * scale));
                    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
                    photoName = "";
                    showCapturedImage(false);
                };
                image.onerror = function () {
                    showStatus(
                        "photoStatus",
                        "The selected photo could not be opened. Please try another image.",
                        true
                    );
                };
                image.src = event.target.result;
            };
            reader.onerror = function () {
                showStatus("photoStatus", "The selected photo could not be read. Please try again.", true);
            };
            reader.readAsDataURL(file);
        }

        function applyChristmasFrame() {
            if (!canvas.width || !canvas.height) return;
            drawChristmasFrame(canvas); // photo.js
            preview.src = canvas.toDataURL("image/png");
            preview.classList.remove("hidden");
            canvas.classList.add("hidden");
            byId("photoStage").classList.add("has-preview");
            byId("photoReviewActions").classList.add("hidden");
            showStatus("photoStatus", "", false);
            sharePhoto();
        }

        function showSharePanel(message, canShare) {
            byId("photoFlow").classList.add("hidden");
            byId("shareCard").classList.remove("hidden");
            byId("qrCode").classList.add("hidden");
            byId("qrPlaceholder").classList.remove("hidden");
            byId("finishShare").textContent = canShare ? "I’ve scanned the QR code" : "Continue";
            showStatus("shareStatus", message, !canShare);
            window.scrollTo(0, 0);
        }

        function sharePhoto() {
            if (!photoName) {
                showSharePanel("This photo cannot be shared with a QR code. Please continue.", false);
                return;
            }
            showSharePanel("Preparing your QR code…", true);
            findRobotLanIp(function (ip) {
                if (!ip) {
                    showSharePanel(
                        "Pepper is not connected to Wi-Fi, so the QR code cannot be made. Please continue.",
                        false
                    );
                    return;
                }
                var url =
                    "http://" +
                    ip +
                    "/apps/" +
                    encodeURIComponent(getPackageUid()) +
                    "/pages/photo.html?p=" +
                    encodeURIComponent(photoName);
                displayQr(url);
            });
        }

        function displayQr(url) {
            var qr = byId("qrCode");
            qr.onload = function () {
                qr.classList.remove("hidden");
                byId("qrPlaceholder").classList.add("hidden");
                showStatus("shareStatus", "Then tap the button.", false);
                var note = document.querySelector("#shareCard .privacy-note");
                if (note && robotWifiName)
                    note.textContent =
                        "Your phone must be on the Wi-Fi \u201C" + robotWifiName + "\u201D, like Pepper.";
                raisePepperEvent("onPhotoShared", 1);
            };
            qr.onerror = function () {
                showSharePanel("The QR code could not be shown. Please continue.", false);
            };
            try {
                qr.src = QR.toCanvas(url, 8, 4).toDataURL("image/png"); // qr.js, works offline
                console.log("Photo link in the QR code: " + url);
            } catch (error) {
                showSharePanel("The QR code could not be made. Please continue.", false);
            }
        }

        byId("choosePhoto").addEventListener("click", function () {
            input.click();
        });
        input.addEventListener("change", function () {
            if (input.files && input.files.length) loadPhoto(input.files[0]);
        });
        byId("retakePhoto").addEventListener("click", startPepperPhotoCapture);
        byId("addFrame").addEventListener("click", applyChristmasFrame);
        byId("finishShare").addEventListener("click", function () {
            sendPepperEvent("onTabletDone", 1, function () {
                byId("finishShare").disabled = false;
            });
            showStatus("shareStatus", "Thank you!", false);
            byId("finishShare").disabled = true;
        });

        // The page stays loaded; entering the "photo" stage starts the countdown and the capture.
        window.startPepperPhotoCapture = startPepperPhotoCapture;
        if (window.closingCurrentStage === "photo") startPepperPhotoCapture();
    }

    // ---------- photo with Pepper (on the patient's phone): Pepper strikes a pose ----------
    // Joint angles in radians. Straight arms only, so every pose is safe and looks the same on every robot.
    var LEFT_REST = {
        LShoulderPitch: 1.55,
        LShoulderRoll: 0.13,
        LElbowYaw: -1.22,
        LElbowRoll: -0.5,
        LWristYaw: 0,
        LHand: 0.5
    };
    var RIGHT_REST = {
        RShoulderPitch: 1.55,
        RShoulderRoll: -0.13,
        RElbowYaw: 1.22,
        RElbowRoll: 0.5,
        RWristYaw: 0,
        RHand: 0.5
    };
    function joined(a, b) {
        var o = {},
            k;
        for (k in a) o[k] = a[k];
        for (k in b) o[k] = b[k];
        return o;
    }
    var POSES = {
        hooray: {
            emoji: "\uD83D\uDE4C",
            name: "Hooray!",
            joints: {
                // both arms up in a V
                LShoulderPitch: -1.3,
                LShoulderRoll: 0.45,
                LElbowYaw: -1.3,
                LElbowRoll: -0.15,
                LWristYaw: -0.6,
                LHand: 1,
                RShoulderPitch: -1.3,
                RShoulderRoll: -0.45,
                RElbowYaw: 1.3,
                RElbowRoll: 0.15,
                RWristYaw: 0.6,
                RHand: 1
            }
        },
        hello: {
            emoji: "\uD83D\uDC4B",
            name: "Hello!",
            joints: joined(LEFT_REST, {
                // right hand up high
                RShoulderPitch: -1.35,
                RShoulderRoll: -0.4,
                RElbowYaw: 1.6,
                RElbowRoll: 0.25,
                RWristYaw: 0.4,
                RHand: 1
            })
        },
        fist: {
            emoji: "\uD83D\uDC4A",
            name: "Fist bump",
            joints: joined(LEFT_REST, {
                // right fist straight to the camera
                RShoulderPitch: 0.05,
                RShoulderRoll: -0.12,
                RElbowYaw: 1.4,
                RElbowRoll: 0.08,
                RWristYaw: 0,
                RHand: 0
            })
        }
    };
    var POSE_SECONDS = 15,
        MAX_HOLDS = 3;

    function initPosePage() {
        var timer = null,
            holds = 0;

        function stopTimer() {
            if (timer) {
                window.clearInterval(timer);
                timer = null;
            }
        }
        window.stopPoseTimer = stopTimer;

        function countdown() {
            // 15 s to take the photo, then "are you done?"
            stopTimer();
            var left = POSE_SECONDS;
            holds++;
            byId("poseHint").textContent = "Take your photo now!";
            function show() {
                byId("poseCount").textContent = left;
                byId("poseBar").style.width = (100 * left) / POSE_SECONDS + "%";
            }
            show();
            timer = window.setInterval(function () {
                left--;
                show();
                if (left > 0) return;
                stopTimer();
                var tired = holds >= MAX_HOLDS;
                sendPepperEvent(tired ? "onPoseTired" : "onPoseTimeUp", 1, function () {
                    if (!tired) setStage("pose-done"); // Pepper never answered: ask on the tablet
                });
            }, 1000);
        }

        window.startPose = function (key) {
            // from the dialog (tap or voice)
            var pose = POSES[key] || POSES.hooray;
            holds = 0;
            stopTimer();
            setStage("pose");
            byId("poseEmoji").innerHTML = pose.emoji;
            byId("poseName").textContent = pose.name;
            byId("poseCount").textContent = POSE_SECONDS;
            byId("poseBar").style.width = "100%";
            byId("poseHint").textContent = "Get your phone ready\u2026";
            var names = [],
                angles = [],
                k;
            for (k in pose.joints) {
                names.push(k);
                angles.push(pose.joints[k]);
            }
            holdStill(HEAD_UP_POSE);
            posed = true;
            var started = false;
            function go() {
                if (!started && window.closingCurrentStage === "pose") {
                    started = true;
                    countdown();
                }
            }
            robot("ALMotion", "angleInterpolationWithSpeed", [names, angles, 0.2], go);
            window.setTimeout(go, 4000); // never wait forever
        };

        window.holdPoseLonger = function () {
            // "not yet": same pose, 15 s more
            setStage("pose");
            countdown();
        };

        function tapOnce(button, eventName, fail) {
            button.addEventListener("click", function () {
                if (button.disabled) return;
                button.disabled = true;
                button.classList.add("selected");
                sendPepperEvent(eventName, 1, function () {
                    button.disabled = false;
                    button.classList.remove("selected");
                    if (fail) fail();
                });
                window.setTimeout(function () {
                    button.disabled = false;
                    button.classList.remove("selected");
                }, 2500);
            });
        }
        tapOnce(byId("poseOfferYes"), "onPoseOfferYes");
        tapOnce(byId("poseOfferNo"), "onPoseOfferNo");
        tapOnce(byId("poseDoneYes"), "onPoseDoneYes");
        tapOnce(byId("poseDoneNo"), "onPoseDoneNo");
        tapOnce(byId("poseAgain"), "onPoseAgain");
        var EVENTS = { hooray: "onPoseHooray", hello: "onPoseHello", fist: "onPoseFist" };
        Array.prototype.forEach.call(document.querySelectorAll(".pose-button"), function (button) {
            tapOnce(button, EVENTS[button.getAttribute("data-pose")] || "onPoseHooray");
        });
    }

    // ---------- emoji feedback ----------
    function initFeedbackPage() {
        var choices = document.querySelectorAll(".emoji-button");
        if (!choices.length) return;
        Array.prototype.forEach.call(choices, function (button) {
            button.addEventListener("click", function () {
                Array.prototype.forEach.call(choices, function (choice) {
                    choice.disabled = true;
                    choice.classList.remove("selected");
                });
                button.classList.add("selected");
                showStatus("feedbackStatus", "Thank you! 💛", false);
                sendPepperEvent("onEmojiSelected", button.getAttribute("data-rating") || "no_rating", function () {
                    setStage("feedback"); // Pepper never answered: tap again
                    Array.prototype.forEach.call(choices, function (choice) {
                        choice.disabled = false;
                    });
                });
                window.setTimeout(function () {
                    setStage("complete");
                }, 900);
            });
        });
    }

    routeFromQuery();
    subscribeToClosingStage();
    initNumberPage();
    initPhotoPage();
    initFeedbackPage();
    initPhotoConsent();
    initPosePage();
    findRobotLanIp(function (ip) {
        console.log("Pepper Wi-Fi address: " + (ip || "not found"));
    });
})();
