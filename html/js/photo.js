/* ===== photo.js - Christmas photo frame =====
   Used by closing.html (tablet) and by photo.html (the page the phone opens from the QR code),
   so the photo looks exactly the same on both. */

// Draws the festive frame on a canvas that already contains the photo:
// gold border, a red "Merry Christmas" ribbon on the top edge, a green ribbon at the bottom.
function drawChristmasFrame(canvas) {
    if (!canvas.width || !canvas.height) return;
    var ctx = canvas.getContext("2d");
    var w = canvas.width,
        h = canvas.height;
    var u = Math.min(w, h) / 100; // 1% of the short side
    var border = Math.max(8, Math.round(2.6 * u));

    // soft shade at the top and bottom, so the ribbons stand out
    var g = ctx.createLinearGradient(0, 0, 0, h * 0.22);
    g.addColorStop(0, "rgba(5,48,34,.55)");
    g.addColorStop(1, "rgba(5,48,34,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h * 0.22);
    g = ctx.createLinearGradient(0, h * 0.8, 0, h);
    g.addColorStop(0, "rgba(5,48,34,0)");
    g.addColorStop(1, "rgba(5,48,34,.6)");
    ctx.fillStyle = g;
    ctx.fillRect(0, h * 0.8, w, h * 0.2);

    // gold border + thin cream line
    ctx.strokeStyle = "#f2c95c";
    ctx.lineWidth = border;
    ctx.strokeRect(border / 2, border / 2, w - border, h - border);
    ctx.strokeStyle = "rgba(255,250,240,.85)";
    ctx.lineWidth = Math.max(2, Math.round(0.45 * u));
    var inset = border * 1.6;
    ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);

    var serif = 'Georgia, "Times New Roman", serif';
    // top ribbon: covers the border, the title sits inside it
    var topH = Math.round(13 * u),
        topW = Math.min(w * 0.66, 72 * u),
        topY = Math.round(border * 0.35);
    ribbon(ctx, (w - topW) / 2, topY, topW, topH, "#c9232b", "#8f1821", "#f2c95c", u);
    var size = Math.round(topH * 0.56);
    ctx.font = "italic bold " + size + "px " + serif;
    while (size > 10 && ctx.measureText("Merry Christmas").width > topW * 0.78) {
        size -= 1;
        ctx.font = "italic bold " + size + "px " + serif;
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(0,0,0,.45)";
    ctx.shadowBlur = 0.8 * u;
    ctx.shadowOffsetY = 0.3 * u;
    ctx.fillStyle = "#ffe9a6";
    ctx.fillText("Merry Christmas", w / 2, topY + topH * 0.53);
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    star(ctx, (w - topW) / 2 + topH * 0.45, topY + topH / 2, topH * 0.2, "#ffe9a6");
    star(ctx, (w + topW) / 2 - topH * 0.45, topY + topH / 2, topH * 0.2, "#ffe9a6");

    // bottom ribbon
    var botH = Math.round(8 * u),
        botW = Math.min(w * 0.58, 60 * u),
        botY = h - botH - Math.round(border * 0.35);
    ribbon(ctx, (w - botW) / 2, botY, botW, botH, "#1d684b", "#0d3f2e", "#f2c95c", u);
    size = Math.round(botH * 0.42);
    ctx.font = "bold " + size + "px Arial, Helvetica, sans-serif";
    while (size > 8 && ctx.measureText("A FESTIVE MEMORY WITH PEPPER").width > botW * 0.86) {
        size -= 1;
        ctx.font = "bold " + size + "px Arial, Helvetica, sans-serif";
    }
    ctx.fillStyle = "#fff6dc";
    ctx.fillText("A FESTIVE MEMORY WITH PEPPER", w / 2, botY + botH * 0.54);

    // ornaments in the corners
    var r = Math.max(5, Math.round(2.2 * u)),
        c = inset + r * 1.9;
    drawOrnament(ctx, c, c, r, "#c9232b");
    drawOrnament(ctx, w - c, c, r, "#c9232b");
    drawOrnament(ctx, c, h - c, r, "#f2c95c");
    drawOrnament(ctx, w - c, h - c, r, "#f2c95c");
}

function ribbon(ctx, x, y, w, h, fill, dark, gold, u) {
    var notch = h * 0.35,
        tail = h * 0.55;
    ctx.fillStyle = dark; // folded ends
    ctx.beginPath();
    ctx.moveTo(x + tail * 0.4, y + h * 0.25);
    ctx.lineTo(x - tail, y + h * 0.25);
    ctx.lineTo(x - tail + notch, y + h * 0.75);
    ctx.lineTo(x - tail, y + h * 1.25);
    ctx.lineTo(x + tail * 0.4, y + h * 1.25);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + w - tail * 0.4, y + h * 0.25);
    ctx.lineTo(x + w + tail, y + h * 0.25);
    ctx.lineTo(x + w + tail - notch, y + h * 0.75);
    ctx.lineTo(x + w + tail, y + h * 1.25);
    ctx.lineTo(x + w - tail * 0.4, y + h * 1.25);
    ctx.fill();
    var rad = h * 0.22; // band
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
    ctx.shadowColor = "rgba(0,0,0,.35)";
    ctx.shadowBlur = 1.2 * u;
    ctx.shadowOffsetY = 0.5 * u;
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = gold;
    ctx.lineWidth = Math.max(2, 0.55 * u);
    ctx.stroke();
}

