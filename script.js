// State
let mediaRecorder;
let recordedChunks = [];
let stream;
let isRecording = false;
let isPaused = false;
let timerInterval;
let startTime;
let pausedTime = 0;
let recordingSize = 0;
let recordings = JSON.parse(localStorage.getItem('screenRecordings')) || [];

// DOM Elements
const preview = document.getElementById('preview');
const previewPlaceholder = document.getElementById('preview-placeholder');
const recordingTimer = document.getElementById('recording-timer');
const timerDisplay = document.getElementById('timer');
const startBtn = document.getElementById('start-btn');
const pauseBtn = document.getElementById('pause-btn');
const stopBtn = document.getElementById('stop-btn');
const sourceBtns = document.querySelectorAll('.source-btn');
const systemAudioCheck = document.getElementById('system-audio');
const micAudioCheck = document.getElementById('mic-audio');
const qualitySelect = document.getElementById('quality');
const formatSelect = document.getElementById('format');
const fpsSelect = document.getElementById('fps');
const recordingsList = document.getElementById('recordings-list');
const clearAllBtn = document.getElementById('clear-all');
const themeToggle = document.getElementById('theme-toggle');
const toast = document.getElementById('toast');
const toastMessage = document.getElementById('toast-message');
const recordingInfo = document.getElementById('recording-info');

let currentSource = 'screen';

// Initialize
function init() {
    loadTheme();
    renderRecordings();
    setupEventListeners();
    checkBrowserSupport();
}

function setupEventListeners() {
    startBtn.addEventListener('click', startRecording);
    pauseBtn.addEventListener('click', togglePause);
    stopBtn.addEventListener('click', stopRecording);
    clearAllBtn.addEventListener('click', clearAllRecordings);
    themeToggle.addEventListener('click', toggleTheme);
    
    sourceBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            sourceBtns.forEach(b => b.classList.remove('active'));
            e.target.closest('.source-btn').classList.add('active');
            currentSource = e.target.closest('.source-btn').dataset.source;
            previewSource();
        });
    });
}

// Check browser support
function checkBrowserSupport() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
        showToast('Your browser does not support screen recording!', 'error');
        startBtn.disabled = true;
    }
}

// Preview source
async function previewSource() {
    try {
        if (stream) {
            stream.getTracks().forEach(track => track.stop());
        }
        
        let captureStream;
        
        if (currentSource === 'screen') {
            captureStream = await navigator.mediaDevices.getDisplayMedia({
                video: {
                    mediaSource: 'screen',
                    width: { ideal: 1920 },
                    height: { ideal: 1080 },
                    frameRate: { ideal: parseInt(fpsSelect.value) }
                },
                audio: systemAudioCheck.checked
            });
        } else if (currentSource === 'window') {
            captureStream = await navigator.mediaDevices.getDisplayMedia({
                video: {
                    mediaSource: 'window',
                    width: { ideal: 1920 },
                    height: { ideal: 1080 },
                    frameRate: { ideal: parseInt(fpsSelect.value) }
                },
                audio: systemAudioCheck.checked
            });
        } else if (currentSource === 'tab') {
            captureStream = await navigator.mediaDevices.getDisplayMedia({
                video: {
                    mediaSource: 'tab',
                    width: { ideal: 1920 },
                    height: { ideal: 1080 },
                    frameRate: { ideal: parseInt(fpsSelect.value) }
                },
                audio: systemAudioCheck.checked
            });
        }
        
        // Add microphone audio if selected
        if (micAudioCheck.checked) {
            const micStream = await navigator.mediaDevices.getUserMedia({
                audio: true
            });
            const micTrack = micStream.getAudioTracks()[0];
            captureStream.addTrack(micTrack);
        }
        
        stream = captureStream;
        preview.srcObject = stream;
        preview.classList.add('active');
        previewPlaceholder.style.display = 'none';
        
        // Listen for stream end (user clicks "Stop sharing")
        stream.getVideoTracks()[0].addEventListener('ended', () => {
            if (isRecording) {
                stopRecording();
            }
            preview.classList.remove('active');
            previewPlaceholder.style.display = 'block';
        });
        
    } catch (error) {
        console.error('Error accessing display media:', error);
        showToast('Permission denied or no source selected!', 'error');
    }
}

