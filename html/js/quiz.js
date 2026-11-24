/* UC-02 Christmas Quiz — single-page Pepper WebView controller.
   ES5 syntax is used intentionally for compatibility with older Android WebViews. */
(function () {
  'use strict';

  var QUESTIONS = [
    {
      number: 1,
      question: "What colour is Santa\'s suit?",
      choicePrompt: "Is it red, blue, or green?",
      spokenPrompt: "What colour is Santa\'s suit? Is it red, blue, or green?",
      choices: [ { id: 'A', text: 'Red' }, { id: 'B', text: 'Blue' }, { id: 'C', text: 'Green' } ],
      correct: 'A', answer: 'Red', correctFeedback: 'Red is Santa\'s Christmas colour!'
    },
    {
      number: 2,
      question: "Which animal pulls Santa\'s sleigh?",
      choicePrompt: "Is it a penguin, a reindeer, or a tiger?",
      spokenPrompt: "Which animal pulls Santa\'s sleigh? Is it a penguin, a reindeer, or a tiger?",
      choices: [ { id: 'A', text: 'Penguin' }, { id: 'B', text: 'Reindeer' }, { id: 'C', text: 'Tiger' } ],
      correct: 'B', answer: 'Reindeer', correctFeedback: 'Santa couldn\'t deliver presents without them!'
    },
    {
      number: 3,
      question: "What do people put at the top of a Christmas tree?",
      choicePrompt: "Is it a bell, a hat, or a star?",
      spokenPrompt: "What do people put at the top of a Christmas tree? Is it a bell, a hat, or a star?",
      choices: [ { id: 'A', text: 'Bell' }, { id: 'B', text: 'Hat' }, { id: 'C', text: 'Star' } ],
      correct: 'C', answer: 'Star', correctFeedback: 'Every Christmas tree needs a little sparkle!'
    },
    {
      number: 4,
      question: "What colour is Rudolph\'s nose?",
      choicePrompt: "Is it red, blue, or green?",
      spokenPrompt: "What colour is Rudolph\'s nose? Is it red, blue, or green?",
      choices: [ { id: 'A', text: 'Red' }, { id: 'B', text: 'Blue' }, { id: 'C', text: 'Green' } ],
      correct: 'A', answer: 'Red', correctFeedback: 'Rudolph\'s red nose lights the way for Santa!'
    },
    {
      number: 5,
      question: "Where does Santa enter the house?",
      choicePrompt: "Through a window, a chimney, or the front door?",
      spokenPrompt: "Where does Santa enter the house? Through a window, a chimney, or the front door?",
      choices: [ { id: 'A', text: 'Window' }, { id: 'B', text: 'Chimney' }, { id: 'C', text: 'Front door' } ],
      correct: 'B', answer: 'Chimney', correctFeedback: 'Do not forget to leave some cookies by the fireplace!'
    }
  ];

  var activeStage = 'welcome';
  var currentQuestion = 0;
  var displayedScore = 0;
  var localScore = 0;
  var scoredQuestions = {};
  var hasProcessedCorrectFeedback = false;
  var answerLocked = false;
  var pendingAnswerTimer = null;
  var localAdvanceTimer = null;
  var pepperConnected = false;
  var pepperSession = null;
  var pepperCheerRequested = false;
  var pepperCheerStarted = false;
  var scoreRevealTimer = null;
  var previewMode = /(?:^|[?&])preview=1(?:&|$)/.test(window.location.search || '') || typeof window.QiSession !== 'function';

  function byId(id) { return document.getElementById(id); }

  function clearTimers() {
    if (pendingAnswerTimer !== null) {
      window.clearTimeout(pendingAnswerTimer);
      pendingAnswerTimer = null;
    }
    if (localAdvanceTimer !== null) {
      window.clearTimeout(localAdvanceTimer);
      localAdvanceTimer = null;
    }
  }

  function setText(id, value) {
    var node = byId(id);
    if (node) node.textContent = value;
  }

  function renderResultStars(score) {
    var node = byId('resultStars');
    if (!node) return;
    while (node.firstChild) node.removeChild(node.firstChild);
    for (var i = 0; i < 5; i++) {
      var star = document.createElement('span');
      star.className = 'result-star' + (i < score ? ' is-earned' : '');
      star.textContent = i < score ? '★' : '☆';
      if (i < score) star.style.animationDelay = (i * 0.16) + 's';
      node.appendChild(star);
    }
    node.setAttribute('aria-label', score + ' out of 5 stars earned');
  }

  function updateScore(value) {
    var parsed = parseInt(value, 10);
    if (isNaN(parsed)) return;
    displayedScore = Math.max(0, Math.min(5, parsed));
    setText('scoreCounter', 'SCORE: ' + displayedScore);

    /* A late ALMemory score update always wins over the decorative count-up. */
    if (scoreRevealTimer !== null) {
      window.clearInterval(scoreRevealTimer);
      scoreRevealTimer = null;
    }
    setText('finalScore', String(displayedScore));
    renderResultStars(displayedScore);

    setText('resultMessage', 'Wonderful job!');
  }

  function recordCorrectFeedback(questionNumber) {
    if (previewMode || scoredQuestions[questionNumber]) return;
    scoredQuestions[questionNumber] = true;
    hasProcessedCorrectFeedback = true;
    updateScore(displayedScore + 1);
  }

  function renderQuestion(index) {
    var question = QUESTIONS[index];
    if (!question) return;
    currentQuestion = index;
    answerLocked = false;
    setText('questionCounter', 'QUESTION ' + question.number + ' OF 5');
    setText('questionNumber', String(question.number));
    setText('questionTitle', question.question);
    setText('questionHint', question.choicePrompt);
    setText('questionStatus', 'Say your answer or tap a choice.');
    setText('scoreCounter', 'SCORE: ' + displayedScore);

    var progress = byId('progressFill');
    if (progress) progress.style.width = (question.number * 20) + '%';

    var grid = byId('answerGrid');
    if (!grid) return;
    while (grid.firstChild) grid.removeChild(grid.firstChild);

    for (var i = 0; i < question.choices.length; i++) {
      (function (choice) {
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'answer-button';
        button.setAttribute('data-answer-id', choice.id);
        button.setAttribute('aria-label', 'Answer ' + choice.id + ': ' + choice.text);

        var letter = document.createElement('span');
        letter.className = 'answer-letter';
        letter.setAttribute('aria-hidden', 'true');
        letter.textContent = choice.id;
        button.appendChild(letter);

        var illustration = document.createElement('span');
        illustration.className = 'answer-illustration';
        illustration.setAttribute('aria-hidden', 'true');
        illustration.innerHTML = answerChoiceIllustration(question.number, choice.id);
        button.appendChild(illustration);

        var label = document.createElement('span');
        label.className = 'answer-label';
        label.textContent = choice.text;
        button.appendChild(label);
        button.addEventListener('click', function () { chooseTabletAnswer(choice.id, button); });
        grid.appendChild(button);
      }(question.choices[i]));
    }
  }



  function answerChoiceIllustration(questionNumber, choiceId, instance) {
    var prefix = 'quizArt' + questionNumber + choiceId + (instance ? instance : '');

    function gradient(name, top, bottom) {
      return '<linearGradient id="' + prefix + name + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + top + '"/><stop offset="1" stop-color="' + bottom + '"/></linearGradient>';
    }

    function makeSvg(defs, art) {
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 130" role="img" aria-hidden="true">' +
        '<defs>' + defs + '</defs>' +
        '<circle cx="90" cy="63" r="53" fill="#fff7e5" opacity=".72"/>' +
        '<circle cx="38" cy="33" r="3" fill="#f2c85a" opacity=".75"/><circle cx="143" cy="27" r="2.5" fill="#e9a64d" opacity=".7"/>' +
        '<ellipse cx="90" cy="122" rx="48" ry="4.5" fill="#173d35" opacity=".13"/>' + art + '</svg>';
    }

    function santa(suitTop, suitBottom) {
      var defs = gradient('suit', suitTop, suitBottom) +
        gradient('skin', '#ffe4c7', '#d99570') +
        gradient('gold', '#fff0a5', '#d18a23');
      var art =
        '<path d="M48 116 Q49 82 62 72 Q73 66 90 66 Q107 66 118 72 Q131 82 132 116Z" fill="url(#' + prefix + 'suit)" stroke="#873b2b" stroke-width="2.7" stroke-linejoin="round"/>' +
        '<path d="M48 83 Q34 88 37 109 Q42 117 57 112 L67 86Z M132 83 Q146 88 143 109 Q138 117 123 112 L113 86Z" fill="url(#' + prefix + 'suit)" stroke="#873b2b" stroke-width="2.7"/>' +
        '<path d="M39 106 Q48 111 58 105 L62 114 Q49 123 38 115Z M141 106 Q132 111 122 105 L118 114 Q131 123 142 115Z" fill="#fffaf0" stroke="#dfd2be" stroke-width="1.8"/>' +
        '<path d="M68 72 Q90 88 112 72 L106 116 H74Z" fill="#fffaf0" stroke="#eadfce" stroke-width="1.6"/>' +
        '<rect x="64" y="96" width="52" height="9" rx="4" fill="#292a2b"/><rect x="82" y="92" width="16" height="17" rx="2.5" fill="url(#' + prefix + 'gold)" stroke="#99651e" stroke-width="1.5"/><rect x="87" y="96" width="6" height="9" rx="1" fill="#59422a"/>' +
        '<circle cx="90" cy="50" r="25" fill="url(#' + prefix + 'skin)" stroke="#b9795b" stroke-width="1.8"/>' +
        '<path d="M66 48 Q68 72 90 77 Q112 72 114 48 Q105 57 90 57 Q75 57 66 48Z" fill="#fffdf7" stroke="#d8cbb8" stroke-width="1.7"/>' +
        '<path d="M72 47 Q78 43 83 47 M97 47 Q102 43 108 47" fill="none" stroke="#53372d" stroke-width="2.4" stroke-linecap="round"/><circle cx="78" cy="48" r="2" fill="#30241f"/><circle cx="102" cy="48" r="2" fill="#30241f"/>' +
        '<ellipse cx="90" cy="56" rx="4.5" ry="3.2" fill="#d98d75"/><path d="M82 61 Q90 68 98 61" fill="none" stroke="#8e493b" stroke-width="2" stroke-linecap="round"/>' +
        '<path d="M63 39 Q62 11 88 9 Q112 8 116 40 Q101 31 88 32 Q75 32 63 39Z" fill="url(#' + prefix + 'suit)" stroke="#873b2b" stroke-width="2.5"/>' +
        '<path d="M63 39 Q90 29 116 40" fill="none" stroke="#fffdf7" stroke-width="9" stroke-linecap="round"/><circle cx="113" cy="14" r="8" fill="#fffdf7" stroke="#e0d5c4" stroke-width="1.5"/>' +
        '<path d="M54 85 Q59 76 67 78 M126 85 Q121 76 113 78" fill="none" stroke="#fffdf7" stroke-width="7" stroke-linecap="round"/>';
      return makeSvg(defs, art);
    }

    function reindeer(noseColor) {
      var defs = gradient('fur', '#e5b477', '#9b6037') +
        gradient('antler', '#f0d5a1', '#ae7947') +
        gradient('nose', '#ff8179', noseColor);
      var art =
        '<path d="M66 45 Q49 31 53 12 M61 30 L43 21 M58 20 L48 6 M112 45 Q131 29 126 10 M119 29 L137 18 M122 19 L133 4" fill="none" stroke="url(#' + prefix + 'antler)" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="M58 57 Q39 39 31 54 Q31 70 54 75 M122 57 Q141 39 149 54 Q149 70 126 75" fill="url(#' + prefix + 'fur)" stroke="#754329" stroke-width="2.5"/>' +
        '<path d="M47 66 Q43 35 90 32 Q137 35 133 66 L123 98 Q111 113 90 113 Q69 113 57 98Z" fill="url(#' + prefix + 'fur)" stroke="#754329" stroke-width="2.7"/>' +
        '<path d="M58 83 Q90 66 122 83 Q120 107 90 109 Q60 107 58 83Z" fill="#f8e7cf" stroke="#d4b28d" stroke-width="1.8"/>' +
        '<path d="M65 59 Q73 54 80 59 M100 59 Q107 54 115 59" fill="none" stroke="#5c3b2b" stroke-width="2.6" stroke-linecap="round"/><circle cx="72" cy="60" r="2.8" fill="#241d19"/><circle cx="108" cy="60" r="2.8" fill="#241d19"/>' +
        '<ellipse cx="90" cy="85" rx="12" ry="9.5" fill="url(#' + prefix + 'nose)" stroke="#9b3936" stroke-width="1.8"/><ellipse cx="86" cy="81" rx="3.6" ry="2.5" fill="#fff" opacity=".75"/>' +
        '<path d="M90 94 Q84 101 76 96 M90 94 Q96 101 104 96" fill="none" stroke="#754329" stroke-width="2" stroke-linecap="round"/>' +
        '<path d="M58 108 Q90 119 122 108" fill="none" stroke="#b9283b" stroke-width="9" stroke-linecap="round"/><path d="M88 109 L101 120 L112 110" fill="#d94351" stroke="#9d2633" stroke-width="1.5"/>';
      return makeSvg(defs, art);
    }

    if (questionNumber === 1) {
      if (choiceId === 'A') return santa('#ff7770', '#b71f2d');
      if (choiceId === 'B') return santa('#70c4f5', '#205ca9');
      return santa('#79d39a', '#247348');
    }

    if (questionNumber === 2 && choiceId === 'A') {
      var penguinDefs = gradient('body', '#71869a', '#273c55') +
        gradient('belly', '#ffffff', '#e7f0f1') +
        gradient('scarf', '#ff7771', '#b51e38');
      var penguin =
        '<path d="M61 67 Q34 68 37 101 Q46 112 64 92 M119 67 Q146 68 143 101 Q134 112 116 92" fill="url(#' + prefix + 'body)" stroke="#203247" stroke-width="2.5"/>' +
        '<ellipse cx="90" cy="79" rx="39" ry="43" fill="url(#' + prefix + 'body)" stroke="#203247" stroke-width="2.7"/>' +
        '<ellipse cx="90" cy="84" rx="25" ry="32" fill="url(#' + prefix + 'belly)"/>' +
        '<circle cx="90" cy="37" r="26" fill="url(#' + prefix + 'body)" stroke="#203247" stroke-width="2.7"/>' +
        '<path d="M68 37 Q90 17 112 37 Q108 52 90 54 Q72 52 68 37Z" fill="url(#' + prefix + 'belly)"/>' +
        '<circle cx="81" cy="40" r="3" fill="#182331"/><circle cx="99" cy="40" r="3" fill="#182331"/>' +
        '<path d="M81 49 L99 49 L90 61Z" fill="#f4a92f" stroke="#bf7218" stroke-width="1.5"/>' +
        '<path d="M53 63 Q90 78 127 63 L122 77 Q90 93 58 77Z" fill="url(#' + prefix + 'scarf)" stroke="#9f2637" stroke-width="1.5"/>' +
        '<path d="M105 75 L118 101 L101 104 L94 79Z" fill="#d74350" stroke="#9f2637" stroke-width="1.5"/>' +
        '<path d="M67 112 Q77 103 86 112 L84 120 H63Z M94 112 Q103 103 113 112 L117 120 H96Z" fill="#f4a92f" stroke="#bd741b" stroke-width="1.5"/>';
      return makeSvg(penguinDefs, penguin);
    }

    if (questionNumber === 2 && choiceId === 'B') return reindeer('#c9223a');

    if (questionNumber === 2 && choiceId === 'C') {
      var tigerDefs = gradient('fur', '#ffd078', '#e8792e') +
        gradient('muzzle', '#fff5e3', '#e4c9a5');
      var tiger =
        '<path d="M57 48 Q43 17 62 16 Q75 17 81 33 M123 48 Q137 17 118 16 Q105 17 99 33" fill="url(#' + prefix + 'fur)" stroke="#9a4b25" stroke-width="2.5"/>' +
        '<path d="M62 34 Q69 23 77 36 M118 34 Q111 23 103 36" fill="none" stroke="#fff0d6" stroke-width="5" stroke-linecap="round"/>' +
        '<ellipse cx="90" cy="70" rx="43" ry="45" fill="url(#' + prefix + 'fur)" stroke="#9a4b25" stroke-width="2.8"/>' +
        '<path d="M54 48 Q68 57 75 43 M82 31 Q90 43 98 31 M105 43 Q113 57 126 48 M50 75 Q63 69 66 84 M130 75 Q117 69 114 84 M67 104 Q78 91 82 104 M98 104 Q102 91 113 104" fill="none" stroke="#442a22" stroke-width="6.5" stroke-linecap="round"/>' +
        '<ellipse cx="90" cy="88" rx="25" ry="17" fill="url(#' + prefix + 'muzzle)"/>' +
        '<circle cx="74" cy="65" r="4" fill="#251c18"/><circle cx="106" cy="65" r="4" fill="#251c18"/>' +
        '<path d="M83 84 Q90 77 97 84 Q90 93 83 84Z" fill="#593027"/><path d="M90 91 Q86 99 78 96 M90 91 Q94 99 102 96" fill="none" stroke="#70402c" stroke-width="2" stroke-linecap="round"/>';
      return makeSvg(tigerDefs, tiger);
    }

    if (questionNumber === 3 && choiceId === 'A') {
      var bellDefs = gradient('bell', '#fff2a4', '#d18a20') +
        gradient('ribbon', '#ff7771', '#b71f35');
      var bell =
        '<path d="M90 18 Q78 18 78 32 L72 39 Q53 50 51 86 Q49 96 39 101 H141 Q131 96 129 86 Q127 50 108 39 L102 32 Q102 18 90 18Z" fill="url(#' + prefix + 'bell)" stroke="#986019" stroke-width="2.8"/>' +
        '<path d="M61 82 Q90 91 119 82" fill="none" stroke="#fff7ca" stroke-width="4" opacity=".8"/>' +
        '<path d="M69 45 Q62 61 62 77" fill="none" stroke="#fffbe0" stroke-width="5" stroke-linecap="round" opacity=".8"/>' +
        '<path d="M75 20 Q90 9 105 20 L100 34 H80Z" fill="url(#' + prefix + 'ribbon)" stroke="#a32135" stroke-width="2"/>' +
        '<path d="M90 21 Q71 10 67 22 Q68 38 90 34 Q112 38 113 22 Q109 10 90 21Z" fill="url(#' + prefix + 'ribbon)" stroke="#a32135" stroke-width="2"/>' +
        '<path d="M90 31 L77 43 L84 47 L90 40 L96 47 L103 43Z" fill="#f5c84e" stroke="#b8791e" stroke-width="1.5"/>' +
        '<circle cx="90" cy="105" r="9" fill="#d99a2e" stroke="#986019" stroke-width="2"/>';
      return makeSvg(bellDefs, bell);
    }

    if (questionNumber === 3 && choiceId === 'B') {
      var hatDefs = gradient('hat', '#ff7771', '#b51f32');
      var hat =
        '<path d="M39 91 Q43 48 86 20 Q111 3 132 30 Q113 35 108 61 Q96 87 39 91Z" fill="url(#' + prefix + 'hat)" stroke="#8f1c2b" stroke-width="2.8" stroke-linejoin="round"/>' +
        '<path d="M37 86 Q61 97 103 74 Q122 66 136 80 Q143 91 130 102 Q84 123 41 106 Q29 101 37 86Z" fill="#fffdf7" stroke="#dfd4c3" stroke-width="2.4"/>' +
        '<path d="M54 77 Q69 48 101 35" fill="none" stroke="#ffaaa0" stroke-width="5" stroke-linecap="round" opacity=".65"/>' +
        '<circle cx="133" cy="28" r="13" fill="#fffdf7" stroke="#dfd4c3" stroke-width="2.2"/>' +
        '<path d="M129 21 Q137 17 141 25" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".9"/>';
      return makeSvg(hatDefs, hat);
    }

    if (questionNumber === 3 && choiceId === 'C') {
      var starDefs = gradient('star', '#fff6b3', '#e6a02b');
      var star =
        '<path d="M90 8 L105 48 L148 49 L114 76 L126 119 L90 94 L54 119 L66 76 L32 49 L75 48Z" fill="url(#' + prefix + 'star)" stroke="#a96f1e" stroke-width="3.2" stroke-linejoin="round"/>' +
        '<path d="M90 21 L101 52 L133 53 L108 72 L117 103 L90 84 L63 103 L72 72 L47 53 L79 52Z" fill="#fff4be" opacity=".42"/>' +
        '<path d="M90 27 L95 48 L117 49 L100 62 L106 84 L90 71 L74 84 L80 62 L63 49 L85 48Z" fill="#fffbe0" opacity=".72"/>' +
        '<path d="M26 18 L30 28 L41 29 L32 36 L35 47 L26 41 L17 47 L20 36 L11 29 L22 28Z" fill="#f5d56f"/><path d="M151 21 L154 29 L163 30 L156 36 L158 45 L151 40 L144 45 L146 36 L139 30 L148 29Z" fill="#f5d56f"/>';
      return makeSvg(starDefs, star);
    }

    if (questionNumber === 4) {
      var noseColor = choiceId === 'A' ? '#d9253a' : (choiceId === 'B' ? '#328be0' : '#2eaa68');
      return reindeer(noseColor);
    }

    if (questionNumber === 5 && choiceId === 'A') {
      var windowDefs = gradient('frame', '#f7d89a', '#9e5b31') +
        gradient('glass', '#bce7f5', '#5b9fc5');
      var windowArt =
        '<rect x="37" y="15" width="106" height="99" rx="8" fill="url(#' + prefix + 'frame)" stroke="#74452d" stroke-width="3"/>' +
        '<rect x="47" y="25" width="86" height="78" rx="3" fill="url(#' + prefix + 'glass)" stroke="#fff0d4" stroke-width="3"/>' +
        '<path d="M90 26 V102 M48 64 H132" stroke="#fff5df" stroke-width="8"/>' +
        '<path d="M55 34 L78 57 M101 70 L126 95" stroke="#fff" stroke-width="3" opacity=".45"/>' +
        '<circle cx="111" cy="44" r="8" fill="#fff1b0" opacity=".95"/><path d="M48 25 Q90 0 132 25" fill="none" stroke="#c42c3a" stroke-width="9" stroke-linecap="round"/>' +
        '<path d="M39 31 Q50 45 61 31 M119 31 Q130 45 141 31" fill="none" stroke="#c42c3a" stroke-width="7" stroke-linecap="round"/>' +
        '<path d="M42 104 Q90 96 138 104" fill="none" stroke="#fffdf4" stroke-width="5" stroke-linecap="round"/>' +
        '<circle cx="63" cy="46" r="2.4" fill="#fff"/><circle cx="117" cy="83" r="2.4" fill="#fff"/>';
      return makeSvg(windowDefs, windowArt);
    }

    if (questionNumber === 5 && choiceId === 'B') {
      var chimneyDefs = gradient('brick', '#e8785e', '#a62b32') +
        gradient('snow', '#fffef8', '#e1e9e6');
      var chimneyArt =
        '<path d="M54 38 H126 V115 H54Z" fill="url(#' + prefix + 'brick)" stroke="#7d2328" stroke-width="3"/>' +
        '<path d="M54 58 H126 M54 82 H126 M54 104 H126 M82 39 V58 M108 59 V82 M70 83 V104" stroke="#f7b6a2" stroke-width="3" opacity=".8"/>' +
        '<path d="M43 30 Q90 19 137 30 L132 45 H48Z" fill="url(#' + prefix + 'snow)" stroke="#d7dfd7" stroke-width="2"/>' +
        '<path d="M69 25 Q65 10 80 7 Q95 10 91 25Z" fill="#bd2635" stroke="#8b1c2a" stroke-width="2"/>' +
        '<path d="M66 23 Q80 18 94 23" fill="none" stroke="#fffdf7" stroke-width="7" stroke-linecap="round"/><circle cx="80" cy="8" r="5" fill="#fffdf7"/>' +
        '<path d="M67 9 Q80 1 93 9" fill="none" stroke="#f5dba4" stroke-width="3.5" stroke-linecap="round"/>';
      return makeSvg(chimneyDefs, chimneyArt);
    }

    if (questionNumber === 5 && choiceId === 'C') {
      var doorDefs = gradient('door', '#57a579', '#15543f') +
        gradient('wreath', '#8bd47c', '#21683d') +
        gradient('gold', '#ffeaa0', '#c18428');
      var doorArt =
        '<rect x="45" y="10" width="90" height="106" rx="5" fill="url(#' + prefix + 'door)" stroke="#68462e" stroke-width="3.5"/>' +
        '<rect x="54" y="20" width="72" height="87" rx="3" fill="none" stroke="#b9dfbf" stroke-width="2" opacity=".75"/>' +
        '<rect x="64" y="29" width="52" height="28" rx="2" fill="#b9dfef" stroke="#eaf5e9" stroke-width="3"/>' +
        '<path d="M90 30 V56 M65 43 H115" stroke="#fff" stroke-width="2.5"/>' +
        '<circle cx="90" cy="81" r="19" fill="none" stroke="url(#' + prefix + 'wreath)" stroke-width="9"/>' +
        '<path d="M90 62 V56 M104 68 L110 62 M109 84 L116 87 M90 99 V106 M70 85 L64 89 M75 68 L69 62" stroke="#b5e28e" stroke-width="3.5" stroke-linecap="round"/>' +
        '<path d="M83 77 Q90 68 97 77 Q90 88 83 77Z" fill="#d52e3c"/><path d="M90 72 L82 66 M90 72 L98 66" stroke="#f0bd4f" stroke-width="3" stroke-linecap="round"/>' +
        '<circle cx="119" cy="82" r="4" fill="url(#' + prefix + 'gold)" stroke="#95601c" stroke-width="1.2"/>' +
        '<path d="M47 14 H133" stroke="#f0d18a" stroke-width="5" stroke-linecap="round"/>';
      return makeSvg(doorDefs, doorArt);
    }

    return '';
  }

  function answerIllustration(question) {
    var node = byId('feedbackIllustration');
    /* Render the exact same correct-choice artwork used in the question card.
       A distinct SVG ID suffix avoids duplicate gradient IDs in the hidden question page. */
    if (node && question) {
      node.innerHTML = answerChoiceIllustration(question.number, question.correct, 'Feedback');
    }
  }

  function renderFeedback(questionIndex, isCorrect) {
    var question = QUESTIONS[questionIndex];
    if (!question) return;
    answerLocked = true;
    var card = byId('feedbackCard');
    if (card) card.className = 'quiz-card feedback-card ' + (isCorrect ? 'is-correct' : 'is-try-again');
    setText('feedbackSymbol', isCorrect ? '✓' : '★');
    setText('feedbackKicker', 'QUESTION ' + question.number);
    setText('feedbackTitle', isCorrect ? 'Brilliant! That is correct!' : 'Lovely try!');
    setText('feedbackAnswerLabel', 'The correct answer is');
    setText('feedbackAnswer', question.answer);
    answerIllustration(question);
    setText('feedbackMessage', isCorrect ? question.correctFeedback : 'Keep smiling! You are doing wonderfully.');
  }

  function renderResults() {
    updateScore(displayedScore);
    var progress = byId('progressFill');
    if (progress) progress.style.width = '100%';
  }



  function startScoreCountUp(targetScore) {
    var counter = byId('finalScore');
    if (!counter) return;
    if (scoreRevealTimer !== null) {
      window.clearInterval(scoreRevealTimer);
      scoreRevealTimer = null;
    }
    var target = Math.max(0, Math.min(5, parseInt(targetScore, 10) || 0));
    var current = 0;
    setText('finalScore', '0');
    if (target === 0) return;
    scoreRevealTimer = window.setInterval(function () {
      current += 1;
      setText('finalScore', String(current));
      if (current >= target) {
        window.clearInterval(scoreRevealTimer);
        scoreRevealTimer = null;
      }
    }, 210);
  }

  function startChristmasBackgroundMusic() {
    var audio = byId('christmasBackgroundMusic');
    if (!audio) return;
    try {
      audio.loop = true;
      audio.muted = false;
      audio.volume = 0.15;
      if (!audio.paused && !audio.ended) return;
      var playback = audio.play();
      if (playback && typeof playback.catch === 'function') {
        playback.catch(function (error) {
          /* A later touchscreen gesture retries playback on WebViews with autoplay restrictions. */
          console.warn('Christmas background music awaits a user gesture:', error);
        });
      }
    } catch (error) {
      console.warn('Could not start Christmas background music:', error);
    }
  }

  function stopChristmasBackgroundMusic() {
    var audio = byId('christmasBackgroundMusic');
    if (!audio) return;
    try {
      audio.pause();
      audio.currentTime = 0;
      audio.volume = 0.15;
    } catch (error) {
      console.warn('Could not stop Christmas background music:', error);
    }
  }

  function initChristmasBackgroundMusicUnlock() {
    var audio = byId('christmasBackgroundMusic');
    if (!audio) return;
    function retryFromGesture() {
      if (activeStage !== 'results') startChristmasBackgroundMusic();
    }
    document.addEventListener('touchstart', retryFromGesture, false);
    document.addEventListener('click', retryFromGesture, false);
  }

  function playApplauseSound() {
    var audio = byId('applauseAudio');
    if (!audio) return;
    try {
      audio.pause();
      audio.currentTime = 0;
      /* Stream a real recorded crowd-applause clip; the tablet needs internet access for this sound. */
      audio.volume = 0.62;
      var playback = audio.play();
      if (playback && typeof playback.catch === 'function') {
        playback.catch(function (error) {
          console.warn('Could not start applause audio automatically:', error);
        });
      }
    } catch (error) {
      console.warn('Could not start applause audio:', error);
    }
  }

  /* Confetti settles around the edges and stays on the final score page. */
  /* Persistent Christmas confetti: a bright frame around the score, not over the text. */
  function createConfetti() {
    var container = byId('resultConfetti');
    if (!container) return;
    while (container.firstChild) container.removeChild(container.firstChild);

    var colors = ['#d72f3c', '#f2c64e', '#238452', '#fff7df', '#e58a2f', '#77c9a0'];
    var positions = [
      [2,5],[7,13],[13,4],[20,10],[28,4],[36,9],[45,3],[55,7],[64,3],[73,9],[82,4],[91,12],[97,5],
      [1,22],[4,39],[2,57],[6,73],[3,89],[9,96],
      [99,24],[95,39],[98,55],[94,72],[98,88],[91,96],
      [15,95],[25,98],[36,94],[48,98],[60,94],[72,98],[84,94],
      [11,24],[19,34],[82,27],[89,34],[14,74],[23,84],[77,80],[87,68],
      [31,17],[68,18],[7,51],[93,51]
    ];

    for (var i = 0; i < positions.length; i++) {
      var isStar = (i % 6 === 1);
      var isRound = !isStar && (i % 4 === 0);
      var piece = document.createElement('span');
      piece.className = 'confetti-piece' + (isRound ? ' confetti-round' : '') + (isStar ? ' confetti-star' : '');
      piece.style.left = positions[i][0] + '%';
      piece.style.top = positions[i][1] + '%';
      var color = colors[i % colors.length];
      piece.style.backgroundColor = isStar ? 'transparent' : color;
      piece.style.color = color;
      piece.style.opacity = (0.72 + (i % 3) * 0.09).toFixed(2);
      if (isStar) {
        piece.textContent = '✦';
        piece.style.fontSize = (12 + (i % 3) * 3) + 'px';
        piece.style.width = 'auto';
        piece.style.height = 'auto';
      } else {
        piece.style.width = (6 + (i % 4) * 2) + 'px';
        piece.style.height = (9 + (i % 3) * 3) + 'px';
      }
      piece.style.transform = 'rotate(' + ((i * 37) % 170 - 85) + 'deg)';
      piece.style.animationDelay = ((i % 8) * 0.035) + 's';
      piece.style.webkitAnimationDelay = ((i % 8) * 0.035) + 's';
      container.appendChild(piece);
    }
  }

  function runTabletCelebration() {
    var screen = byId('screen-results');
    if (!screen) return;

    screen.classList.remove('celebration-active');
    createConfetti();
    /* Reflow restarts the one-time trophy, score, and five-star reveal. */
    if (screen.offsetWidth) { /* intentional layout read */ }
    screen.classList.add('celebration-active');

    var stars = byId('resultStars');
    if (stars) {
      var allStars = stars.querySelectorAll('.result-star');
      for (var i = 0; i < allStars.length; i++) {
        allStars[i].style.animationDelay = (i * 0.16) + 's';
      }
    }
  }

  function playPepperCheer() {
    if (!pepperCheerRequested || !pepperSession || pepperCheerStarted) return;
    pepperCheerStarted = true;

    pepperSession.service('ALAnimationPlayer').then(function (animationPlayer) {
      function runFallbackCheer(primaryError) {
        console.warn('Pepper two-arm overhead gesture unavailable; trying the built-in upward gesture:', primaryError);
        try {
          var fallbackRun = animationPlayer.run('animations/Stand/Gestures/ShowSky_8');
          if (fallbackRun && typeof fallbackRun.then === 'function') {
            fallbackRun.then(function () {
              console.log('Pepper fallback cheer gesture completed.');
            }, function (fallbackError) {
              console.error('Pepper fallback cheer gesture failed:', fallbackError);
            });
          }
        } catch (fallbackError) {
          console.error('Pepper fallback cheer gesture could not start:', fallbackError);
        }
      }

      try {
        /* Hey_2 is the pre-installed Pepper gesture that raises both arms overhead and waves twice. */
        var cheerRun = animationPlayer.run('animations/Stand/Gestures/Hey_2');
        if (cheerRun && typeof cheerRun.then === 'function') {
          cheerRun.then(function () {
            console.log('Pepper overhead cheer completed.');
          }, runFallbackCheer);
        } else {
          console.log('Pepper overhead cheer gesture requested.');
        }
      } catch (error) {
        runFallbackCheer(error);
      }
    }, function (error) {
      console.error('Could not access Pepper ALAnimationPlayer:', error);
      pepperCheerStarted = false;
    });
  }

  function requestPepperCheer() {
    pepperCheerRequested = true;
    playPepperCheer();
  }

  function startFinalCelebration() {
    runTabletCelebration();
    playApplauseSound();
    requestPepperCheer();
  }

  function setStage(stage) {
    stage = String(stage || 'welcome');
    clearTimers();
    var previousStage = activeStage;
    activeStage = stage;
    if (stage === 'results') stopChristmasBackgroundMusic();
    else startChristmasBackgroundMusic();

    var screens = document.querySelectorAll('.stage-screen');
    for (var i = 0; i < screens.length; i++) {
      screens[i].classList.remove('active');
    }

    if (stage === 'welcome') {
      if (previousStage !== 'welcome') {
        localScore = 0;
        scoredQuestions = {};
        hasProcessedCorrectFeedback = false;
        pepperCheerRequested = false;
        pepperCheerStarted = false;
        updateScore(0);
      }
      byId('screen-welcome').classList.add('active');
      answerLocked = false;
      return;
    }

    var questionMatch = stage.match(/^q([1-5])$/);
    if (questionMatch) {
      byId('screen-quiz').classList.add('active');
      renderQuestion(parseInt(questionMatch[1], 10) - 1);
      return;
    }

    var feedbackMatch = stage.match(/^feedback([1-5])(correct|wrong)$/);
    if (feedbackMatch) {
      var feedbackQuestion = parseInt(feedbackMatch[1], 10);
      var isCorrect = feedbackMatch[2] === 'correct';
      if (isCorrect) recordCorrectFeedback(feedbackQuestion);
      byId('screen-feedback').classList.add('active');
      renderFeedback(feedbackQuestion - 1, isCorrect);
      return;
    }

    if (stage === 'results') {
      byId('screen-results').classList.add('active');
      renderResults();
      if (previousStage !== 'results') {
        startScoreCountUp(displayedScore);
        startFinalCelebration();
      }
      return;
    }

    /* Unknown or stale ALMemory values safely return to the welcome screen. */
    byId('screen-welcome').classList.add('active');
  }

  function raisePepperEvent(name, value) {
    if (typeof window.QiSession !== 'function') return false;
    try {
      window.QiSession(function (session) {
        pepperSession = session;
        if (pepperCheerRequested) playPepperCheer();
        session.service('ALMemory').then(function (memory) {
          memory.raiseEvent(name, value === undefined ? 1 : value).then(function () {
            console.log('Pepper quiz event sent:', name);
          }, function (error) {
            console.error('Could not raise quiz event ' + name + ':', error);
            setText('questionStatus', 'Pepper did not receive that choice. Please try again.');
            unlockCurrentQuestion();
          });
        }, function (error) {
          console.error('Could not access ALMemory:', error);
          setText('questionStatus', 'Pepper is not connected. Please try again.');
          unlockCurrentQuestion();
        });
      }, function (error) {
        console.error('QiSession connection failed:', error);
        setText('questionStatus', 'Pepper is not connected. Please try again.');
        unlockCurrentQuestion();
      });
      return true;
    } catch (error) {
      console.error('Could not send Pepper quiz event:', error);
      return false;
    }
  }

  /* Tablet tap -> dialog, reliably: stop Pepper talking, raise the event and repeat it
     until the dialog confirms with "pepperAck" (Pepper can miss an event while it talks). */
  var ackWaiting = [];
  function sendAnswerEvent(name, stage, onFail) {
    var tries = 0, done = false;
    ackWaiting.push(function () { done = true; });
    function attempt() {
      if (done) return;
      if (activeStage !== stage || !answerLocked) { done = true; return; }   // answered by voice meanwhile
      if (tries >= 5) { done = true; onFail(); return; }
      tries++;
      if (pepperSession) pepperSession.service('ALTextToSpeech').then(function (t) { t.stopAll(); }, function () {});
      window.setTimeout(function () { if (!done) raisePepperEvent(name, 1); }, 200);
      window.setTimeout(attempt, 2000);
    }
    attempt();
  }

  function unlockCurrentQuestion() {
    answerLocked = false;
    var buttons = document.querySelectorAll('#answerGrid .answer-button');
    for (var i = 0; i < buttons.length; i++) buttons[i].disabled = false;
  }

  function chooseTabletAnswer(answerId, button) {
    if (answerLocked || !QUESTIONS[currentQuestion]) return;
    answerLocked = true;
    if (button) button.classList.add('selected');
    var buttons = document.querySelectorAll('#answerGrid .answer-button');
    for (var i = 0; i < buttons.length; i++) buttons[i].disabled = true;
    setText('questionStatus', 'Lovely choice! Pepper is checking your answer…');

    var question = QUESTIONS[currentQuestion];
    var eventName = 'onQuizQ' + question.number + answerId;

    if (previewMode) {
      handlePreviewAnswer(answerId);
      return;
    }

    /* If QiChat never confirms, restore the choices rather than trapping the user. */
    sendAnswerEvent(eventName, activeStage, function () {
      if (/^q/.test(activeStage) && answerLocked) {
        setText('questionStatus', 'Please tap your choice again or tell Pepper your answer.');
        unlockCurrentQuestion();
      }
    });
  }

  function handlePreviewAnswer(answerId) {
    var question = QUESTIONS[currentQuestion];
    var isCorrect = answerId === question.correct;
    if (isCorrect) {
      localScore += 1;
      updateScore(localScore);
    }
    var feedbackStage = 'feedback' + question.number + (isCorrect ? 'correct' : 'wrong');
    setStage(feedbackStage);
    localAdvanceTimer = window.setTimeout(function () {
      if (question.number < 5) setStage('q' + (question.number + 1));
      else {
        updateScore(localScore);
        setStage('results');
      }
    }, 2300);
  }

  function subscribeToQuizMemory() {
    if (previewMode || typeof window.QiSession !== 'function') {
      setText('welcomeStatus', 'Preview mode: tap Start the quiz to try all five questions.');
      var previewButton = byId('previewStart');
      if (previewButton) previewButton.classList.remove('hidden');
      return;
    }

    try {
      window.QiSession(function (session) {
        pepperSession = session;
        if (pepperCheerRequested) playPepperCheer();
        session.service('ALMemory').then(function (memory) {
          pepperConnected = true;
          setText('welcomeStatus', 'Pepper is ready. Listen to each question and answer by voice or touch.');

          memory.subscriber('pepperAck').then(function (subscriber) {
            subscriber.signal.connect(function () {
              var w = ackWaiting; ackWaiting = [];
              for (var i = 0; i < w.length; i++) w[i]();
            });
          }, function () {});

          memory.subscriber('quizStage').then(function (subscriber) {
            subscriber.signal.connect(function (value) { setStage(value); });
            if (typeof memory.getData === 'function') {
              memory.getData('quizStage').then(function (value) {
                if (value !== null && value !== undefined && String(value) !== '') setStage(value);
              }, function (error) { console.warn('Could not read quizStage:', error); });
            }
          }, function (error) { console.error('Could not subscribe to quizStage:', error); });

          /* Seed the score if the page is opened after the quiz has already begun.
             During play, correct feedback stages update the tablet score directly. */
          if (typeof memory.getData === 'function') {
            memory.getData('quizScore').then(function (value) {
              if (!hasProcessedCorrectFeedback) updateScore(value);
            }, function (error) {
              console.warn('Could not read quizScore:', error);
            });
          }
        }, function (error) {
          console.error('Could not access ALMemory:', error);
          setText('welcomeStatus', 'Pepper connection is unavailable. Please restart the quiz behavior.');
        });
      }, function (error) {
        console.error('QiSession connection failed:', error);
        setText('welcomeStatus', 'Pepper connection is unavailable. Please restart the quiz behavior.');
      });
    } catch (error) {
      console.error('Could not subscribe to quiz memory:', error);
      setText('welcomeStatus', 'Pepper connection is unavailable. Please restart the quiz behavior.');
    }
  }

  function initPreviewStart() {
    var button = byId('previewStart');
    if (!button) return;
    button.addEventListener('click', function () {
      localScore = 0;
      scoredQuestions = {};
      hasProcessedCorrectFeedback = false;
      updateScore(0);
      setStage('q1');
    });
  }

  function initApplauseAudioUnlock() {
    var audio = byId('applauseAudio');
    if (!audio) return;
    var primed = false;
    function primeAudio(event) {
      if (primed) return;
      try {
        audio.muted = true;
        var attempt = audio.play();
        if (attempt && typeof attempt.then === 'function') {
          attempt.then(function () {
            audio.pause();
            audio.currentTime = 0;
            audio.muted = false;
            primed = true;
          }, function () {
            audio.muted = false;
          });
        } else {
          audio.pause();
          audio.currentTime = 0;
          audio.muted = false;
          primed = true;
        }
      } catch (ignore) {
        audio.muted = false;
      }
    }
    document.addEventListener('touchstart', primeAudio, false);
    document.addEventListener('click', primeAudio, false);
  }

  function initialStageFromQuery() {
    var match = (window.location.search || '').match(/[?&]stage=([^&]*)/);
    if (!match || !match[1]) return 'welcome';
    try { return decodeURIComponent(match[1].replace(/\+/g, ' ')); }
    catch (ignore) { return 'welcome'; }
  }

  initChristmasBackgroundMusicUnlock();
  setStage(initialStageFromQuery());
  initPreviewStart();
  initApplauseAudioUnlock();
  subscribeToQuizMemory();
}());
