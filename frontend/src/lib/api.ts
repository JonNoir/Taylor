import axios from 'axios';
import { prepareCompilePayload } from '@/lib/compileTransform';
import { TailoredCV } from '@/lib/types';

// Default to localhost:8000 where FastAPI runs
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';

export const apiClient = axios.create({
  baseURL: API_URL,
});

export const taylorApi = {
  // 1. Analyze JD (Fast REST call -> Llama 70B)
  analyzeJD: async (jdText: string) => {
    const response = await apiClient.post('/api/analyze', { jd_text: jdText });
    return response.data;
  },

  // --- MASTER PROFILE ---
  saveProfile: async (profileData: any) => {
    const response = await apiClient.post('/api/profile/save', profileData);
    return response.data;
  },
  
  // 2. Generate CV
  generateCV: async (jdAnalysis: any) => {
    const response = await apiClient.post('/api/generate', { jd_analysis: jdAnalysis });
    return response.data;
  },

  // Fetch PDf Template  for band
  getTemplates: async () => {
    const response = await apiClient.get('/api/templates');
    return response.data;
  },

  getProfile: async () => {
    const response = await apiClient.get('/api/profile');
    return response.data;
  },

  // --- REGEN ENDPOINTS ---
  regenBullet: async (currentText: string, instruction: string, context: string) => {
    const response = await apiClient.post('/api/regen/bullet', {
      current_text: currentText,
      instruction: instruction,
      context: context
    });
    return response.data;
  },

  regenAbout: async (currentText: string, instruction: string, context: string) => {
    const response = await apiClient.post('/api/regen/about', {
      current_text: currentText,
      instruction: instruction,
      context: context
    });
    return response.data;
  },
  
  uploadPicture: async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await apiClient.post('/api/upload/picture', formData);
    return response.data;
  },
  
  // 3. Compile PDF
  compilePDF: async (templateId: string, cvData: TailoredCV) => {
    
    // --- SANITIZE THE PAYLOAD FOR TYPST ---
    // We use the new hardened compileTransform bridge to strip ALL UI state
    // (visible flags, stable IDs, etc.) before sending it to the backend.
    const cleanDraft = prepareCompilePayload(cvData);

    // Send the strictly formatted payload to the backend
    const response = await apiClient.post('/api/compile', { 
      template_id: templateId, 
      draft: cleanDraft 
    }, {
      responseType: 'blob' 
    });
    
    return response.data;
  }
};