// Start Recording
async function startRecording() {
    if (isRecording) return;
    
    try {
        // Request display media
        let captureStream;
        
        if (currentSource === 'screen') {
            captureStream = await navigator.mediaDevices.getDisplayMedia({
                video: {
                    mediaSource: 'screen',
                    width: getQualityWidth(),
                    height: getQualityHeight(),
                    frameRate: { ideal: parseInt(fpsSelect.value) }
                },
                audio: systemAudioCheck.checked
            });
        } else if (currentSource === 'window') {
            captureStream = await navigator.mediaDevices.getDisplayMedia({
                video: {
                    mediaSource: 'window',
                    width: getQualityWidth(),
                    height: getQualityHeight(),
                    frameRate: { ideal: parseInt(fpsSelect.value) }
                },
                audio: systemAudioCheck.checked
            });
        } else {
            captureStream = await navigator.mediaDevices.getDisplayMedia({
                video: {
                    displaySurface: 'browser',
                    width: getQualityWidth(),
                    height: getQualityHeight(),
                    frameRate: { ideal: parseInt(fpsSelect.value) }
                },
                audio: systemAudioCheck.checked
            });
        }
        
        // Add microphone if selected
        if (micAudioCheck.checked) {
            try {
                const micStream = await navigator.mediaDevices.getUserMedia({
                    audio: { echoCancellation: true, noiseSuppression: true }
                });
                const micTrack = micStream.getAudioTracks()[0];
                captureStream.addTrack(micTrack);
            } catch (micError) {
                console.warn('Microphone not available:', micError);
            }
        }
        
        stream = captureStream;
        preview.srcObject = stream;
        preview.classList.add('active');
        previewPlaceholder.style.display = 'none';
        
        // Setup MediaRecorder
        const mimeType = formatSelect.value === 'webm' ? 'video/webm; codecs=vp9' : 'video/webm; codecs=vp8';
        const options = {
            mimeType: MediaRecorder.isTypeSupported(mimeType) ? mimeType : 'video/webm',
            videoBitsPerSecond: getBitrate()
        };
        
        mediaRecorder = new MediaRecorder(stream, options);
        recordedChunks = [];
        
        mediaRecorder.ondataavailable = (event) => {
            if (event.data.size > 0) {
                recordedChunks.push(event.data);
                recordingSize += event.data.size;
                updateRecordingInfo();
            }
        };
        
        mediaRecorder.onstop = () => {
            saveRecording();
            resetUI();
        };
        
        mediaRecorder.start(1000); // Collect data every second
        isRecording = true;
        startTime = Date.now();
        
        // Update UI
        startBtn.disabled = true;
        pauseBtn.disabled = false;
        stopBtn.disabled = false;
        recordingTimer.style.display = 'flex';
        recordingInfo.style.display = 'grid';
        
        // Disable controls during recording
        sourceBtns.forEach(btn => btn.disabled = true);
        systemAudioCheck.disabled = true;
        micAudioCheck.disabled = true;
        qualitySelect.disabled = true;
        formatSelect.disabled = true;
        fpsSelect.disabled = true;
        
        // Start timer
        startTimer();
        
        // Listen for stream end
        stream.getVideoTracks()[0].addEventListener('ended', () => {
            if (isRecording) stopRecording();
        });
        
        showToast('Recording started! 🔴');
        
    } catch (error) {
        console.error('Error starting recording:', error);
        showToast('Failed to start recording!', 'error');
    }
}

// Toggle Pause/Resume
function togglePause() {
    if (!isRecording) return;
    
    if (isPaused) {
        mediaRecorder.resume();
        isPaused = false;
        pauseBtn.innerHTML = '<i class="fas fa-pause"></i> Pause';
        pauseBtn.style.background = 'var(--warning)';
        document.getElementById('info-status').textContent = 'Recording...';
        startTimer();
        showToast('Recording resumed! ▶️');
    } else {
        mediaRecorder.pause();
        isPaused = true;
        pauseBtn.innerHTML = '<i class="fas fa-play"></i> Resume';
        pauseBtn.style.background = 'var(--success)';
        document.getElementById('info-status').textContent = 'Paused';
        clearInterval(timerInterval);
        showToast('Recording paused! ⏸️');
    }
}

// Stop Recording
function stopRecording() {
    if (!isRecording) return;
    
    mediaRecorder.stop();
    stream.getTracks().forEach(track => track.stop());
    isRecording = false;
    clearInterval(timerInterval);
    
    showToast('Recording saved! ✅');
}

