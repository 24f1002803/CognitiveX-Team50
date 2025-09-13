from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
import requests
import os
from werkzeug.utils import secure_filename
import fitz  # PyMuPDF
import numpy as np
import faiss
from sentence_transformers import SentenceTransformer
import re

app = Flask(__name__)
CORS(app)

# Store parsed PDF content and FAISS index
pdf_contents = {}
document_chunks = []
chunk_embeddings = None
faiss_index = None
embedding_model = SentenceTransformer('all-MiniLM-L6-v2')  # Embedding model

def split_into_chunks(text, chunk_size=500):
    sentences = re.split(r'(?<=[.!?])\s+', text)
    chunks = []
    current_chunk = ""
    for sentence in sentences:
        if len(current_chunk) + len(sentence) <= chunk_size:
            current_chunk += " " + sentence
        else:
            chunks.append(current_chunk.strip())
            current_chunk = sentence
    if current_chunk:
        chunks.append(current_chunk.strip())
    return chunks

def is_question_relevant(question, document_content):
    if not document_content:
        return False

    question_lower = (question or "").lower().strip()
    content_lower = document_content.lower()

    if not question_lower:
        return False

    force_keywords = {
        "summarize", "summary", "summarise", "overview", "explain", "describe",
        "define", "what is", "who is", "list", "examples", "compare", "contrast"
    }
    if any(kw in question_lower for kw in force_keywords):
        return True

    common_words = {
        'what','is','are','how','why','when','where','the','a','an','and',
        'or','but','in','on','at','to','for','of','with','by','about',
        'tell','me','explain','describe'
    }

    question_words = [
        w for w in re.findall(r'\b\w+\b', question_lower) if w not in common_words
    ]

    relevant_matches = sum(
        1 for w in question_words if len(w) >= 3 and w in content_lower
    )

    print(f"[relevance] question='{question_lower}' words={question_words} matches={relevant_matches}")

    return relevant_matches >= 1

@app.route("/")
def serve_index():
    return send_from_directory(os.getcwd(), "index.html")

@app.route("/<path:path>")
def serve_static(path):
    return send_from_directory(os.getcwd(), path)

@app.route("/upload", methods=["POST"])
def upload_pdf():
    global document_chunks, chunk_embeddings, faiss_index

    if 'file' not in request.files:
        return jsonify({"error": "No file provided"}), 400

    file = request.files['file']
    if file.filename == '':
        return jsonify({"error": "No file selected"}), 400

    if file and file.filename.lower().endswith('.pdf'):
        try:
            file_data = file.read()
            pdf_document = fitz.open(stream=file_data, filetype="pdf")

            page_count = pdf_document.page_count  # ✅ Store before closing
            text_content = ""
            for page_num in range(page_count):
                page = pdf_document[page_num]
                text_content += page.get_text() + "\n"
            pdf_document.close()

            filename = secure_filename(file.filename)
            pdf_contents[filename] = text_content

            # Split into chunks and encode
            new_chunks = split_into_chunks(text_content, chunk_size=500)
            document_chunks.extend(new_chunks)

            chunk_embeddings = embedding_model.encode(document_chunks)
            dimension = chunk_embeddings.shape[1]
            faiss_index = faiss.IndexFlatL2(dimension)
            faiss_index.add(chunk_embeddings)

            return jsonify({
                "message": f"PDF {filename} processed successfully",
                "filename": filename,
                "pages": page_count,
                "chunks": len(new_chunks)
            })
        except Exception as e:
            return jsonify({"error": f"Error processing PDF: {str(e)}"}), 500

    return jsonify({"error": "Invalid file type. Please upload a PDF."}), 400

