console.log("AI Deepfake Detector - Prediction Page loaded!");

let selectedFile = null;
let analysisStartTime = null;
let isProcessingFile = false;
let currentAnalysisData = null;

// Check authentication status and initialize
document.addEventListener('DOMContentLoaded', function() {
    initializeUpload();
    loadHistory();
});

function initializeUpload() {
    const uploadArea = document.getElementById('uploadArea');
    const fileInput = document.getElementById('fileInput');
    
    // Drag and drop handlers
    uploadArea.addEventListener('dragover', handleDragOver);
    uploadArea.addEventListener('dragleave', handleDragLeave);
    uploadArea.addEventListener('drop', handleDrop);
    
    // Click handler only for specific areas
    uploadArea.addEventListener('click', (e) => {
        // Don't trigger file dialog if clicking on format items
        if (e.target.closest('.format-item') || e.target.closest('.browse-btn')) {
            return;
        }
        fileInput.click();
    });
    
    // Prevent format items from triggering file dialog
    const formatItems = document.querySelectorAll('.format-item');
    formatItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.stopPropagation();
            e.preventDefault();
        });
    });
    
    // File input handler
    fileInput.addEventListener('change', handleFileSelect);
}

function handleDragOver(e) {
    e.preventDefault();
    e.stopPropagation();
    document.getElementById('uploadArea').classList.add('dragover');
}

function handleDragLeave(e) {
    e.preventDefault();
    e.stopPropagation();
    document.getElementById('uploadArea').classList.remove('dragover');
}

function handleDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    document.getElementById('uploadArea').classList.remove('dragover');
    
    const files = e.dataTransfer.files;
    if (files.length > 0) {
        handleFile(files[0]);
    }
}

function handleFileSelect(e) {
    if (isProcessingFile) return;
    
    const file = e.target.files[0];
    if (file) {
        isProcessingFile = true;
        handleFile(file);
        setTimeout(() => { isProcessingFile = false; }, 1000);
    }
}

function handleFile(file) {
    console.log('File selected:', file.name, file.type, file.size);
    
    // Validate file size (50MB limit)
    if (file.size > 50 * 1024 * 1024) {
        alert('File size must be less than 50MB');
        return;
    }
    
    // Validate file type
    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'video/mp4', 'video/avi', 'video/mov'];
    if (!validTypes.includes(file.type)) {
        alert('Please select a valid image (JPG, PNG, WEBP) or video (MP4, AVI, MOV) file.');
        return;
    }
    
    selectedFile = file;
    showFilePreview(file);
    
    // Enable analyze button
    const detectBtn = document.getElementById('detectBtn');
    detectBtn.disabled = false;
    
    // Hide upload area and show preview
    document.getElementById('uploadArea').style.display = 'none';
    document.getElementById('filePreview').style.display = 'block';
}

function showFilePreview(file) {
    const fileName = document.getElementById('fileName');
    const fileSize = document.getElementById('fileSize');
    const imagePreview = document.getElementById('imagePreview');
    const videoPreview = document.getElementById('videoPreview');
    
    fileName.textContent = file.name;
    fileSize.textContent = `${(file.size / 1024 / 1024).toFixed(2)} MB`;
    
    const fileURL = URL.createObjectURL(file);
    
    if (file.type.startsWith('image/')) {
        imagePreview.src = fileURL;
        imagePreview.style.display = 'block';
        videoPreview.style.display = 'none';
    } else if (file.type.startsWith('video/')) {
        videoPreview.src = fileURL;
        videoPreview.style.display = 'block';
        imagePreview.style.display = 'none';
    }
}

function removeFile() {
    selectedFile = null;
    document.getElementById('uploadArea').style.display = 'block';
    document.getElementById('filePreview').style.display = 'none';
    document.getElementById('detectBtn').disabled = true;
    document.getElementById('fileInput').value = '';
    document.getElementById('imagePreview').src = '';
    document.getElementById('videoPreview').src = '';
    document.getElementById('resultContainer').style.display = 'none';
    document.getElementById('loading').style.display = 'none';
}

