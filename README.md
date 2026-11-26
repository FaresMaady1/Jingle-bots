# Pepper — Christmas at the Hospital (Jingle Bots)

Choregraphe project (NAOqi 2.5) for course GIN456: Pepper entertains hospital patients with Christmas activities.
Open `memo cards.pml` in Choregraphe and run the behavior on a real Pepper.

## Flow

```
Welcome page ──► Greeting (UC-01) ──► Memory Cards (UC-03) ─┐
                     │          ├──► Quiz (UC-02)           ├─► Activities page ─► Greeting ("What's next?")
                     │          └──► Story (UC-05)          ┘
                     └─ "I'm done" / "No" ──► Closing (UC-06): lucky number, photo + QR, pose, feedback ─► Welcome page
```

In `behavior_1/behavior.xar` every game is a **dialog box** with its own **page box** (`… page`, parameter `Page`).
`Christmas music` plays the background song; `Session setup` turns speech gestures on and unloads the dialogs at the end.

## Files

| Folder | Content |
| --- | --- |
| `greeting/`, `memoCards/`, `PlayChristmasQuiz/`, `story/`, `close_interaction/` | QiChat dialogs (`*_enu.top`) |
| `html/pages/` | one page per activity (`start`, `memorycards`, `quiz`, `story`, `closing`) + `photo.html` for the phone |
| `html/js/` | one script per page + `pepper.js` (shared helpers) + `qr.js` (offline QR codes) |
| `html/css/` | one style sheet per page (`pepper.css` is shared by start and memory cards) |
| `html/pics/story/`, `html/sounds/` | story pictures, songs |

## Conventions

- **Voice:** every spoken line starts with `\rspd=95\ \vct=112\` (story narration: `\rspd=90\ \vct=110\`).
- **Dialog → page:** `^sCall(ALMemory.raiseEvent("<key>", value))` (e.g. `quizStage`, `storyScene`, `pepperScreen`);
  pages listen with `onPepperEvent(key, callback)`.
- **Page → dialog:** taps use `send("<event>")` from `pepper.js`; the matching rule starts with
  `^sCall(ALMemory.raiseEvent("pepperAck", 1))`, so a tap is never lost while Pepper talks.
- **Tablet code is ES5** (Pepper's Android WebView is old). Formatting: Prettier, settings in `.prettierrc.json`.
