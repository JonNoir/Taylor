from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import json
import os
import subprocess
from datetime import datetime

# Import your existing engine!
from ai_prompt import analyze_job_description, generate_tailored_cv

app = FastAPI(title="Taylor AI Engine", version="2.0")

# Allow Next.js (which will run on port 3000) to talk to this API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- DATA MODELS (Ensures strict API validation) ---
class JDRequest(BaseModel):
    jd_text: str

class GenerateRequest(BaseModel):
    jd_analysis: dict

# --- API ROUTES ---

@app.get("/")
def health_check():
    return {"status": "Taylor Engine is online. 🔥"}

@app.get("/api/profile")
def get_master_profile():
    """Returns the user's master profile."""
    if os.path.exists("Master_Profile.json"):
        with open("Master_Profile.json", "r", encoding="utf-8") as f:
            return json.load(f)
    raise HTTPException(status_code=404, detail="Master Profile not found")

@app.post("/api/analyze")
def analyze_jd(request: JDRequest):
    """Step 1: 70B analyzes the Job Description."""
    try:
        analysis = analyze_job_description(request.jd_text)
        return analysis
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/generate")
def generate_draft(request: GenerateRequest):
    """Step 2: Generate the Tailored CV Draft."""
    try:
        with open("Master_Profile.json", "r", encoding="utf-8") as f:
            master_data = json.load(f)
            
        draft = generate_tailored_cv(master_data, request.jd_analysis)
        
        # Save the ephemeral draft
        with open("tailored_cv.json", "w", encoding="utf-8") as f:
            json.dump(draft, f, indent=2, ensure_ascii=False)
            
        return {"message": "Draft generated successfully", "draft": draft}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/compile")
def compile_pdf():
    """Step 3: Compiles tailored_cv.json into a PDF using Typst."""
    try:
        # NOTE: Make sure your template files (.typ) are accessible from the backend folder
        output_file = f"Taylor_Preview_{datetime.now().strftime('%Y%m%d%H%M%S')}.pdf"
        subprocess.run(["typst", "compile", "template.typ", output_file], check=True)
        return {"message": "PDF Compiled", "file_url": f"/{output_file}"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Typst compilation failed: {e}")