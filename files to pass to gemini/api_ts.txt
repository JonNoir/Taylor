import axios from 'axios';

// Default to localhost:8000 where FastAPI runs
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';

export const apiClient = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

export const taylorApi = {
  // 1. Analyze JD (Fast REST call -> Llama 70B)
  analyzeJD: async (jdText: string) => {
    const response = await apiClient.post('/api/analyze', { jd_text: jdText });
    return response.data;
  },

  // 2. Generate CV (REST Fallback - though we will use SSE EventSource in the UI for streaming)
  generateCV: async (jdAnalysis: any) => {
    const response = await apiClient.post('/api/generate', { jd_analysis: jdAnalysis });
    return response.data;
  },

  // Inside taylorApi object:
  getProfile: async () => {
    const response = await apiClient.get('/api/profile');
    return response.data;
  },

  // Inside your taylorApi object, add:
  regenBullet: async (currentText: string, instruction: string, context: string) => {
    const response = await apiClient.post('/api/regen/bullet', {
      current_text: currentText,
      instruction: instruction,
      context: context
    });
    return response.data;
  },
  
  // 3. Compile PDF (FastAPI triggers Typst CLI)
  compilePDF: async (templateId: string, cvData: any) => {
    
    // --- SANITIZE THE PAYLOAD FOR TYPST ---
    // 1. Create a deep copy so we don't mutate the UI state
    const cleanDraft = JSON.parse(JSON.stringify(cvData));

    // 2. Clean Bullets (Remove UI backup strings)
    cleanDraft.experiences.forEach((exp: any) => {
      exp.tailored_bullets.forEach((b: any) => {
        delete b._original;
      });
    });

    // 3. Clean & Filter Skills (Remove disabled skills and flatten to strings)
    if (cleanDraft.skills) {
      cleanDraft.skills = cleanDraft.skills.map((cat: any) => ({
        category: cat.category,
        skills: cat.skills
          .filter((s: any) => s.isEnabled !== false) // Drop unchecked skills
          .map((s: any) => s.label || s)             // Convert back to pure strings
      }));
    }

    // Send the clean payload to the backend
    const response = await apiClient.post('/api/compile', { 
      template_id: templateId, 
      draft: cleanDraft 
    }, {
      responseType: 'blob' 
    });
    
    return response.data;
  }
};