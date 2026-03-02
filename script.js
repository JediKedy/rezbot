/**
 * MedQuiz Elite - Professional Engine v2.1
 */

const BANKS_URL = 'https://raw.githubusercontent.com/JediKedy/med_quiz_app_questions/refs/heads/main/banks.json';
const BASE_RAW_URL = 'https://raw.githubusercontent.com/JediKedy/med_quiz_app_questions/refs/heads/main/';

let bankData = {};
let state = {
    questions: [],
    currentIndex: 0,
    userAnswers: {},
    currentBankName: ""
};

// --- İnitialization ---
async function init() {
    // Dark mode yoxlanışı
    if (localStorage.getItem('theme') === 'dark') {
        document.documentElement.classList.add('dark');
    }

    try {
        const res = await fetch(BANKS_URL);
        bankData = await res.json();
        
        // Yarımçıq sınaq varsa göstər
        const saved = localStorage.getItem('medquiz_v2_progress');
        if (saved) {
            document.getElementById('resume-alert').classList.remove('hide');
        }
        
        renderCategories();
    } catch (e) {
        console.error("Məlumat yüklənərkən xəta:", e);
        document.getElementById('menu-title').innerText = "Yükləmə xətası!";
    }
}

// Dark Mode Toggle
document.getElementById('dark-mode-toggle').onclick = () => {
    const isDark = document.documentElement.classList.toggle('dark');
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
};

// --- Menyu Naviqasiyası ---
function renderCategories() {
    updateView('setup');
    // Hər ehtimala qarşı modalı və başqa elementləri sıfırla
    toggleJumpModal(false); 
    
    const container = document.getElementById('buttons-container');
    container.innerHTML = '';
    document.getElementById('menu-title').innerText = "Bölmə Seçin";
    document.getElementById('main-back-btn').classList.add('hide');

    Object.keys(bankData).forEach(cat => createMenuBtn(cat, () => renderBanks(cat), container));
}