async function uploadFile() {
    if (!selectedFile) {
        alert("Please select a file first!");
        return;
    }

    analysisStartTime = Date.now();
    
    // Show loading section
    document.getElementById('loading').style.display = 'block';
    document.getElementById('resultContainer').style.display = 'none';
    
    // Animate progress steps
    animateProgressSteps();
    animateProgress();

    const formData = new FormData();
    formData.append("file", selectedFile);

    try {
        const response = await fetch("http://127.0.0.1:5007/predict", {
            method: "POST",
            body: formData
        });

        const data = await response.json();
        console.log("=== FRONTEND RECEIVED ===");
        console.log("Response:", data);
        console.log("Result:", data.result);
        console.log("Confidence:", data.confidence);
        console.log("=========================");

        // Hide loading and show results
        setTimeout(() => {
            document.getElementById('loading').style.display = 'none';
            showResults(data);
        }, 1000);

    } catch (err) {
        console.error(err);
        document.getElementById('loading').style.display = 'none';
        alert("Server error! Please make sure the backend is running on http://127.0.0.1:5007");
    }
}

function animateProgressSteps() {
    const steps = ['step2', 'step3'];
    let currentStep = 0;
    
    const stepInterval = setInterval(() => {
        if (currentStep < steps.length) {
            document.getElementById(steps[currentStep]).classList.add('active');
            currentStep++;
        } else {
            clearInterval(stepInterval);
        }
    }, 1500);
}

function animateProgress() {
    const progressFill = document.getElementById('progressFill');
    let width = 0;
    const interval = setInterval(() => {
        width += Math.random() * 15;
        if (width >= 90) {
            width = 90;
            clearInterval(interval);
        }
        progressFill.style.width = width + '%';
    }, 200);
}

function showResults(data) {
    console.log("=== SHOW RESULTS CALLED ===");
    console.log("Data received:", data);
    
    const analysisTime = ((Date.now() - analysisStartTime) / 1000).toFixed(1);
    
    const resultContainer = document.getElementById('resultContainer');
    const resultBadge = document.getElementById('resultBadge');
    const resultIcon = document.getElementById('resultIcon');
    const resultTitle = document.getElementById('resultTitle');
    const confidenceValue = document.getElementById('confidenceValue');
    const confidenceCircle = document.getElementById('confidenceCircle');
    const resultDescription = document.getElementById('resultDescription');
    const fileType = document.getElementById('fileType');
    const analysisTimeElement = document.getElementById('analysisTime');
    
    // Complete progress bar
    document.getElementById('progressFill').style.width = '100%';
    
    let confidence = 0;
    if (data.confidence !== undefined && data.confidence !== null && !isNaN(data.confidence)) {
        confidence = Math.min(100, Math.max(0, data.confidence));
    } else {
        console.error('Invalid confidence value:', data.confidence);
        confidence = 0;
    }
    
    if (data.result === "REAL") {
        resultBadge.className = 'result-badge authentic';
        resultIcon.className = 'result-icon fas fa-check-circle';
        resultTitle.textContent = 'Authentic Content';
        resultDescription.textContent = 'Our AI analysis indicates this appears to be genuine, unmodified content with no signs of artificial generation or manipulation.';
        
        // Update confidence circle for authentic content
        const angle = (confidence / 100) * 360;
        confidenceCircle.style.background = `conic-gradient(#28a745 0deg, #28a745 ${angle}deg, rgba(255, 255, 255, 0.1) ${angle}deg)`;
    } else {
        resultBadge.className = 'result-badge deepfake';
        resultIcon.className = 'result-icon fas fa-exclamation-triangle';
        resultTitle.textContent = 'Deepfake Detected';
        resultDescription.textContent = 'Our AI analysis has detected signs of artificial generation or manipulation in this content. This appears to be a deepfake or AI-generated media.';
        
        // Update confidence circle for deepfake content
        const angle = (confidence / 100) * 360;
        confidenceCircle.style.background = `conic-gradient(#dc3545 0deg, #dc3545 ${angle}deg, rgba(255, 255, 255, 0.1) ${angle}deg)`;
    }
    
    confidenceValue.textContent = confidence.toFixed(1) + '%';
    fileType.textContent = selectedFile.type.split('/')[1].toUpperCase();
    analysisTimeElement.textContent = analysisTime + 's';
    
    resultContainer.style.display = 'block';
    resultContainer.scrollIntoView({ behavior: 'smooth' });
    
    // Store current analysis data for report download
    currentAnalysisData = {
        filename: selectedFile.name,
        fileType: selectedFile.type,
        fileSize: selectedFile.size,
        result: data.result,
        confidence: confidence,
        analysisTime: analysisTime,
        timestamp: new Date().toLocaleString()
    };
    
    // Reload history after showing results
    loadHistory();
}