@app.route("/ask", methods=["POST"])
def ask():
    data = request.json or {}
    question = (data.get("question") or "").strip()

    if not question:
        return jsonify({"response": "Please send a non-empty question."})

    if not document_chunks or faiss_index is None:
        return jsonify({"response": "No documents uploaded or indexed yet. Please upload PDFs first."})

    query_embedding = embedding_model.encode([question])
    k = 5
    distances, indices = faiss_index.search(query_embedding, k)

    relevant_chunks = [document_chunks[i] for i in indices[0] if i < len(document_chunks)]
    context = "\n".join(relevant_chunks)

    # Debug logging
    print(f"[ask] question='{question}'")
    print(f"[ask] found {len(relevant_chunks)} relevant chunks")
    print(f"[ask] similarity distances: {distances[0][:3]}")  # Show top 3 distances
    print(f"[ask] context preview: {context[:200]}...")

    prompt = f"""
You are an AI assistant helping students understand their uploaded documents.

Document context:
{context}

User question: {question}

Instructions:
- Use the document context above to answer the question
- If the context contains relevant information, provide a helpful answer
- If the context doesn't contain enough information, say "I don't have enough information in the uploaded documents to fully answer this question."
- Be helpful and educational in your responses
- You can make reasonable inferences from the provided context
"""

    try:
        response = requests.post(
            "http://localhost:11434/api/generate",
            json={
                "model": "mistral:7b-instruct-q4_K_M",
                "prompt": prompt,
                "stream": False
            },
            timeout=30
        )

        if response.status_code == 200:
            result = response.json()
            return jsonify({"response": result.get("response", result.get("text", "No response received"))})
        else:
            return jsonify({"error": "Failed to get response from Ollama", "status_code": response.status_code}), 500

    except requests.exceptions.ConnectionError:
        return jsonify({"error": "Cannot connect to Ollama. Make sure Ollama is running on localhost:11434"}), 500
    except Exception as e:
        return jsonify({"error": f"Error: {str(e)}"}), 500

@app.route("/studyplan", methods=["POST"])
def study_plan():
    data = request.json or {}
    subjects = data.get("subject", "General Study")
    hours = data.get("hours", "2")
    days = data.get("days", "7")

    subject_list = [s.strip() for s in subjects.split(",") if s.strip()]
    subject_text = ", ".join(subject_list)

    prompt = f"""
You are an expert study coach and educational planner. Create a comprehensive, detailed study plan that maximizes learning effectiveness.

Subjects: {subject_text}
Daily time available: {hours} hours (strict limit)
Duration: {days} days

REQUIREMENTS:
1. Each day must total EXACTLY {hours} hours of study time
2. Create specific, actionable learning activities for each subject
3. Include variety: theory, practice, review, and application
4. Progress logically from basics to advanced concepts
5. Be descriptive about what students will actually DO

STUDY PLAN STRUCTURE:
For each day, specify:
- Exact time allocation per subject
- Specific topics/concepts to cover
- Types of activities (reading, practice problems, review, etc.)
- Learning objectives for that session

OUTPUT FORMAT:
Day 1
[Subject] - [time] ([specific activity and topics])
[Subject] - [time] ([specific activity and topics])
(Total: {hours} hours)

Day 2
[Subject] - [time] ([specific activity and topics])
[Subject] - [time] ([specific activity and topics])
(Total: {hours} hours)

EXAMPLE FOR MATH & SCIENCE (2 hours):
Day 1
Math - 1 hour (Introduction to linear equations: learn basic concepts, work through 5-8 practice problems, focus on slope-intercept form)
Science - 1 hour (Physics fundamentals: study motion and velocity concepts, complete practice calculations, review Newton's first law)
(Total: 2 hours)

Day 2
Math - 1.25 hours (Linear equations practice: solve 10-15 word problems, graph linear functions, quiz yourself on key formulas)
Science - 0.75 hours (Chemistry basics: periodic table overview, practice element identification, learn atomic structure concepts)
(Total: 2 hours)

Now create a detailed {days}-day plan for {subject_text}:
"""

    try:
        response = requests.post(
            "http://localhost:11434/api/generate",
            json={
                "model": "mistral:7b-instruct-q4_K_M",
                "prompt": prompt,
                "stream": False
            },
            timeout=60  # Reduced timeout
        )
        result = response.json()
        plan_response = result.get("response", "")
        if plan_response and plan_response.strip():
            return jsonify({"plan": plan_response})
        else:
            raise Exception("Empty response from AI")
    except Exception as e:
        print(f"Ollama failed: {e}. Using fallback plan generator.")
        # Fallback: Generate a detailed plan programmatically
        fallback_plan = generate_fallback_plan(subject_list, hours, days)
        return jsonify({"plan": fallback_plan})