function star(ctx, x, y, r, color) {
    ctx.beginPath();
    for (var i = 0; i < 8; i++) {
        var a = (i * Math.PI) / 4 - Math.PI / 2,
            rr = i % 2 ? r * 0.38 : r;
        ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
}

function drawOrnament(ctx, x, y, radius, color) {
    ctx.beginPath();
    ctx.fillStyle = color;
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.strokeStyle = "#fffaf0";
    ctx.lineWidth = Math.max(1.5, radius * 0.13);
    ctx.arc(x - radius * 0.22, y - radius * 0.22, radius * 0.45, 0, Math.PI * 2);
    ctx.stroke();
}

// ---- phone page (photo.html?p=photo_xxx.jpg): load the photo saved on Pepper, frame it, help to save it ----
(function () {
    var img = document.getElementById("framedPhoto");
    if (!img || !document.body.classList.contains("phone-page")) return; // the tablet also loads this file
    function $(id) {
        return document.getElementById(id);
    }
    var box = $("photoBox"),
        loading = $("phoneLoading"),
        status = $("phoneStatus");
    var actions = $("phoneActions"),
        save = $("phoneSave"),
        share = $("phoneShare");
    var help = $("phoneHelp"),
        retry = $("phoneRetry");
    var ua = navigator.userAgent || "";
    var isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

    function setStatus(text, isError) {
        status.textContent = text;
        status.className = "ph-status" + (isError ? " error" : "");
    }

    var match = (window.location.search || "").match(/[?&]p=([A-Za-z0-9_\-]+\.jpg)/);
    if (!match) {
        loading.hidden = true;
        setStatus("This photo link is not valid. Please scan the QR code again.", true);
        return;
    }
    var d = new Date();
    var fileName =
        "pepper-christmas-" +
        d.getFullYear() +
        "-" +
        ("0" + (d.getMonth() + 1)).slice(-2) +
        "-" +
        ("0" + d.getDate()).slice(-2) +
        ".jpg";
    save.setAttribute("download", fileName);

    function showPhoto(url, blob) {
        img.src = url;
        img.hidden = false;
        loading.hidden = true;
        box.className = "ph-frame";
        save.href = url;
        actions.hidden = false;
        help.hidden = false;
        $(isIOS ? "helpIos" : "helpAndroid").hidden = false;
        setStatus("Merry Christmas! Save your photo to keep it.", false);
        // "Share" only where the phone allows it (needs a secure page, so often hidden)
        try {
            if (blob && window.File && navigator.canShare) {
                var file = new File([blob], fileName, { type: "image/jpeg" });
                if (navigator.canShare({ files: [file] })) {
                    share.hidden = false;
                    share.onclick = function () {
                        navigator
                            .share({ files: [file], title: "My Christmas photo with Pepper" })
                            .catch(function () {});
                    };
                }
            }
        } catch (ignore) {}
    }

    function frame(source) {
        var canvas = document.createElement("canvas");
        canvas.width = source.naturalWidth || source.width;
        canvas.height = source.naturalHeight || source.height;
        canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);
        drawChristmasFrame(canvas);
        if (canvas.toBlob && window.URL && URL.createObjectURL) {
            canvas.toBlob(
                function (blob) {
                    if (blob) showPhoto(URL.createObjectURL(blob), blob);
                    else showPhoto(canvas.toDataURL("image/jpeg", 0.92), null);
                },
                "image/jpeg",
                0.92
            );
        } else {
            showPhoto(canvas.toDataURL("image/jpeg", 0.92), null);
        }
    }

    function load(attempt) {
        var done = false;
        var source = new Image();
        function failed() {
            if (done) return;
            done = true;
            if (attempt < 3) {
                window.setTimeout(function () {
                    load(attempt + 1);
                }, 1500);
                return;
            }
            loading.hidden = true;
            setStatus(
                "Sorry, Pepper could not send the photo. Check that your phone is on the same Wi-Fi as Pepper, then try again.",
                true
            );
            retry.hidden = false;
        }
        var timer = window.setTimeout(failed, 15000);
        source.onload = function () {
            if (done) return;
            done = true;
            window.clearTimeout(timer);
            try {
                frame(source);
            } catch (e) {
                img.src = source.src;
                img.hidden = false;
                loading.hidden = true;
                box.className = "ph-frame";
            }
        };
        source.onerror = function () {
            window.clearTimeout(timer);
            failed();
        };
        source.src = match[1] + "?t=" + new Date().getTime();
    }

    retry.onclick = function () {
        retry.hidden = true;
        loading.hidden = false;
        setStatus("", false);
        load(1);
    };
    load(1);
})();