function resetAnalysis() {
    removeFile();
    document.getElementById('progressFill').style.width = '0%';
    
    // Reset progress steps
    document.getElementById('step2').classList.remove('active');
    document.getElementById('step3').classList.remove('active');
    
    // Reload history after new analysis
    loadHistory();
    
    // Scroll back to upload area
    document.querySelector('.upload-section').scrollIntoView({ behavior: 'smooth' });
}

async function loadHistory() {
    try {
        console.log('Loading history...');
        const response = await fetch('http://127.0.0.1:5007/history');
        const data = await response.json();
        
        console.log('History response:', data);
        
        if (!response.ok) {
            console.error('History request failed:', response.status);
            return;
        }
        
        const historySection = document.getElementById('historySection');
        const historyList = document.getElementById('historyList');
        const noHistory = document.getElementById('noHistory');
        
        // Always show history section
        if (historySection) historySection.style.display = 'block';
        
        if (!data.history || data.history.length === 0) {
            console.log('No history found');
            if (noHistory) noHistory.style.display = 'block';
            return;
        }
        
        if (noHistory) noHistory.style.display = 'none';
        
        if (historyList) {
            historyList.innerHTML = data.history.reverse().map(entry => {
                const resultClass = entry.result === 'REAL' ? 'authentic' : 'deepfake';
                const icon = entry.file_type === 'image' ? 'image' : 'video';
                
                return `
                    <div class="history-card">
                        <div class="history-card-header">
                            <div class="file-info">
                                <i class="fas fa-${icon}"></i>
                                <div class="file-details">
                                    <h4>${entry.filename}</h4>
                                    <p>${entry.timestamp}</p>
                                </div>
                            </div>
                            <button class="delete-btn" onclick="deleteHistoryItem(${entry.id})">
                                <i class="fas fa-times"></i>
                            </button>
                        </div>
                        <div class="result-badge ${resultClass}">
                            <i class="fas fa-${entry.result === 'REAL' ? 'check-circle' : 'exclamation-triangle'}"></i>
                            <span>${entry.result === 'REAL' ? 'Authentic' : 'Deepfake'}</span>
                        </div>
                        <div class="history-metrics">
                            <div class="metric">
                                <span>Confidence</span>
                                <strong>${parseFloat(entry.confidence).toFixed(1)}%</strong>
                            </div>
                            <div class="metric">
                                <span>Type</span>
                                <strong>${entry.file_type.toUpperCase()}</strong>
                            </div>
                        </div>
                    </div>
                `;
            }).join('');
        }
        
    } catch (error) {
        console.error('Error loading history:', error);
    }
}

async function deleteHistoryItem(itemId) {
    console.log('Delete clicked for item ID:', itemId);
    
    if (!confirm('Are you sure you want to delete this item?')) {
        console.log('Delete cancelled by user');
        return;
    }
    
    console.log('Proceeding with delete for item ID:', itemId);
    
    try {
        const response = await fetch(`http://127.0.0.1:5007/history/${itemId}`, {
            method: 'DELETE'
        });
        
        console.log('Delete response status:', response.status);
        console.log('Delete response ok:', response.ok);
        
        if (response.ok) {
            console.log('Delete successful, reloading history');
            // Remove the item from UI immediately
            const historyCard = document.querySelector(`[onclick="deleteHistoryItem(${itemId})"]`).closest('.history-card');
            if (historyCard) {
                historyCard.remove();
            }
            // Then reload history to sync with database
            loadHistory();
        } else {
            const errorData = await response.json();
            console.error('Delete failed:', errorData);
            alert('Failed to delete item. Please try again.');
        }
    } catch (error) {
        console.error('Error deleting history item:', error);
        alert('Error deleting item. Please try again.');
    }
}

async function clearAllHistory() {
    if (!confirm('Are you sure you want to clear all history? This action cannot be undone.')) {
        return;
    }
    
    try {
        const response = await fetch('http://127.0.0.1:5007/history');
        const data = await response.json();
        
        if (data.history && data.history.length > 0) {
            // Delete all items one by one
            for (const item of data.history) {
                await fetch(`http://127.0.0.1:5007/history/${item.id}`, {
                    method: 'DELETE'
                });
            }
            
            loadHistory(); // Reload history after clearing all
            alert('All history cleared successfully!');
        }
    } catch (error) {
        console.error('Error clearing history:', error);
        alert('Error clearing history. Please try again.');
    }
}