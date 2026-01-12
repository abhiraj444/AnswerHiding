/**
 * PDF Quiz Practice Tool
 * Main Application Logic
 */

// DOM Elements
const uploadZone = document.getElementById('uploadZone');
const fileInput = document.getElementById('fileInput');
const fileInfo = document.getElementById('fileInfo');
const fileName = document.getElementById('fileName');
const clearFileBtn = document.getElementById('clearFile');
const loadingState = document.getElementById('loadingState');
const controls = document.getElementById('controls');
const questionCount = document.getElementById('questionCount');
const showAllBtn = document.getElementById('showAllBtn');
const hideAllBtn = document.getElementById('hideAllBtn');
const questionsContainer = document.getElementById('questionsContainer');
const emptyState = document.getElementById('emptyState');
const uploadSection = document.getElementById('uploadSection');

// State
let questions = [];
let revealedAnswers = new Set();

// ==========================================
// Event Listeners
// ==========================================

// Upload zone click
uploadZone.addEventListener('click', () => fileInput.click());

// File input change
fileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) handleFile(file);
});

// Drag and drop
uploadZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadZone.classList.add('drag-over');
});

uploadZone.addEventListener('dragleave', () => {
    uploadZone.classList.remove('drag-over');
});

uploadZone.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadZone.classList.remove('drag-over');
    const file = e.dataTransfer.files[0];
    if (file && file.type === 'application/pdf') {
        handleFile(file);
    }
});

// Clear file
clearFileBtn.addEventListener('click', resetApp);

// Show/Hide all buttons
showAllBtn.addEventListener('click', () => toggleAllAnswers(true));
hideAllBtn.addEventListener('click', () => toggleAllAnswers(false));

// ==========================================
// PDF Processing
// ==========================================

async function handleFile(file) {
    // Update UI
    fileName.textContent = file.name;
    fileInfo.style.display = 'flex';
    uploadZone.style.display = 'none';
    emptyState.style.display = 'none';
    loadingState.style.display = 'block';
    
    try {
        // Load PDF
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        
        // Extract text from all pages
        let fullText = '';
        for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const textContent = await page.getTextContent();
            const pageText = textContent.items.map(item => item.str).join(' ');
            fullText += pageText + '\n';
        }
        
        // Parse questions
        questions = parseQuestions(fullText);
        
        // Update UI
        loadingState.style.display = 'none';
        
        if (questions.length > 0) {
            controls.style.display = 'flex';
            questionCount.textContent = questions.length;
            renderQuestions();
        } else {
            emptyState.style.display = 'block';
            emptyState.querySelector('h3').textContent = 'No questions found';
            emptyState.querySelector('p').textContent = 'Could not detect Q&A pattern in this PDF';
        }
        
    } catch (error) {
        console.error('Error processing PDF:', error);
        loadingState.style.display = 'none';
        emptyState.style.display = 'block';
        emptyState.querySelector('h3').textContent = 'Error loading PDF';
        emptyState.querySelector('p').textContent = error.message;
    }
}

// ==========================================
// Question Parsing
// ==========================================

function parseQuestions(text) {
    const result = [];
    
    // Multiple patterns for answer detection
    const answerPatterns = [
        /Correct\s*Ans(?:wer)?[:\s]*([A-Da-d])/gi,
        /Answer[:\s]*([A-Da-d])/gi,
        /Ans[:\s]*([A-Da-d])/gi,
        /Correct[:\s]*([A-Da-d])/gi,
        /\(Ans[:\s]*([A-Da-d])\)/gi
    ];
    
    // Split by question pattern Q1), Q2), etc.
    // Also handle Q.1, Q1., Q-1, etc.
    const questionRegex = /Q[\.\-]?\s*(\d+)[\.\)\-]\s*/gi;
    const parts = text.split(questionRegex);
    
    // parts[0] is before first question (ignore)
    // parts[1] is Q number, parts[2] is content, parts[3] is Q number, parts[4] is content, etc.
    
    for (let i = 1; i < parts.length; i += 2) {
        const qNum = parts[i];
        let content = parts[i + 1] || '';
        
        // Find the correct answer in this question block
        let correctAnswer = null;
        for (const pattern of answerPatterns) {
            pattern.lastIndex = 0; // Reset regex
            const match = pattern.exec(content);
            if (match) {
                correctAnswer = match[1].toUpperCase();
                break;
            }
        }
        
        // If no answer found, skip this question
        if (!correctAnswer) continue;
        
        // Clean up the content - remove the answer part for display
        let cleanContent = content;
        for (const pattern of answerPatterns) {
            cleanContent = cleanContent.replace(pattern, '');
        }
        
        // Remove metadata like dates, percentages
        cleanContent = cleanContent.replace(/\d{2}\/\d{2}\/\d{4}/g, ''); // Dates
        cleanContent = cleanContent.replace(/Right:\s*[\d.]+%/gi, '');
        cleanContent = cleanContent.replace(/Wrong:\s*[\d.]+%/gi, '');
        cleanContent = cleanContent.replace(/Te In Test Ranking APP linYOU/gi, '');
        
        // Try to extract options A), B), C), D)
        const optionsRegex = /([A-D])\)\s*([^A-D\)]+?)(?=[A-D]\)|$)/gi;
        const options = [];
        let match;
        
        // Find all options
        const optionsText = cleanContent;
        while ((match = optionsRegex.exec(optionsText)) !== null) {
            options.push({
                label: match[1].toUpperCase(),
                text: match[2].trim()
            });
        }
        
        // Extract question text (before options)
        let questionText = cleanContent;
        const firstOptionMatch = cleanContent.match(/[A-D]\)\s*/);
        if (firstOptionMatch) {
            questionText = cleanContent.substring(0, firstOptionMatch.index).trim();
        }
        
        // Clean up extra whitespace
        questionText = questionText.replace(/\s+/g, ' ').trim();
        
        if (questionText.length > 10) { // Only add if there's meaningful content
            result.push({
                number: parseInt(qNum),
                text: questionText,
                options: options.length > 0 ? options : null,
                answer: correctAnswer
            });
        }
    }
    
    // Sort by question number
    result.sort((a, b) => a.number - b.number);
    
    return result;
}

