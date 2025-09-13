// ================================
// Loading indicator helpers
// ================================
function showRoadmapLoading(element, text = "Generating roadmap with Gemini...", subtext = "Creating your personalized learning path") {
  const overlay = document.createElement("div");
  overlay.className = "loading-overlay";
  overlay.innerHTML = `
    <div class="loading-spinner"></div>
    <div class="loading-text">${text}</div>
    <div class="loading-subtext">${subtext}</div>
    <div class="loading-progress">
      <div class="loading-progress-bar" style="width: 0%"></div>
    </div>
    <div class="loading-dots">
      <div class="loading-dot"></div>
      <div class="loading-dot"></div>
      <div class="loading-dot"></div>
    </div>
  `;
  
  element.style.position = "relative";
  element.appendChild(overlay);
  
  // Animate progress bar
  const progressBar = overlay.querySelector(".loading-progress-bar");
  let progress = 0;
  const interval = setInterval(() => {
    progress += Math.random() * 8;
    if (progress > 85) progress = 85;
    progressBar.style.width = progress + "%";
  }, 300);
  
  return { overlay, interval };
}

function hideRoadmapLoading(element, loadingElements) {
  if (loadingElements) {
    clearInterval(loadingElements.interval);
    const progressBar = loadingElements.overlay.querySelector(".loading-progress-bar");
    progressBar.style.width = "100%";
    
    setTimeout(() => {
      loadingElements.overlay.remove();
    }, 500);
  }
}

document.getElementById("generateRoadmapBtn").addEventListener("click", async () => {
  const topic = document.getElementById("roadmapTopic").value.trim();
  const roadmapOutput = document.getElementById("roadmapOutput");
  const generateBtn = document.getElementById("generateRoadmapBtn");

  if (!topic) {
    alert("Please enter a topic.");
    return;
  }

  roadmapOutput.innerHTML = "";
  roadmapOutput.style.display = "block";
  
  // Show loading indicator
  const loadingElements = showRoadmapLoading(roadmapOutput);
  
  // Disable button during generation
  generateBtn.disabled = true;
  generateBtn.style.opacity = "0.6";

  // Direct API call - using the correct model name
  const API_KEY = "AIzaSyA2xVIybT9RhSU9axh4usZoydcnCnknoZA";
  const API_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent";

  try {
    console.log("Making request to Gemini API...");
    console.log("Topic:", topic);
    
    const response = await fetch(`${API_URL}?key=${API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: `Create a clear step-by-step learning roadmap for "${topic}". 
Break it into stages, prerequisites, and advanced topics. 
Return it as a numbered list of steps.`
              }
            ]
          }
        ]
      })
    });

    console.log("Response status:", response.status);
    console.log("Response ok:", response.ok);
    
    const data = await response.json();
    console.log("Full response data:", data);

    // Hide loading indicator
    hideRoadmapLoading(roadmapOutput, loadingElements);
    
    // Re-enable button
    generateBtn.disabled = false;
    generateBtn.style.opacity = "1";

    if (!response.ok) {
      console.error("API Error Response:", data);
      let errorMsg = `API Error ${response.status}`;
      if (data.error) {
        errorMsg += `: ${data.error.message || data.error.code || 'Unknown error'}`;
      }
      roadmapOutput.innerHTML = `<p style="color:red;">❌ ${errorMsg}</p>`;
      return;
    }

    // Extract text from response
    let text = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    console.log("Extracted text:", text);

    if (!text) {
      console.error("No text found in response:", data);
      roadmapOutput.innerHTML = `<p style="color:red;">❌ No roadmap content received. Response structure: ${JSON.stringify(data, null, 2)}</p>`;
      return;
    }

    // Split into steps and clean up
    const steps = text
      .split("\n")
      .map(s => s.replace(/^\d+[\).\s-]*/, "").trim())
      .filter(s => s.length > 0);

    // Build animated roadmap
    roadmapOutput.innerHTML = "";
    const container = document.createElement("div");
    container.style.display = "flex";
    container.style.flexDirection = "column";
    container.style.alignItems = "center";
    container.style.gap = "0.5rem";

    steps.forEach((step, i) => {
      const box = document.createElement("div");
      box.style.padding = "1rem";
      box.style.borderRadius = "12px";
      box.style.background = "rgba(255,255,255,0.08)";
      box.style.border = "1px solid var(--card-border)";
      box.style.minWidth = "250px";
      box.style.textAlign = "center";
      box.style.opacity = "0";
      box.style.transform = "translateY(20px)";
      // Convert markdown bold (**text**) to HTML bold (<strong>text</strong>)
      const formattedStep = step.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
      box.innerHTML = `<strong>Step ${i + 1}</strong><br>${formattedStep}`;

      container.appendChild(box);

      // Animate in with delay
      setTimeout(() => {
        box.style.transition = "opacity 0.5s ease, transform 0.5s ease";
        box.style.opacity = "1";
        box.style.transform = "translateY(0)";
      }, i * 200);

      // Arrow to next step
      if (i < steps.length - 1) {
        const arrow = document.createElement("div");
        arrow.innerHTML = "⬇️";
        arrow.style.fontSize = "1.5rem";
        arrow.style.opacity = "0";
        container.appendChild(arrow);
        
        setTimeout(() => {
          arrow.style.transition = "opacity 0.5s ease";
          arrow.style.opacity = "1";
        }, (i + 1) * 200);
      }
    });

    roadmapOutput.appendChild(container);
    
  } catch (err) {
    console.error("Full error details:", err);
    console.error("Error message:", err.message);
    console.error("Error stack:", err.stack);
    
    hideRoadmapLoading(roadmapOutput, loadingElements);
    generateBtn.disabled = false;
    generateBtn.style.opacity = "1";
    
    let errorMessage = "Failed to generate roadmap.";
    
    if (err.name === 'TypeError' && err.message.includes('fetch')) {
      errorMessage = "Network error - check your internet connection.";
    } else if (err.message.includes('403')) {
      errorMessage = "API key invalid or quota exceeded.";
    } else if (err.message.includes('400')) {
      errorMessage = "Invalid request format.";
    } else if (err.message.includes('CORS')) {
      errorMessage = "CORS error - API request blocked by browser.";
    } else {
      errorMessage = `Error: ${err.message}`;
    }
    
    roadmapOutput.innerHTML = `
      <p style="color:red;">❌ ${errorMessage}</p>
      <details style="margin-top: 1rem; color: #888;">
        <summary>Technical Details (click to expand)</summary>
        <pre style="background: rgba(0,0,0,0.3); padding: 1rem; border-radius: 5px; font-size: 0.8rem; margin-top: 0.5rem;">${err.message}\n\nFull error: ${JSON.stringify(err, Object.getOwnPropertyNames(err), 2)}</pre>
      </details>
    `;
  }
});