def generate_fallback_plan(subjects, hours, days):
    """Generate a detailed fallback study plan when AI is unavailable"""
    hours_per_day = float(hours)
    subject_count = len(subjects)
    
    if subject_count == 0:
        subjects = ["General Study"]
        subject_count = 1
    
    plans = []
    
    # Define detailed activities for common subjects
    activities = {
        "math": [
            "Review fundamental concepts and formulas",
            "Practice problem-solving with worked examples", 
            "Complete practice exercises and check solutions",
            "Apply concepts to real-world scenarios",
            "Review and consolidate learning"
        ],
        "science": [
            "Study core scientific principles and theories",
            "Conduct practice experiments and observations",
            "Analyze data and draw conclusions", 
            "Review key concepts and terminology",
            "Apply knowledge to practical problems"
        ],
        "english": [
            "Read and analyze literary texts",
            "Practice writing essays and compositions",
            "Study grammar rules and vocabulary",
            "Review reading comprehension strategies",
            "Complete practice exercises"
        ],
        "history": [
            "Study historical events and timelines",
            "Analyze primary and secondary sources",
            "Practice essay writing on historical topics",
            "Review key figures and their contributions",
            "Create concept maps and timelines"
        ],
        "general": [
            "Review core concepts and principles",
            "Practice with examples and exercises",
            "Apply knowledge to practice problems",
            "Review and reinforce learning",
            "Consolidate understanding"
        ]
    }
    
    for day in range(1, int(days) + 1):
        day_plan = f"Day {day}\n"
        remaining_hours = hours_per_day
        
        for i, subject in enumerate(subjects):
            # Distribute time evenly, with slight variations
            if i == len(subjects) - 1:  # Last subject gets remaining time
                subject_hours = remaining_hours
            else:
                base_time = hours_per_day / subject_count
                # Add slight variation (-0.25 to +0.25 hours)
                variation = (day % 3 - 1) * 0.25
                subject_hours = max(0.25, min(hours_per_day, base_time + variation))
                remaining_hours -= subject_hours
        
            # Get activities for this subject
            subject_key = subject.lower().strip()
            if subject_key in activities:
                activity_list = activities[subject_key]
            else:
                activity_list = activities["general"]
            
            # Choose activity based on day
            activity_index = (day - 1) % len(activity_list)
            activity = activity_list[activity_index]
            
            # Format time nicely
            if subject_hours == int(subject_hours):
                time_str = f"{int(subject_hours)} hour{'s' if subject_hours != 1 else ''}"
            else:
                time_str = f"{subject_hours:.2f} hours"
            
            day_plan += f"{subject} - {time_str} ({activity})\n"
        
        day_plan += f"(Total: {hours} hours)\n"
        plans.append(day_plan)
    
    return "\n".join(plans)

@app.route("/files", methods=["GET"])
def get_files():
    return jsonify({
        "files": list(pdf_contents.keys()),
        "total_files": len(pdf_contents),
        "total_chunks": len(document_chunks),
        "sample_chunks": document_chunks[:3] if document_chunks else []  # Show first 3 chunks for debugging
    })

@app.route("/debug", methods=["POST"])
def debug_search():
    """Debug endpoint to test similarity search"""
    data = request.json or {}
    question = data.get("question", "")
    
    if not document_chunks or faiss_index is None:
        return jsonify({"error": "No documents indexed"})
    
    query_embedding = embedding_model.encode([question])
    k = 5
    distances, indices = faiss_index.search(query_embedding, k)
    
    relevant_chunks = [document_chunks[i] for i in indices[0] if i < len(document_chunks)]
    
    return jsonify({
        "question": question,
        "distances": distances[0].tolist(),
        "chunks_found": len(relevant_chunks),
        "chunks": relevant_chunks[:3]  # First 3 chunks
    })

@app.route("/clear", methods=["POST"])
def clear_files():
    global pdf_contents, document_chunks, chunk_embeddings, faiss_index
    pdf_contents = {}
    document_chunks = []
    chunk_embeddings = None
    faiss_index = None
    return jsonify({"message": "All files and indexes cleared"})

if __name__ == "__main__":
    app.run(port=5000, debug=True)