// ==========================================
// Rendering
// ==========================================

function renderQuestions() {
    questionsContainer.innerHTML = '';
    
    questions.forEach((q, index) => {
        const card = document.createElement('div');
        card.className = 'question-card';
        card.style.animationDelay = `${Math.min(index * 0.05, 0.3)}s`;
        
        // Build options HTML
        let optionsHTML = '';
        if (q.options && q.options.length > 0) {
            optionsHTML = `
                <div class="options-list">
                    ${q.options.map(opt => `
                        <div class="option-item" data-option="${opt.label}">
                            <span class="option-label">${opt.label}</span>
                            <span class="option-text">${escapeHtml(opt.text)}</span>
                        </div>
                    `).join('')}
                </div>
            `;
        }
        
        card.innerHTML = `
            <div class="question-header">
                <span class="question-number">${q.number}</span>
                <p class="question-text">${escapeHtml(q.text)}</p>
            </div>
            ${optionsHTML}
            <div class="answer-box" data-answer="${q.answer}" data-index="${index}">
                <div class="answer-hidden">
                    <span class="icon">🔒</span>
                    <span class="text">Answer hidden</span>
                    <span class="hint">Click to reveal</span>
                </div>
                <div class="answer-revealed">
                    <span class="icon">✅</span>
                    <span class="label">Correct Answer:</span>
                    <span class="value">${q.answer}</span>
                </div>
            </div>
        `;
        
        // Add click handler for answer reveal
        const answerBox = card.querySelector('.answer-box');
        answerBox.addEventListener('click', () => toggleAnswer(answerBox, card));
        
        questionsContainer.appendChild(card);
    });
}

function toggleAnswer(answerBox, card) {
    const index = answerBox.dataset.index;
    const answer = answerBox.dataset.answer;
    const isRevealed = answerBox.classList.contains('revealed');
    
    if (isRevealed) {
        // Hide answer
        answerBox.classList.remove('revealed');
        revealedAnswers.delete(index);
        
        // Remove highlight from correct option
        const correctOption = card.querySelector(`.option-item[data-option="${answer}"]`);
        if (correctOption) {
            correctOption.classList.remove('correct-revealed');
        }
    } else {
        // Show answer
        answerBox.classList.add('revealed');
        revealedAnswers.add(index);
        
        // Highlight correct option
        const correctOption = card.querySelector(`.option-item[data-option="${answer}"]`);
        if (correctOption) {
            correctOption.classList.add('correct-revealed');
        }
    }
}

function toggleAllAnswers(show) {
    const answerBoxes = document.querySelectorAll('.answer-box');
    
    answerBoxes.forEach(answerBox => {
        const card = answerBox.closest('.question-card');
        const answer = answerBox.dataset.answer;
        const index = answerBox.dataset.index;
        
        if (show) {
            answerBox.classList.add('revealed');
            revealedAnswers.add(index);
            const correctOption = card.querySelector(`.option-item[data-option="${answer}"]`);
            if (correctOption) correctOption.classList.add('correct-revealed');
        } else {
            answerBox.classList.remove('revealed');
            revealedAnswers.delete(index);
            const correctOption = card.querySelector(`.option-item[data-option="${answer}"]`);
            if (correctOption) correctOption.classList.remove('correct-revealed');
        }
    });
}

// ==========================================
// Utilities
// ==========================================

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function resetApp() {
    // Reset state
    questions = [];
    revealedAnswers.clear();
    fileInput.value = '';
    
    // Reset UI
    uploadZone.style.display = 'block';
    fileInfo.style.display = 'none';
    loadingState.style.display = 'none';
    controls.style.display = 'none';
    questionsContainer.innerHTML = '';
    emptyState.style.display = 'block';
    emptyState.querySelector('h3').textContent = 'Ready to practice?';
    emptyState.querySelector('p').textContent = 'Upload an exam PDF to get started';
}