function renderBanks(category) {
    const container = document.getElementById('buttons-container');
    container.innerHTML = '';
    document.getElementById('menu-title').innerText = category;
    document.getElementById('main-back-btn').classList.remove('hide');

    const items = bankData[category];
    Object.keys(items).forEach(item => {
        const val = items[item];
        // Əgər içində başqa banklar varsa (alt kateqoriya)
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
    document.getElementById('menu-title').innerText = sub;
    const items = bankData[cat][sub];
    Object.keys(items).forEach(item => createMenuBtn(item, () => askShuffle(item, items[item]), container));
}

function createMenuBtn(text, onClick, container) {
    const btn = document.createElement('button');
    btn.className = "flex items-center justify-between p-6 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl hover:border-blue-500 hover:shadow-xl transition-all text-left group animate-in";
    btn.innerHTML = `
        <span class="font-bold text-slate-700 dark:text-slate-200">${text}</span>
        <svg class="h-5 w-5 text-slate-300 group-hover:text-blue-500 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M9 5l7 7-7 7"/>
        </svg>`;
    btn.onclick = onClick;
    container.appendChild(btn);
}

// --- Sınaq Seçimləri ---
function askShuffle(name, config) {
    const container = document.getElementById('buttons-container');
    container.innerHTML = `
        <div class="col-span-full bg-blue-50 dark:bg-blue-900/10 p-10 rounded-[2.5rem] border border-blue-100 dark:border-blue-900/30 text-center animate-in">
            <h4 class="text-2xl font-black mb-8 uppercase tracking-tight text-blue-900 dark:text-blue-100">${name}</h4>
            <div class="flex flex-col sm:flex-row gap-4">
                <button onclick="loadQuiz('${encodeURIComponent(JSON.stringify(config))}', true, '${name}')" class="flex-1 py-5 bg-blue-600 text-white rounded-[1.5rem] font-black shadow-xl shadow-blue-500/30 hover:bg-blue-700 transition-all">QARIŞDIR</button>
                <button onclick="loadQuiz('${encodeURIComponent(JSON.stringify(config))}', false, '${name}')" class="flex-1 py-5 bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 rounded-[1.5rem] font-black hover:bg-slate-50 dark:hover:bg-slate-700 transition-all">ARDI-ARDINA</button>
            </div>
        </div>`;
}

// --- Quiz Yükləyici ---
async function loadQuiz(configRaw, shuffle, bankName) {
    const config = JSON.parse(decodeURIComponent(configRaw));
    let questions = [];

    document.getElementById('menu-title').innerText = "Hazırlanır...";

    try {
        if (config.banks || config.parts) {
            const targets = config.banks || Object.keys(config.parts);
            for (const b of targets) {
                const path = findPath(b);
                const data = await (await fetch(BASE_RAW_URL + path)).json();
                let qList = data.questions;
                if (config.parts) qList = qList.sort(() => 0.5 - Math.random()).slice(0, config.parts[b]);
                questions = [...questions, ...qList];
            }
        } else {
            const data = await (await fetch(BASE_RAW_URL + config)).json();
            questions = data.questions;
        }

        if (shuffle) questions.sort(() => 0.5 - Math.random());

        state = {
            questions: questions,
            currentIndex: 0,
            userAnswers: {},
            currentBankName: bankName
        };

        updateView('quiz');
        showQuestion();
    } catch (err) {
        alert("Sınaq yüklənərkən xəta baş verdi!");
        renderCategories();
    }
}

function findPath(target) {
    for (let c in bankData) {
        if (typeof bankData[c][target] === 'string') return bankData[c][target];
        for (let s in bankData[c]) {
            if (bankData[c][s][target]) return bankData[c][s][target];
        }
    }
}

// --- Sual Göstərmə ---
function showQuestion() {
    saveToStorage();
    const q = state.questions[state.currentIndex];
    const answered = state.userAnswers[state.currentIndex];
    const total = state.questions.length;
    
    // UI Yeniləmə
    document.getElementById('q-number-label').innerText = `Sual ${state.currentIndex + 1} / ${total}`;
    document.getElementById('question-text').innerText = q.question;
    
    // Proqres bar
    const percent = Math.round(((state.currentIndex + 1) / total) * 100);
    document.getElementById('progress-bar').style.width = `${percent}%`;
    document.getElementById('progress-percent').innerText = `${percent}%`;

    // Bal sayğacı
    const results = Object.values(state.userAnswers);
    document.getElementById('correct-count').innerText = results.filter(r => r.isCorrect).length;
    document.getElementById('incorrect-count').innerText = results.filter(r => !r.isCorrect).length;

    // Şəkil
    const imgCont = document.getElementById('image-container');
    imgCont.innerHTML = q.image ? `<img src="${BASE_RAW_URL + q.image}" class="max-h-64 object-contain rounded-2xl border dark:border-slate-700 shadow-lg">` : '';

    // Variantlar
    const optCont = document.getElementById('options-container');
    optCont.innerHTML = '';

    q.options.forEach((opt, i) => {
        const btn = document.createElement('button');
        btn.className = "w-full p-5 text-left border-2 dark:border-slate-700 rounded-2xl bg-white dark:bg-slate-800 font-bold transition-all outline-none";
        btn.innerText = opt;

        if (answered) {
            btn.disabled = true;
            if (i === q.correct) {
                btn.classList.add('border-emerald-500', 'bg-emerald-50', 'dark:bg-emerald-900/20', 'text-emerald-600', 'ring-4', 'ring-emerald-500/10');
            } else if (i === answered.chosen) {
                btn.classList.add('border-rose-500', 'bg-rose-50', 'dark:bg-rose-900/20', 'text-rose-600', 'ring-4', 'ring-rose-500/10');
            }
        } else {
            btn.classList.add('hover:border-blue-500', 'hover:bg-blue-50/50', 'dark:hover:bg-blue-900/10');
            btn.onclick = () => {
                state.userAnswers[state.currentIndex] = { chosen: i, isCorrect: i === q.correct };
                showQuestion();
                // 1.2 saniyə sonra növbətiyə keç
                setTimeout(() => nextQuestion(), 1200);
            };
        }
        optCont.appendChild(btn);
    });
}

// --- Naviqasiya ---
function nextQuestion() {
    if (state.currentIndex < state.questions.length - 1) {
        state.currentIndex++;
        showQuestion();
    } else {
        finishQuiz();
    }
}

function prevQuestion() {
    if (state.currentIndex > 0) {
        state.currentIndex--;
        showQuestion();
    }
}

// Modal sistemi (Safe)
function toggleJumpModal(show) {
    const modal = document.getElementById('jump-modal');
    // Əgər sınaq başlamayıbsa açma
    if (show && (!state.questions || state.questions.length === 0)) return;
    
    if (show) {
        modal.classList.remove('hide');
        document.getElementById('jump-range-info').innerText = `1 - ${state.questions.length} arası nömrə`;
        const input = document.getElementById('jump-input-modal');
        input.value = state.currentIndex + 1;
        setTimeout(() => { input.focus(); input.select(); }, 100);
    } else {
        modal.classList.add('hide');
    }
}

function handleJumpSubmit() {
    const input = document.getElementById('jump-input-modal');
    const val = parseInt(input.value);
    if (val >= 1 && val <= state.questions.length) {
        state.currentIndex = val - 1;
        toggleJumpModal(false);
        showQuestion();
    } else {
        input.classList.add('border-rose-500', 'ring-rose-500');
        setTimeout(() => input.classList.remove('border-rose-500', 'ring-rose-500'), 500);
    }
}

// --- Sistem ---
function finishQuiz() {
    localStorage.removeItem('medquiz_v2_progress');
    updateView('result');
    const r = Object.values(state.userAnswers);
    document.getElementById('final-correct').innerText = r.filter(v => v.isCorrect).length;
    document.getElementById('final-incorrect').innerText = r.filter(v => !v.isCorrect).length;
}

function updateView(v) {
    document.getElementById('setup-area').classList.toggle('hide', v !== 'setup');
    document.getElementById('quiz-area').classList.toggle('hide', v !== 'quiz');
    document.getElementById('result-area').classList.toggle('hide', v !== 'result');
    document.getElementById('resume-alert').classList.add('hide');
    // Ana səhifəyə qayıdanda hər şeyi təmizlə
    if (v === 'setup') toggleJumpModal(false);
}

function saveToStorage() {
    if (state.questions.length > 0) {
        localStorage.setItem('medquiz_v2_progress', JSON.stringify(state));
    }
}

function resumeQuiz() {
    const saved = localStorage.getItem('medquiz_v2_progress');
    if (saved) {
        state = JSON.parse(saved);
        updateView('quiz');
        showQuestion();
    }
}

function goHome() {
    if (confirm("Əsas menyuya qayıdılsın?")) {
        location.reload();
    }
}

// Klaviatura dəstəyi
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') toggleJumpModal(false);
    if (e.key === 'Enter' && !document.getElementById('jump-modal').classList.contains('hide')) {
        handleJumpSubmit();
    }
});

// Başla
init();