// ================================
// LocalStorage helpers
// ================================
function savePlan(subject, hours, days, completed = [], aiPlan = []) {
  localStorage.setItem(
    "studyPlan",
    JSON.stringify({ subject, hours, days, completed, aiPlan })
  );
}

function loadPlan() {
  const saved = localStorage.getItem("studyPlan");
  return saved ? JSON.parse(saved) : null;
}

function clearPlan() {
  localStorage.removeItem("studyPlan");
  location.reload();
}

// ================================
// Loading indicator helpers
// ================================
function showPlannerLoading(element, text = "Generating your study plan...", subtext = "This may take up to 30 seconds") {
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
    progress += Math.random() * 5;
    if (progress > 90) progress = 90;
    progressBar.style.width = progress + "%";
  }, 500);
  
  return { overlay, interval };
}

function hidePlannerLoading(element, loadingElements) {
  if (loadingElements) {
    clearInterval(loadingElements.interval);
    const progressBar = loadingElements.overlay.querySelector(".loading-progress-bar");
    progressBar.style.width = "100%";
    
    setTimeout(() => {
      loadingElements.overlay.remove();
    }, 500);
  }
}

// ================================
// Build UI (cards, calendar, roadmap)
// ================================
function buildPlan(subject, hours, days, completed, aiPlan) {
  console.log("buildPlan called with:", { subject, hours, days, completed, aiPlan });
  
  const plannerOutput = document.getElementById("plannerOutput");
  plannerOutput.innerHTML = "";
  plannerOutput.style.display = "grid";

  // --- Study cards ---
  aiPlan.forEach((dayObj, idx) => {
    console.log(`Building day ${idx}:`, dayObj);
    
    const dayDiv = document.createElement("div");
    dayDiv.classList.add("plan-day");
    
    const contentText = dayObj.content ? dayObj.content.join("<br>") : "No content available";
    console.log(`Day ${dayObj.day} content:`, contentText);
    
    dayDiv.innerHTML = `<h4>Day ${dayObj.day}</h4><p>${contentText}</p>`;
    plannerOutput.appendChild(dayDiv);
  });

  // --- Google Calendar buttons ---
  const calendarIntegration = document.getElementById("calendarIntegration");
  if (calendarIntegration) {
    calendarIntegration.innerHTML = "";

    aiPlan.forEach((dayObj, idx) => {
      const startDate = new Date();
      startDate.setDate(startDate.getDate() + idx);
      startDate.setHours(9, 0, 0);

      const endDate = new Date(startDate);
      endDate.setHours(startDate.getHours() + parseInt(hours));

      const formatDate = (date) =>
        date.toISOString().replace(/-|:|\.\d\d\d/g, "");

      const gcalUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=Study+Day+${dayObj.day}&dates=${formatDate(
        startDate
      )}/${formatDate(endDate)}&details=${encodeURIComponent(
        dayObj.content.join("\n")
      )}`;

      const btn = document.createElement("a");
      btn.href = gcalUrl;
      btn.target = "_blank";
      btn.classList.add("process-button");
      btn.style.margin = "0.5rem";
      btn.innerHTML = `<i class="fas fa-calendar-plus"></i> Add Day ${dayObj.day}`;
      calendarIntegration.appendChild(btn);
    });

    calendarIntegration.style.display = "block";
  }

  // --- Roadmap timeline ---
  const roadmapTimeline = document.getElementById("roadmapTimeline");
  if (roadmapTimeline) {
    roadmapTimeline.innerHTML = "";

    aiPlan.forEach((dayObj, idx) => {
      const step = document.createElement("div");
      step.classList.add("roadmap-step");
      step.textContent = idx + 1; // Use index + 1 for display (1, 2, 3, etc.)
      step.setAttribute("data-day", idx + 1);
      step.setAttribute("title", `Day ${idx + 1}: Click to mark as completed`);

      if (completed.includes(idx)) {
        step.classList.add("done");
      }

      step.addEventListener("click", () => {
        step.classList.toggle("done");
        const saved = loadPlan();
        if (saved) {
          if (step.classList.contains("done")) {
            if (!saved.completed.includes(idx)) saved.completed.push(idx);
          } else {
            saved.completed = saved.completed.filter((d) => d !== idx);
          }
          savePlan(saved.subject, saved.hours, saved.days, saved.completed, saved.aiPlan);
        }
      });

      roadmapTimeline.appendChild(step);
    });

    const roadmapSection = document.getElementById("roadmapSection");
    if (roadmapSection) {
      roadmapSection.style.display = "block";
    }
  }
}

// ================================
// Main: Handle Generate Button (AI + UI)
// ================================
document.addEventListener("DOMContentLoaded", () => {
  const generatePlanBtn = document.getElementById("generatePlanBtn");
  const plannerOutput = document.getElementById("plannerOutput");

  if (generatePlanBtn) {
    generatePlanBtn.addEventListener("click", async () => {
      const subject = document.getElementById("plannerSubject").value.trim();
      const hours = document.getElementById("plannerHours").value;
      const days = document.getElementById("plannerDays").value;

      if (!subject) {
        alert("Please enter at least one subject/topic.");
        return;
      }

      plannerOutput.style.display = "block";
      plannerOutput.innerHTML = "";
      
      // Show loading indicator
      const loadingElements = showPlannerLoading(plannerOutput);
      
      // Disable button during generation
      generatePlanBtn.disabled = true;
      generatePlanBtn.style.opacity = "0.6";

      try {
        const response = await fetch("/studyplan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ subject, hours, days })
        });

        const result = await response.json();

        // Hide loading indicator
        hidePlannerLoading(plannerOutput, loadingElements);
        
        // Re-enable button
        generatePlanBtn.disabled = false;
        generatePlanBtn.style.opacity = "1";

        if (response.ok && result.plan) {
          console.log("Raw plan response:", result.plan);
          
          const lines = result.plan.split("\n");
          console.log("Split lines:", lines);
          
          const daysArr = [];
          let currentDay = null;

          lines.forEach((line, index) => {
            console.log(`Line ${index}:`, line);
            const dayMatch = line.match(/Day\s*(\d+):?/i);
            if (dayMatch) {
              console.log("Found day match:", dayMatch);
              if (currentDay) daysArr.push(currentDay);
              currentDay = { day: dayMatch[1], content: [] };
            } else if (currentDay && line.trim()) {
              console.log("Adding content to current day:", line.trim());
              currentDay.content.push(line.trim());
            }
          });
          if (currentDay) {
            console.log("Adding final day:", currentDay);
            daysArr.push(currentDay);
          }

          console.log("Final daysArr:", daysArr);

          if (daysArr.length > 0) {
            buildPlan(subject, hours, days, [], daysArr);
            savePlan(subject, hours, days, [], daysArr);
          } else {
            console.log("No days parsed, showing raw plan");
            plannerOutput.innerHTML = `<pre style="white-space: pre-wrap; color:#fff;">${result.plan}</pre>`;
          }
        } else {
          plannerOutput.innerHTML = `<p style="color:red;">${result.error || "Error generating plan"}</p>`;
        }
      } catch (err) {
        console.error("Planner error:", err);
        hidePlannerLoading(plannerOutput, loadingElements);
        generatePlanBtn.disabled = false;
        generatePlanBtn.style.opacity = "1";
        plannerOutput.innerHTML = `<p style="color:red;">Connection error — make sure Flask is running.</p>`;
      }
    });
  }

  // Restore saved plan if exists
  const saved = loadPlan();
  if (saved && saved.aiPlan.length > 0) {
    buildPlan(saved.subject, saved.hours, saved.days, saved.completed, saved.aiPlan);

    document.getElementById("plannerSubject").value = saved.subject;
    document.getElementById("plannerHours").value = saved.hours;
    document.getElementById("plannerDays").value = saved.days;
  }

  // Add Reset button
  const calendarIntegration = document.getElementById("calendarIntegration");
  if (calendarIntegration) {
    const resetBtn = document.createElement("button");
    resetBtn.textContent = "Reset Plan";
    resetBtn.classList.add("process-button");
    resetBtn.style.marginTop = "1rem";
    resetBtn.style.background = "linear-gradient(135deg, var(--secondary-color), var(--warning-color))";
    resetBtn.addEventListener("click", clearPlan);
    calendarIntegration.appendChild(resetBtn);
  }
});
