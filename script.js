/**
 * RezBot – Professional Quiz Engine v4.0
 * Fully integrated with new HTML features:
 *  - Bookmark system
 *  - Explanation box
 *  - Sound feedback
 *  - Toast notifications
 *  - Score ring on results
 *  - Review wrong answers mode
 *  - Confirm exit modal
 *  - Keyboard shortcuts (handled in HTML + here for Enter/Esc)
 *  - Auto-advance after correct answer
 *  - Image container visibility fix
 */

const BANKS_URL    = 'https://raw.githubusercontent.com/JediKedy/med_quiz_app_questions/refs/heads/main/banks.json';
const BASE_RAW_URL = 'https://raw.githubusercontent.com/JediKedy/med_quiz_app_questions/refs/heads/main/';

let bankData = {};

/** Central app state */
let state = {
    questions:       [],   // Array of question objects
    currentIndex:    0,    // Current question index
    userAnswers:     {},   // { index: { chosen, isCorrect } }
    currentBankName: '',   // Display name of the active bank
    bookmarks:       [],   // Array of bookmarked question indices
    isReviewMode:    false // true when reviewing wrong answers only
};

// ════════════════════════════════════════════════════════
//  INIT
// ════════════════════════════════════════════════════════
async function init() {
    try {
        showToast('Yüklənir...', 'info', 60000);

        const res = await fetch(BANKS_URL);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        bankData = await res.json();

        showToast('Hazırdır ✓', 'success', 1500);

        // Check for saved progress
        const saved = localStorage.getItem('medquiz_v2_progress');
        if (saved) {
            document.getElementById('resume-alert').classList.remove('hide');
        }

        renderCategories();

    } catch (e) {
        console.error('Məlumat yüklənərkən xəta:', e);
        showToast('Yükləmə xətası! İnternet bağlantısını yoxlayın.', 'error', 5000);
        document.getElementById('menu-title').textContent = 'Yükləmə xətası ❌';
    }
}

// ════════════════════════════════════════════════════════
//  MENU NAVIGATION
// ════════════════════════════════════════════════════════
function renderCategories() {
    updateView('setup');
    toggleJumpModal(false);

    const container = document.getElementById('buttons-container');
    container.innerHTML = '';
    document.getElementById('menu-title').textContent = 'Bölmə Seçin';
    document.getElementById('main-back-btn').classList.add('hide');

    Object.keys(bankData).forEach(cat =>
        createMenuBtn(cat, () => renderBanks(cat), container)
    );
}

function renderBanks(category) {
    const container = document.getElementById('buttons-container');
    container.innerHTML = '';
    document.getElementById('menu-title').textContent = category;
    document.getElementById('main-back-btn').classList.remove('hide');

    const items = bankData[category];
    Object.keys(items).forEach(item => {
        const val = items[item];
        if (typeof val === 'object' && !val.banks && !val.parts) {
            createMenuBtn(item, () => renderSubBanks(category, item), container);
        } else {
            createMenuBtn(item, () => askShuffle(item, val), container);
        }
    });
}

function renderSubBanks(cat, sub) {
    const container = document.getElementById('buttons-container');
    container.innerHTML = '';
    document.getElementById('menu-title').textContent = sub;
    document.getElementById('main-back-btn').classList.remove('hide');

    const items = bankData[cat][sub];
    Object.keys(items).forEach(item =>
        createMenuBtn(item, () => askShuffle(item, items[item]), container)
    );
}

function createMenuBtn(text, onClick, container) {
    const btn = document.createElement('button');
    btn.className = [
        'cat-card flex items-center justify-between p-5 sm:p-6',
        'bg-white dark:bg-zinc-900',
        'border border-zinc-100 dark:border-zinc-800',
        'rounded-2xl text-left group animate-in',
        'hover:border-indigo-500 dark:hover:border-indigo-500',
    ].join(' ');

    btn.innerHTML = `
        <span class="font-bold text-zinc-700 dark:text-zinc-200 text-sm sm:text-base leading-snug pr-4">${text}</span>
        <svg class="flex-shrink-0 h-5 w-5 text-zinc-300 group-hover:text-indigo-500 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M9 5l7 7-7 7"/>
        </svg>`;

    btn.onclick = onClick;
    container.appendChild(btn);
}

