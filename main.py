import sys
import os
import subprocess
import json
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from ai_prompt import analyze_job_description, generate_tailored_cv
from ai_guardrail import filter_context, sanitize_llm_output

def run_pipeline():
    print("🚀 Starting Modular CV Tailoring Pipeline...\n")

    # 1. Load Data
    with open('Master_Profile.json', 'r', encoding='utf-8') as f:
        master_cv = json.load(f)

    jd_text = """
    Nous recherchons un Architecte Cloud Senior.
    Le candidat idéal maîtrisera AWS (EKS, EC2) et la conception de microservices.
    Compétences techniques clés: Python, AWS, Microservices. 
    """

    # 2. Extract JD Requirements
    print("🧠 Step 1: Analyzing Job Description...")
    jd_analysis = analyze_job_description(jd_text)
    
    # 3. Filter Context
    print("🛡️ Step 2: Filtering Master Profile...")
    filtered_cv_data = filter_context(master_cv, jd_analysis)

    # 4. Determine Routing
    lang = jd_analysis.get('language', 'en')
    selected_model = 'mistral' if lang == 'fr' else 'gemma4:e4b'

    # 5. Modular AI Generation
    print(f"✍️ Step 3: Rewriting CV using {selected_model.upper()}...")
    final_cv = generate_tailored_cv(filtered_cv_data, jd_analysis, selected_model)
    
    # Optional: run through guardrail
    if 'experiences' in final_cv:
        final_cv['experiences'] = sanitize_llm_output(final_cv['experiences'])

    # 6. Save data for Typst to read
    print("\n💾 Step 4: Saving tailored JSON for Rendering...")
    with open('tailored_cv.json', 'w', encoding='utf-8') as f:
        json.dump(final_cv, f, indent=2, ensure_ascii=False)

    # 7. Render PDF via Typst
    print("🖨️ Step 5: Compiling PDF with Typst...")
    try:
        # Calls the Typst CLI to render the PDF
        subprocess.run(["typst", "compile", "template.typ", "Tailored_CV.pdf"], check=True)
        print("✅ SUCCESS! 'Tailored_CV.pdf' has been generated.")
    except Exception as e:
        print(f"❌ Typst compilation failed: {e}. (Make sure Typst is installed and in your PATH!)")

if __name__ == "__main__":
    run_pipeline()