// Save Recording
function saveRecording() {
    const blob = new Blob(recordedChunks, { type: 'video/webm' });
    const url = URL.createObjectURL(blob);
    const duration = Math.round((Date.now() - startTime) / 1000);
    
    const recording = {
        id: Date.now(),
        name: `Recording ${new Date().toLocaleString()}`,
        url,
        blob,
        duration,
        size: recordingSize,
        date: new Date().toISOString()
    };
    
    recordings.unshift(recording);
    
    // Store in IndexedDB for large files
    storeRecording(recording);
    
    // Keep only last 10 recordings in memory
    if (recordings.length > 10) {
        const oldRecording = recordings.pop();
        URL.revokeObjectURL(oldRecording.url);
    }
    
    localStorage.setItem('screenRecordings', JSON.stringify(
        recordings.map(r => ({ ...r, blob: null, url: null }))
    ));
    
    renderRecordings();
}

// Store large recordings in IndexedDB
function storeRecording(recording) {
    const request = indexedDB.open('ScreenRecordings', 1);
    
    request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains('recordings')) {
            db.createObjectStore('recordings', { keyPath: 'id' });
        }
    };
    
    request.onsuccess = (event) => {
        const db = event.target.result;
        const transaction = db.transaction(['recordings'], 'readwrite');
        const store = transaction.objectStore('recordings');
        store.put({ id: recording.id, blob: recording.blob });
    };
}

// Load recording from IndexedDB
function loadRecording(id, callback) {
    const request = indexedDB.open('ScreenRecordings', 1);
    
    request.onsuccess = (event) => {
        const db = event.target.result;
        const transaction = db.transaction(['recordings'], 'readonly');
        const store = transaction.objectStore('recordings');
        const getRequest = store.get(id);
        
        getRequest.onsuccess = () => {
            callback(getRequest.result?.blob);
        };
    };
}

// Render Recordings
function renderRecordings() {
    if (recordings.length === 0) {
        recordingsList.innerHTML = `
            <div class="empty-recordings">
                <i class="fas fa-video-slash"></i>
                <h3>No recordings yet</h3>
                <p>Start recording to see your videos here</p>
            </div>
        `;
        return;
    }
    
    recordingsList.innerHTML = recordings.map(recording => `
        <div class="recording-card">
            <div class="recording-video">
                ${recording.url ? 
                    `<video src="${recording.url}" style="width:100%;height:100%;object-fit:cover;" controls></video>` :
                    `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--text-light);">
                        <i class="fas fa-play-circle" style="font-size:40px;"></i>
                    </div>`
                }
            </div>
            <div class="recording-details">
                <div class="recording-name">${recording.name}</div>
                <div class="recording-meta">
                    <span>⏱ ${formatDuration(recording.duration)}</span>
                    <span>📦 ${formatSize(recording.size)}</span>
                    <span>📅 ${formatDate(recording.date)}</span>
                </div>
                <div class="recording-actions">
                    <button class="btn-download" onclick="downloadRecording(${recording.id})">
                        <i class="fas fa-download"></i> Download
                    </button>
                    <button class="btn-delete" onclick="deleteRecording(${recording.id})">
                        <i class="fas fa-trash"></i> Delete
                    </button>
                </div>
            </div>
        </div>
    `).join('');
}

// Download Recording
window.downloadRecording = function(id) {
    const recording = recordings.find(r => r.id === id);
    if (!recording) return;
    
    if (recording.url) {
        triggerDownload(recording.url, recording.name);
    } else {
        loadRecording(id, (blob) => {
            if (blob) {
                const url = URL.createObjectURL(blob);
                triggerDownload(url, recording.name);
                URL.revokeObjectURL(url);
            }
        });
    }
};