// ════════════════════════════════════════════════════════
//  SHUFFLE PROMPT
// ════════════════════════════════════════════════════════
function askShuffle(name, config) {
    const container = document.getElementById('buttons-container');
    // Encode safely – avoid issues with special chars in inline onclick
    const encoded = encodeURIComponent(JSON.stringify(config));
    const safeName = name.replace(/'/g, '&#39;');

    container.innerHTML = `
        <div class="col-span-full bg-indigo-50 dark:bg-indigo-900/10 p-8 sm:p-10 rounded-[2rem]
                    border border-indigo-100 dark:border-indigo-900/30 text-center animate-in space-y-6">
            <h4 class="text-xl sm:text-2xl font-black uppercase tracking-tight text-indigo-900 dark:text-indigo-100">${safeName}</h4>
            <div class="flex flex-col sm:flex-row gap-3">
                <button onclick="loadQuiz('${encoded}', true, '${safeName}')"
                    class="flex-1 py-5 bg-indigo-600 text-white rounded-2xl font-black text-xs tracking-widest uppercase
                           shadow-xl shadow-indigo-500/20 hover:bg-indigo-700 transition-all active:scale-95">
                    🔀 Qarışdır
                </button>
                <button onclick="loadQuiz('${encoded}', false, '${safeName}')"
                    class="flex-1 py-5 bg-white dark:bg-zinc-900 border-2 border-zinc-200 dark:border-zinc-700
                           rounded-2xl font-black text-xs tracking-widest uppercase
                           hover:border-indigo-500 hover:text-indigo-600 transition-all active:scale-95">
                    📋 Ardı-ardına
                </button>
            </div>
        </div>`;
}

// ════════════════════════════════════════════════════════
//  QUIZ LOADER
// ════════════════════════════════════════════════════════
async function loadQuiz(configRaw, shuffle, bankName) {
    document.getElementById('menu-title').textContent = 'Hazırlanır...';
    showToast('Suallar yüklənir...', 'info', 30000);

    const config = JSON.parse(decodeURIComponent(configRaw));
    let questions = [];

    try {
        if (config.banks || config.parts) {
            const targets = config.banks || Object.keys(config.parts);
            for (const b of targets) {
                const path = findPath(b);
                if (!path) throw new Error(`Path not found: ${b}`);
                const data = await (await fetch(BASE_RAW_URL + path)).json();
                let qList = data.questions;
                if (config.parts) {
                    qList = [...qList]
                        .sort(() => 0.5 - Math.random())
                        .slice(0, config.parts[b]);
                }
                questions = [...questions, ...qList];
            }
        } else {
            const data = await (await fetch(BASE_RAW_URL + config)).json();
            questions = data.questions;
        }

        if (shuffle) questions = [...questions].sort(() => 0.5 - Math.random());

        if (!questions.length) throw new Error('No questions found');

        state = {
            questions,
            currentIndex:    0,
            userAnswers:     {},
            currentBankName: bankName,
            bookmarks:       [],
            isReviewMode:    false,
        };

        showToast(`${questions.length} sual hazır ✓`, 'success', 2000);
        updateView('quiz');
        showQuestion();

    } catch (err) {
        console.error('loadQuiz error:', err);
        showToast('Sınaq yüklənərkən xəta baş verdi!', 'error', 4000);
        renderCategories();
    }
}

/** Recursively find file path for a bank name */
function findPath(target) {
    for (const c in bankData) {
        if (typeof bankData[c][target] === 'string') return bankData[c][target];
        for (const s in bankData[c]) {
            if (bankData[c][s] && bankData[c][s][target]) return bankData[c][s][target];
        }
    }
    return null;
}

// ════════════════════════════════════════════════════════
//  SHOW QUESTION
// ════════════════════════════════════════════════════════
function showQuestion() {
    saveToStorage();

    const q        = state.questions[state.currentIndex];
    const answered = state.userAnswers[state.currentIndex];
    const total    = state.questions.length;

    // ── Header labels ────────────────────────────────────
    document.getElementById('q-number-label').textContent =
        `SUAL ${state.currentIndex + 1} / ${total}`;

    // ── Progress bar ─────────────────────────────────────
    const percent = Math.round(((state.currentIndex + 1) / total) * 100);
    document.getElementById('progress-bar').style.width = `${percent}%`;
    document.getElementById('progress-percent').textContent = `${percent}%`;

    // ── Scoreboard ───────────────────────────────────────
    const results = Object.values(state.userAnswers);
    document.getElementById('correct-count').textContent   = results.filter(r => r.isCorrect).length;
    document.getElementById('incorrect-count').textContent = results.filter(r => !r.isCorrect).length;

    // ── Question text ─────────────────────────────────────
    document.getElementById('question-text').textContent = q.question;

    // ── Image ─────────────────────────────────────────────
    const imgCont = document.getElementById('image-container');
    if (q.image) {
        imgCont.classList.remove('hidden');
        imgCont.classList.add('flex');
        imgCont.innerHTML = `
            <img src="${BASE_RAW_URL + q.image}"
                 class="max-h-64 w-full object-contain rounded-2xl border border-zinc-200 dark:border-zinc-700 shadow-lg"
                 alt="Sual şəkli"
                 loading="lazy">`;
    } else {
        imgCont.classList.add('hidden');
        imgCont.classList.remove('flex');
        imgCont.innerHTML = '';
    }

    // ── Explanation box ───────────────────────────────────
    const expBox  = document.getElementById('explanation-box');
    const expText = document.getElementById('explanation-text');
    if (answered && q.explanation) {
        expText.textContent = q.explanation;
        expBox.classList.remove('hide');
    } else {
        expBox.classList.add('hide');
    }

    // ── Bookmark button ───────────────────────────────────
    const bmBtn = document.getElementById('bookmark-btn');
    const isBookmarked = state.bookmarks.includes(state.currentIndex);
    bmBtn.textContent = isBookmarked ? '🔖' : '🔖';
    bmBtn.style.color = isBookmarked ? '#f59e0b' : '';
    bmBtn.style.borderColor = isBookmarked ? '#f59e0b' : '';

    // ── Options ───────────────────────────────────────────
    const optCont = document.getElementById('options-container');
    optCont.innerHTML = '';

    q.options.forEach((opt, i) => {
        const btn = document.createElement('button');
        btn.className = [
            'option-btn p-4 sm:p-5 border-2 border-zinc-100 dark:border-zinc-700',
            'rounded-2xl bg-white dark:bg-zinc-900',
            'font-medium text-sm sm:text-base text-zinc-800 dark:text-zinc-200',
            'outline-none select-none',
        ].join(' ');

        // Option letter prefix
        const letter = String.fromCharCode(65 + i); // A, B, C…
        btn.innerHTML = `<span class="inline-flex items-baseline gap-3">
            <span class="flex-shrink-0 w-6 h-6 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400
                         text-[10px] font-black flex items-center justify-center leading-none"
                  style="display:inline-flex">${letter}</span>
            <span>${opt}</span>
        </span>`;

        if (answered) {
            btn.disabled = true;
            if (i === q.correct) {
                btn.classList.add('correct');
            } else if (i === answered.chosen && i !== q.correct) {
                btn.classList.add('incorrect');
            } else {
                btn.classList.add('dimmed');
            }
        } else {
            btn.onclick = () => handleAnswer(i, q.correct);
        }

        optCont.appendChild(btn);
    });

    // ── Bookmarks strip ───────────────────────────────────
    renderBookmarkStrip();
}

// ════════════════════════════════════════════════════════
//  ANSWER HANDLER
// ════════════════════════════════════════════════════════
function handleAnswer(chosen, correct) {
    const isCorrect = chosen === correct;

    state.userAnswers[state.currentIndex] = { chosen, isCorrect };

    // Audio feedback
    if (isCorrect) {
        window.playCorrectSound?.();
    } else {
        window.playIncorrectSound?.();
        // Shake the incorrect button
        const btns = document.querySelectorAll('.option-btn');
        if (btns[chosen]) btns[chosen].classList.add('shake');
    }

    // Re-render to show correct/wrong styling + explanation
    showQuestion();

    // Auto-advance after a short delay (only for correct answers, wrong ones keep visible)
    if (isCorrect) {
        setTimeout(() => nextQuestion(), 1000);
    } else {
        setTimeout(() => nextQuestion(), 2000);
    }
}

// ════════════════════════════════════════════════════════
//  NAVIGATION
// ════════════════════════════════════════════════════════
function nextQuestion() {
    if (state.currentIndex < state.questions.length - 1) {
        state.currentIndex++;
        showQuestion();
        scrollToTop();
    } else {
        finishQuiz();
    }
}

function prevQuestion() {
    if (state.currentIndex > 0) {
        state.currentIndex--;
        showQuestion();
        scrollToTop();
    }
}

function scrollToTop() {
    document.getElementById('quiz-area')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ════════════════════════════════════════════════════════
//  JUMP MODAL
// ════════════════════════════════════════════════════════
function toggleJumpModal(show) {
    const modal = document.getElementById('jump-modal');
    if (show && (!state.questions || state.questions.length === 0)) return;

    if (show) {
        modal.classList.remove('hide');
        document.getElementById('jump-range-info').textContent =
            `1 – ${state.questions.length} arası nömrə daxil edin`;
        const input = document.getElementById('jump-input-modal');
        input.value = state.currentIndex + 1;
        setTimeout(() => { input.focus(); input.select(); }, 120);
    } else {
        modal.classList.add('hide');
    }
}

function handleJumpSubmit() {
    const input = document.getElementById('jump-input-modal');
    const val   = parseInt(input.value, 10);

    if (val >= 1 && val <= state.questions.length) {
        state.currentIndex = val - 1;
        toggleJumpModal(false);
        showQuestion();
    } else {
        // Visual shake feedback on invalid input
        input.style.borderColor = '#ef4444';
        input.classList.add('shake');
        setTimeout(() => {
            input.style.borderColor = '';
            input.classList.remove('shake');
        }, 500);
        showToast(`1 – ${state.questions.length} arası daxil edin`, 'error');
    }
}

// ════════════════════════════════════════════════════════
//  BOOKMARKS
// ════════════════════════════════════════════════════════
function toggleBookmark() {
    const idx  = state.currentIndex;
    const already = state.bookmarks.indexOf(idx);

    if (already === -1) {
        state.bookmarks.push(idx);
        showToast(`Sual ${idx + 1} əlfəcinə əlavə edildi 🔖`, 'info');
    } else {
        state.bookmarks.splice(already, 1);
        showToast(`Əlfəcindən silindi`, 'default');
    }

    // Update bookmark button appearance immediately
    const bmBtn = document.getElementById('bookmark-btn');
    const isBookmarked = state.bookmarks.includes(idx);
    bmBtn.style.color       = isBookmarked ? '#f59e0b' : '';
    bmBtn.style.borderColor = isBookmarked ? '#f59e0b' : '';

    renderBookmarkStrip();
    saveToStorage();
}

function renderBookmarkStrip() {
    const strip = document.getElementById('bookmark-strip');
    const chips = document.getElementById('bookmark-chips');

    if (!state.bookmarks.length) {
        strip.classList.add('hide');
        return;
    }

    strip.classList.remove('hide');
    chips.innerHTML = '';

    [...state.bookmarks].sort((a, b) => a - b).forEach(idx => {
        const chip = document.createElement('button');
        chip.className = [
            'px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all active:scale-95',
            idx === state.currentIndex
                ? 'bg-amber-400 text-white shadow-lg shadow-amber-300/30'
                : 'bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 hover:bg-amber-400 hover:text-white',
        ].join(' ');
        chip.textContent = `#${idx + 1}`;
        chip.onclick = () => {
            state.currentIndex = idx;
            showQuestion();
            scrollToTop();
        };
        chips.appendChild(chip);
    });
}

// ════════════════════════════════════════════════════════
//  FINISH & RESULTS
// ════════════════════════════════════════════════════════
function finishQuiz() {
    localStorage.removeItem('medquiz_v2_progress');
    updateView('result');

    const answers  = Object.values(state.userAnswers);
    const total    = state.questions.length;
    const correct  = answers.filter(v => v.isCorrect).length;
    const incorrect = answers.filter(v => !v.isCorrect).length;
    const pct      = total ? Math.round((correct / total) * 100) : 0;

    document.getElementById('final-correct').textContent   = correct;
    document.getElementById('final-incorrect').textContent = incorrect;

    // Grade label
    let grade = '';
    if (pct >= 90)      grade = '🏆 Əla';
    else if (pct >= 75) grade = '✅ Yaxşı';
    else if (pct >= 50) grade = '📘 Kafi';
    else                grade = '❌ Zəif';
    document.getElementById('result-grade').textContent = `${pct}% – ${grade}`;

    // Animate score ring
    const ring = document.getElementById('score-ring');
    const ringLabel = document.getElementById('score-percent-ring');
    if (ring) {
        const circumference = 2 * Math.PI * 15.9; // r=15.9
        const dash = (pct / 100) * circumference;
        setTimeout(() => {
            ring.style.strokeDasharray = `${dash.toFixed(1)} ${circumference.toFixed(1)}`;
            ring.style.stroke = pct >= 75 ? '#10b981' : pct >= 50 ? '#f59e0b' : '#ef4444';
        }, 200);
        setTimeout(() => {
            ringLabel.textContent = `${pct}%`;
            ringLabel.style.color = pct >= 75 ? '#10b981' : pct >= 50 ? '#f59e0b' : '#ef4444';
        }, 200);
    }

    // Hide review btn if no wrong answers
    const reviewBtn = document.getElementById('review-btn');
    if (reviewBtn) {
        reviewBtn.classList.toggle('hide', incorrect === 0);
    }
}

// ════════════════════════════════════════════════════════
//  REVIEW WRONG ANSWERS
// ════════════════════════════════════════════════════════
function reviewWrongAnswers() {
    const wrongIndices = Object.entries(state.userAnswers)
        .filter(([, v]) => !v.isCorrect)
        .map(([k]) => parseInt(k, 10));

    if (!wrongIndices.length) {
        showToast('Səhv cavab yoxdur! 🎉', 'success');
        return;
    }

    // Build a sub-state with only wrong questions, preserve original indices via bookmarks
    const wrongQuestions = wrongIndices.map(i => state.questions[i]);

    // Save previous state answers for reference
    const prevAnswers = { ...state.userAnswers };

    state = {
        questions:       wrongQuestions,
        currentIndex:    0,
        userAnswers:     {},
        currentBankName: state.currentBankName + ' (Səhvlər)',
        bookmarks:       [],
        isReviewMode:    true,
    };

    showToast(`${wrongQuestions.length} səhv sual göstərilir`, 'info', 2500);
    updateView('quiz');
    showQuestion();
}

// ════════════════════════════════════════════════════════
//  CONFIRM EXIT (called from exit modal "Çıx" button)
// ════════════════════════════════════════════════════════
function confirmExit() {
    window.closeExitModal?.();
    location.reload();
}

// ════════════════════════════════════════════════════════
//  GO HOME
// ════════════════════════════════════════════════════════
function goHome() {
    // If quiz is active, show confirm modal instead of browser confirm()
    const quizVisible = !document.getElementById('quiz-area').classList.contains('hide');
    if (quizVisible && state.questions.length > 0) {
        window.openExitModal?.();
    } else {
        location.reload();
    }
}

// ════════════════════════════════════════════════════════
//  VIEW CONTROLLER
// ════════════════════════════════════════════════════════
function updateView(v) {
    document.getElementById('setup-area').classList.toggle('hide',   v !== 'setup');
    document.getElementById('quiz-area').classList.toggle('hide',    v !== 'quiz');
    document.getElementById('result-area').classList.toggle('hide',  v !== 'result');
    document.getElementById('resume-alert').classList.add('hide');
    if (v !== 'quiz') {
        toggleJumpModal(false);
        // Clear bookmark strip when leaving quiz
        document.getElementById('bookmark-strip')?.classList.add('hide');
    }
    // Scroll to top of page on any view change
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ════════════════════════════════════════════════════════
//  STORAGE
// ════════════════════════════════════════════════════════
function saveToStorage() {
    if (state.questions.length > 0 && !state.isReviewMode) {
        try {
            localStorage.setItem('medquiz_v2_progress', JSON.stringify(state));
        } catch (e) {
            // Storage full or unavailable — silently ignore
            console.warn('[Storage] Could not save progress:', e);
        }
    }
}

function resumeQuiz() {
    const saved = localStorage.getItem('medquiz_v2_progress');
    if (!saved) return;
    try {
        state = JSON.parse(saved);
        // Ensure new fields exist (backward compat)
        if (!state.bookmarks)    state.bookmarks    = [];
        if (!state.isReviewMode) state.isReviewMode = false;
        updateView('quiz');
        showQuestion();
        showToast('Sınaq davam edir...', 'info', 1800);
    } catch (e) {
        localStorage.removeItem('medquiz_v2_progress');
        showToast('Saxlanmış məlumat oxunmadı.', 'error');
    }
}

// ════════════════════════════════════════════════════════
//  KEYBOARD SHORTCUTS (global – quiz-specific)
// ════════════════════════════════════════════════════════
document.addEventListener('keydown', e => {
    // Enter confirms jump modal
    if (e.key === 'Enter') {
        const jump = document.getElementById('jump-modal');
        if (jump && !jump.classList.contains('hide')) {
            handleJumpSubmit();
            return;
        }
    }

    // Escape closes modals
    if (e.key === 'Escape') {
        toggleJumpModal(false);
        window.closeExitModal?.();
    }
});

// ════════════════════════════════════════════════════════
//  START
// ════════════════════════════════════════════════════════
init();