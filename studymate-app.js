// studymate-app.js

document.addEventListener("DOMContentLoaded", () => {
  const uploadArea = document.getElementById("uploadArea");
  const fileInput = document.getElementById("fileInput");
  const uploadedFilesContainer = document.getElementById("uploadedFiles");
  const processSection = document.getElementById("processSection");
  const processButton = document.getElementById("processButton");
  const chatSection = document.getElementById("chatSection");
  const chatMessages = document.getElementById("chatMessages");
  const chatInput = document.getElementById("chatInput");
  const sendButton = document.getElementById("sendButton");

  let uploadedFiles = [];

  // Loading indicator helper functions
  function showLoading(element, text = "Loading...", subtext = "") {
    const overlay = document.createElement("div");
    overlay.className = "loading-overlay";
    overlay.innerHTML = `
      <div class="loading-spinner"></div>
      <div class="loading-text">${text}</div>
      ${subtext ? `<div class="loading-subtext">${subtext}</div>` : ''}
      <div class="loading-dots">
        <div class="loading-dot"></div>
        <div class="loading-dot"></div>
        <div class="loading-dot"></div>
      </div>
    `;
    
    element.style.position = "relative";
    element.appendChild(overlay);
    return overlay;
  }

  function hideLoading(element) {
    const overlay = element.querySelector(".loading-overlay");
    if (overlay) {
      overlay.remove();
    }
  }

  function showButtonLoading(button, originalText) {
    button.classList.add("btn-loading");
    button.disabled = true;
    button.setAttribute("data-original-text", originalText);
  }

  function hideButtonLoading(button) {
    button.classList.remove("btn-loading");
    button.disabled = false;
    const originalText = button.getAttribute("data-original-text");
    if (originalText) {
      button.innerHTML = originalText;
      button.removeAttribute("data-original-text");
    }
  }

  function showChatLoading() {
    const loadingDiv = document.createElement("div");
    loadingDiv.className = "chat-loading";
    loadingDiv.innerHTML = `
      <div class="message-avatar">
        <i class="fas fa-robot"></i>
      </div>
      <div class="message-content">
        <div class="typing-indicator">
          <div class="typing-dot"></div>
          <div class="typing-dot"></div>
          <div class="typing-dot"></div>
        </div>
        <span style="margin-left: 0.5rem; color: var(--text-muted);">AI is thinking...</span>
      </div>
    `;
    chatMessages.appendChild(loadingDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    return loadingDiv;
  }

  function showUploadProgress(fileName) {
    if (!document.getElementById("uploadProgress")) {
      const progressContainer = document.createElement("div");
      progressContainer.id = "uploadProgress";
      progressContainer.className = "upload-progress";
      uploadedFilesContainer.appendChild(progressContainer);
    }

    const progressContainer = document.getElementById("uploadProgress");
    const progressItem = document.createElement("div");
    progressItem.className = "upload-progress-item";
    progressItem.innerHTML = `
      <div class="upload-file-icon">
        <i class="fas fa-file-pdf"></i>
      </div>
      <div class="upload-file-info">
        <div class="upload-file-name">${fileName}</div>
        <div class="upload-file-progress">
          <div class="upload-file-progress-bar" style="width: 0%"></div>
        </div>
        <div class="upload-status">Uploading...</div>
      </div>
    `;
    
    progressContainer.appendChild(progressItem);
    
    // Simulate progress animation
    const progressBar = progressItem.querySelector(".upload-file-progress-bar");
    const statusText = progressItem.querySelector(".upload-status");
    
    let progress = 0;
    const interval = setInterval(() => {
      progress += Math.random() * 15;
      if (progress > 90) {
        progress = 90;
        statusText.textContent = "Processing...";
      }
      progressBar.style.width = progress + "%";
    }, 200);

    return { progressItem, progressBar, statusText, interval };
  }

  function completeUploadProgress(progressElements, success = true, message = "") {
    const { progressItem, progressBar, statusText, interval } = progressElements;
    clearInterval(interval);
    
    progressBar.style.width = "100%";
    if (success) {
      statusText.textContent = message || "Complete";
      statusText.className = "upload-status success";
      setTimeout(() => {
        progressItem.style.opacity = "0";
        setTimeout(() => progressItem.remove(), 300);
      }, 1500);
    } else {
      statusText.textContent = message || "Failed";
      statusText.className = "upload-status error";
    }
  }

  // --- Upload helper ---
  async function uploadFile(file) {
    const progressElements = showUploadProgress(file.name);
    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await fetch("/upload", {
        method: "POST",
        body: formData
      });
      const result = await response.json();

      if (response.ok) {
        uploadedFiles.push(file.name);
        renderUploadedFiles();
        processSection.style.display = "block";
        completeUploadProgress(progressElements, true, `Processed ${result.pages} pages`);
      } else {
        completeUploadProgress(progressElements, false, result.error || "Upload failed");
        alert(result.error || "Upload failed");
      }
    } catch (err) {
      console.error("Upload error:", err);
      completeUploadProgress(progressElements, false, "Connection error");
      alert("Error uploading file");
    }
  }

  function renderUploadedFiles() {
    // Clear any existing progress container when showing final results
    const existingProgress = document.getElementById("uploadProgress");
    if (existingProgress && uploadedFiles.length > 0) {
      setTimeout(() => {
        if (existingProgress.children.length === 0) {
          existingProgress.remove();
        }
      }, 2000);
    }

    uploadedFilesContainer.innerHTML = "";
    uploadedFiles.forEach(name => {
      const div = document.createElement("div");
      div.className = "file-item";
      div.innerHTML = `<i class="fas fa-file-pdf"></i> <span>${name}</span>`;
      uploadedFilesContainer.appendChild(div);
    });
  }

  // --- File input handler ---
  fileInput.addEventListener("change", (e) => {
    for (let file of e.target.files) {
      uploadFile(file);
    }
  });

  // --- Drag & Drop handlers ---
  uploadArea.addEventListener("dragover", (e) => {
    e.preventDefault();
    uploadArea.classList.add("dragover");
  });

  uploadArea.addEventListener("dragleave", () => {
    uploadArea.classList.remove("dragover");
  });

  uploadArea.addEventListener("drop", (e) => {
    e.preventDefault();
    uploadArea.classList.remove("dragover");
    for (let file of e.dataTransfer.files) {
      uploadFile(file);
    }
  });

  // --- Process button ---
  processButton.addEventListener("click", () => {
    const originalText = processButton.innerHTML;
    showButtonLoading(processButton, originalText);
    
    setTimeout(() => {
      hideButtonLoading(processButton);
      chatSection.style.display = "block";
      chatSection.classList.add("show");
      window.location.hash = "#chat";
    }, 1000);
  });

  // --- Chat send handler ---
  function addMessage(content, sender = "user") {
    const msg = document.createElement("div");
    msg.className = `message ${sender}-message`;
    msg.innerHTML = `
      <div class="message-avatar">
        <i class="fas fa-${sender === "user" ? "user" : "robot"}"></i>
      </div>
      <div class="message-content"><p>${content}</p></div>
    `;
    chatMessages.appendChild(msg);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  async function sendMessage() {
    const text = chatInput.value.trim();
    if (!text) return;

    addMessage(text, "user");
    chatInput.value = "";

    // Show loading indicator
    const loadingIndicator = showChatLoading();

    try {
      const response = await fetch("/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: text })
      });

      const result = await response.json();
      
      // Remove loading indicator
      loadingIndicator.remove();

      if (!response.ok) {
        addMessage(result.error || "Server error", "ai");
      } else if (result.error) {
        addMessage(result.error, "ai");
      } else {
        addMessage(result.response || "No response", "ai");
      }
    } catch (err) {
      console.error("Chat error:", err);
      loadingIndicator.remove();
      addMessage("Error connecting to server", "ai");
    }
  }

  sendButton.addEventListener("click", sendMessage);
  chatInput.addEventListener("keypress", (e) => {
    if (e.key === "Enter") sendMessage();
  });
});