function triggerDownload(url, filename) {
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filename}.webm`;
    a.click();
    showToast('Downloading recording... 📥');
}

// Delete Recording
window.deleteRecording = function(id) {
    if (confirm('Delete this recording?')) {
        // Remove from IndexedDB
        const request = indexedDB.open('ScreenRecordings', 1);
        request.onsuccess = (event) => {
            const db = event.target.result;
            const transaction = db.transaction(['recordings'], 'readwrite');
            const store = transaction.objectStore('recordings');
            store.delete(id);
        };
        
        const recording = recordings.find(r => r.id === id);
        if (recording?.url) {
            URL.revokeObjectURL(recording.url);
        }
        
        recordings = recordings.filter(r => r.id !== id);
        localStorage.setItem('screenRecordings', JSON.stringify(
            recordings.map(r => ({ ...r, blob: null, url: null }))
        ));
        renderRecordings();
        showToast('Recording deleted! 🗑️');
    }
};

// Clear All Recordings
function clearAllRecordings() {
    if (recordings.length === 0) {
        showToast('No recordings to clear!', 'error');
        return;
    }
    
    if (confirm('Delete ALL recordings?')) {
        // Clear IndexedDB
        const request = indexedDB.open('ScreenRecordings', 1);
        request.onsuccess = (event) => {
            const db = event.target.result;
            const transaction = db.transaction(['recordings'], 'readwrite');
            const store = transaction.objectStore('recordings');
            store.clear();
        };
        
        recordings.forEach(r => {
            if (r.url) URL.revokeObjectURL(r.url);
        });
        
        recordings = [];
        localStorage.removeItem('screenRecordings');
        renderRecordings();
        showToast('All recordings cleared! 🗑️');
    }
}

// Timer
function startTimer() {
    startTime = Date.now() - pausedTime;
    timerInterval = setInterval(updateTimer, 1000);
}

function updateTimer() {
    const elapsed = Math.floor((Date.now() - startTime) / 1000);
    timerDisplay.textContent = formatDuration(elapsed);
    document.getElementById('info-duration').textContent = formatDuration(elapsed);
}

function resetUI() {
    startBtn.disabled = false;
    pauseBtn.disabled = true;
    stopBtn.disabled = true;
    recordingTimer.style.display = 'none';
    recordingInfo.style.display = 'none';
    preview.classList.remove('active');
    previewPlaceholder.style.display = 'block';
    pauseBtn.innerHTML = '<i class="fas fa-pause"></i> Pause';
    pauseBtn.style.background = 'var(--warning)';
    recordingSize = 0;
    pausedTime = 0;
    
    sourceBtns.forEach(btn => btn.disabled = false);
    systemAudioCheck.disabled = false;
    micAudioCheck.disabled = false;
    qualitySelect.disabled = false;
    formatSelect.disabled = false;
    fpsSelect.disabled = false;
}

function updateRecordingInfo() {
    document.getElementById('info-size').textContent = formatSize(recordingSize);
    document.getElementById('info-status').textContent = isPaused ? 'Paused' : 'Recording...';
}

// Utilities
function getQualityWidth() {
    const quality = qualitySelect.value;
    if (quality === 'high') return 1920;
    if (quality === 'medium') return 1280;
    return 854;
}

function getQualityHeight() {
    const quality = qualitySelect.value;
    if (quality === 'high') return 1080;
    if (quality === 'medium') return 720;
    return 480;
}

function getBitrate() {
    const quality = qualitySelect.value;
    if (quality === 'high') return 8000000;
    if (quality === 'medium') return 4000000;
    return 1500000;
}

function formatDuration(seconds) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

function formatSize(bytes) {
    const mb = bytes / (1024 * 1024);
    if (mb < 1) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${mb.toFixed(1)} MB`;
}

function formatDate(date) {
    return new Date(date).toLocaleDateString('en-US', { 
        month: 'short', 
        day: 'numeric' 
    });
}

// Theme
function toggleTheme() {
    const html = document.documentElement;
    const current = html.getAttribute('data-theme');
    const newTheme = current === 'light' ? '' : 'light';
    html.setAttribute('data-theme', newTheme);
    localStorage.setItem('theme', newTheme);
    const icon = themeToggle.querySelector('i');
    icon.className = newTheme === 'light' ? 'fas fa-moon' : 'fas fa-sun';
}

function loadTheme() {
    const saved = localStorage.getItem('theme');
    if (saved) {
        document.documentElement.setAttribute('data-theme', saved);
        const icon = themeToggle.querySelector('i');
        icon.className = saved === 'light' ? 'fas fa-moon' : 'fas fa-sun';
    }
}

// Toast
function showToast(message, type = 'success') {
    toastMessage.textContent = message;
    toast.style.background = type === 'error' ? '#d63031' : '#00b894';
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 3000);
}

// Initialize
init();