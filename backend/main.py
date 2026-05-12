import re
from groq import Groq
from dotenv import load_dotenv
import json
import asyncio
import os
import glob
import subprocess
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import StreamingResponse, FileResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional
from fastapi import UploadFile, File
import shutil
from ingestion_engine import process_uploaded_cv

# --- FIX: Import generate_stable_id instead of migrate_and_ensure_ids ---
from enrichment_engine import run_recon_engine, generate_stable_id 
from ai_prompt import analyze_job_description, generate_tailored_cv

load_dotenv()

BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
client = Groq(api_key=os.getenv("GROQ_API_KEY"))

app = FastAPI(title="Taylor AI Backend")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def load_master_profile():
    with open("Master_Profile.json", "r", encoding="utf-8") as f:
        return json.load(f)

def save_tailored_cv(data):
    with open("tailored_cv.json", "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)

class AnalyzeRequest(BaseModel):
    jd_text: str

class GenerateRequest(BaseModel):
    jd_analysis: dict

class CompileRequest(BaseModel):
    draft: dict
    template_id: str = "template"

class RegenRequest(BaseModel):
    current_text: str
    instruction: str
    context: str = ""

@app.get("/")
async def health_check():
    return {"status": "online", "engine": "Taylor AI"}

@app.post("/api/analyze")
async def analyze_jd(request: AnalyzeRequest):
    try:
        analysis = analyze_job_description(request.jd_text)
        return analysis
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/templates")
async def get_templates():
    # 1. Search using the absolute BACKEND_DIR so it never gets lost
    # 2. Look for ANY .typ file, not just ones starting with "template"
    search_pattern = os.path.join(BACKEND_DIR, "*.typ")
    typ_files = sorted(glob.glob(search_pattern))
    
    templates =[]
    for i, filepath in enumerate(typ_files):
        # Extract just the filename (e.g., "template_executive.typ")
        basename = os.path.basename(filepath)
        template_id = basename.replace(".typ", "")
        
        templates.append({
            "id": template_id,
            "filename": basename,
            "display_name": template_id.replace("_", " ").title(),
            "locked": i >= 3
        })
        
    return templates

@app.post("/api/compile")
async def compile_pdf(request: CompileRequest):
    # Ensure we are operating strictly inside the backend directory
    backend_dir = os.path.dirname(os.path.abspath(__file__))
    
    cv_data = request.draft
    # Typst looks at tailored_cv.json -> profile -> picture
    
    cv_path = os.path.join(backend_dir, "tailored_cv.json")
    with open(cv_path, "w", encoding="utf-8") as f:
        json.dump(cv_data, f, indent=2, ensure_ascii=False)
    
    # 2. Resolve Template
    template_file = f"{request.template_id}.typ"
    template_path = os.path.join(backend_dir, template_file)
    
    if not os.path.exists(template_path):
        raise HTTPException(status_code=404, detail=f"Template {template_file} not found")
    
    # 3. Compile output filename
    name = request.draft.get("profile", {}).get("name", "Candidate")
    safe_name = re.sub(r'[^a-zA-Z0-9]', '_', name)[:40]
    output_path = os.path.join(backend_dir, f"{safe_name}_Preview.pdf")
    
    try:
        # CRITICAL FIX: cwd=backend_dir ensures Typst finds profile.jpg and tailored_cv.json
        subprocess.run(["typst", "compile", template_file, output_path],
            check=True,
            capture_output=True,
            cwd=backend_dir 
        )
    except subprocess.CalledProcessError as e:
        print(f"TYPST ERROR: {e.stderr.decode()}")
        raise HTTPException(status_code=500, detail={
            "error": "Typst compilation failed",
            "stderr": e.stderr.decode()
        })
    
    # 4. Stream PDF bytes back to frontend
    return FileResponse(
        output_path, 
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="{safe_name}.pdf"'}
    )

@app.post("/api/generate/stream")
async def generate_stream(request: GenerateRequest):
    async def event_generator():
        stages =[
            ("analyzing", "Analyzing role requirements...", 10),
            ("mapping", "Mapping your talent graph...", 25),
            ("drafting", "Drafting functional bullets...", 45),
            ("ranking", "Applying narrative architecture...", 75),
            ("compiling", "Finalizing JSON payload...", 90),
        ]
        
        for stage_id, message, progress in stages:
            yield f"data: {json.dumps({'stage': stage_id, 'message': message, 'progress': progress})}\n\n"
            await asyncio.sleep(0.4)
            
        try:
            master_profile = load_master_profile()
            result = generate_tailored_cv(master_profile, request.jd_analysis)
            save_tailored_cv(result)
            
            yield f"data: {json.dumps({'stage': 'complete', 'message': 'Ready', 'progress': 100, 'data': result})}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'stage': 'error', 'message': str(e)})}\n\n"
            
    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no"
        }
    )

@app.get("/api/profile")
async def get_profile():
    try:
        return load_master_profile()
    except FileNotFoundError:
        return {"master_experience":[]} 

@app.post("/api/profile/save")
async def save_profile(request: Request):
    try:
        data = await request.json()
        with open(os.path.join(BACKEND_DIR, "Master_Profile.json"), "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2, ensure_ascii=False)
        return {"status": "success"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/profile/ingest")
async def ingest_pdf(file: UploadFile = File(...)):
    file_bytes = await file.read()
    profile = process_uploaded_cv(file_bytes, client)
    
    with open(os.path.join(BACKEND_DIR, "Master_Profile.json"), "w", encoding="utf-8") as f:
        json.dump(profile, f, indent=2, ensure_ascii=False)
    
    return {"status": "success", "name": profile.get("personal_info", {}).get("name", "Unknown")}

@app.post("/api/profile/enrich")
async def enrich_profile():
    try:
        run_recon_engine() 
        return {"status": "success", "message": "Talent Graph Built"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    
@app.post("/api/upload/picture")
async def upload_picture(file: UploadFile = File(...)):
    try:
        # Save the uploaded file directly to the backend directory
        file_location = os.path.join(BACKEND_DIR, file.filename)
        with open(file_location, "wb+") as file_object:
            shutil.copyfileobj(file.file, file_object)
            
        return {"status": "success", "filename": file.filename}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ==========================================
# SURGICAL REGEN ENDPOINTS (LLaMA 3.1 8B)
# ==========================================


@app.post("/api/regen/bullet")
async def regen_bullet(request: RegenRequest):
    """Surgical Regen: Fast 8B call to tweak a single bullet point."""
    prompt = f"""
    [INST] Rewrite this single CV bullet point based on the user's instruction.
    CURRENT TEXT: {request.current_text}
    USER INSTRUCTION: {request.instruction}
    CONTEXT ROLE: {request.context}
    
    RULES:
    1. Preserve hard metrics ($, %, numbers).
    2. Keep it concise (max 20 words).
    3. Return ONLY a JSON object: {{"text": "new bullet text"}}
    [/INST]
    """
    try:
        response = client.chat.completions.create(
            model="llama-3.1-8b-instant", # Use 8B for lightning-fast edits
            messages=[{"role": "user", "content": prompt}],
            response_format={"type": "json_object"},
            temperature=0.3
        )
        return json.loads(response.choices[0].message.content)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/regen/about")
async def regen_about(request: RegenRequest):
    """Surgical Regen: Fast 8B call to tweak the executive summary/about section."""
    prompt = f"""
    [INST] Rewrite this professional executive summary based on the user's instruction.
    CURRENT SUMMARY: {request.current_text}
    USER INSTRUCTION: {request.instruction}
    CONTEXT ASPIRATIONAL TITLE: {request.context}
    
    RULES:
    1. Keep it highly professional, impactful, and tailored to the aspirational title.
    2. Do not use Markdown formatting (no asterisks, no bolding).
    3. Return ONLY a JSON object: {{"text": "new summary text"}}
    [/INST]
    """
    try:
        response = client.chat.completions.create(
            model="llama-3.1-8b-instant", 
            messages=[{"role": "user", "content": prompt}],
            response_format={"type": "json_object"},
            temperature=0.4
        )
        return json.loads(response.choices[0].message.content)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))