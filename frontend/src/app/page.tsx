"use client";

import ReviewEditor from '@/components/ReviewEditor';
import { useState, useEffect, useCallback } from 'react';
import { useCVStore } from '@/store/useCVStore';
import { taylorApi } from '@/lib/api';
import GenerationProgress from '@/components/GenerationProgress';
import { useRouter } from 'next/navigation';
// Added Loader icon for the compiling state
import { Loader2 } from 'lucide-react';

export default function Home() {
  const router = useRouter();
  const [jdText, setJdText] = useState('');
  const [error, setError] = useState<string | null>(null);
  
  // PDF Viewer State
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [isCompiling, setIsCompiling] = useState(false);
  
  // Pulled 'draft' and 'selectedTemplate' from the store
  const { phase, setPhase, setJDAnalysis, setGenerationProgress, setDraft, draft, selectedTemplate } = useCVStore();

  // The Bouncer: Redirect to onboarding if no profile exists
  useEffect(() => {
    taylorApi.getProfile()
      .then(profile => {
        if (!profile || !profile.master_experience || profile.master_experience.length === 0) {
          router.push('/onboarding');
        }
      })
      .catch(() => router.push('/onboarding'));
  }, [router]);

  const handleGenerate = async () => {
    if (!jdText.trim()) return;
    setError(null);

    try {
      setPhase('generating');
      setGenerationProgress('Analyzing role requirements...', 5);
      
      const analysisData = await taylorApi.analyzeJD(jdText);
      setJDAnalysis(analysisData);

      const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';
      const response = await fetch(`${API_URL}/api/generate/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jd_analysis: analysisData })
      });

      if (!response.body) throw new Error("No readable stream available.");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const dataStr = line.slice(6);
            try {
              const parsed = JSON.parse(dataStr);
              if (parsed.stage === 'complete') {
                setDraft(parsed.data);
                setPhase('review');
              } else if (parsed.stage === 'error') {
                throw new Error(parsed.message);
              } else {
                setGenerationProgress(parsed.message, parsed.progress);
              }
            } catch (e) { console.error("Error parsing SSE chunk:", e); }
          }
        }
      }
    } catch (err: any) {
      setError(err.message || "Failed to generate CV. Ensure FastAPI is running.");
      setPhase('input');
    }
  };

  // ==========================================
  // 🖨️ PDF COMPILATION LOGIC
  // ==========================================
  
  const handleCompile = useCallback(async () => {
    if (!draft) return;
    setIsCompiling(true);

    try {
      // Strip the .typ extension if it exists so the backend handles it cleanly
      const templateId = selectedTemplate.replace('.typ', '');
      
      // Call the API service you created
      const blob = await taylorApi.compilePDF(templateId, draft);

      // Clean up the old URL to prevent memory leaks in the browser
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);

      // Create a fresh URL for the iframe
      const newUrl = URL.createObjectURL(blob);
      setPdfUrl(newUrl);
    } catch (err) {
      console.error("Compilation failed:", err);
    } finally {
      setIsCompiling(false);
    }
  },[draft, selectedTemplate]); // dependencies

  // THE DEBOUNCE LOOP
  // This watches the 'draft' object. Every time you type a letter, this triggers.
  // It waits 1.5s before compiling. If you type again before 1.5s, it resets the timer.
  useEffect(() => {
    if (phase === 'review' && draft) {
      const timer = setTimeout(() => {
        handleCompile();
      }, 1500);
      
      // Cleanup function to clear the timer if draft changes again quickly
      return () => clearTimeout(timer);
    }
  },[draft, selectedTemplate, phase, handleCompile]);


  // --- VIEW: PHASE 'input' ---
  if (phase === 'input') {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-2xl w-full bg-white rounded-2xl shadow-sm p-8 border border-slate-200">
          <h1 className="text-3xl font-bold text-slate-900 mb-2">Taylor.</h1>
          <p className="text-slate-500 mb-6">Paste the Job Description to initialize functional translation.</p>
          <textarea
            className="w-full h-64 p-4 rounded-xl border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 transition-all resize-none text-slate-700 bg-slate-50"
            placeholder="e.g. We are looking for a Senior Product Designer..."
            value={jdText}
            onChange={(e) => setJdText(e.target.value)}
          />
          {error && <div className="mt-4 text-red-500 text-sm font-medium">{error}</div>}
          <button
            onClick={handleGenerate}
            disabled={!jdText.trim()}
            className="mt-6 w-full py-4 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Translate Profile
          </button>
        </div>
      </main>
    );
  }

  // --- VIEW: PHASE 'generating' ---
  if (phase === 'generating') {
    return (
      <main className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
        <GenerationProgress />
      </main>
    );
  }

 // --- VIEW: PHASE 'review' ---
  return (
    <main className="h-screen w-screen bg-slate-100 flex flex-col overflow-hidden">
      {/* Navigation Bar */}
      <nav className="h-16 border-b border-slate-200 bg-white flex items-center justify-between px-8 shrink-0">
        <div className="flex items-center space-x-4">
          <h1 className="text-xl font-bold tracking-tighter">Taylor.</h1>
          <span className="text-xs bg-blue-100 text-blue-600 px-2 py-0.5 rounded-full font-bold uppercase">Drafting</span>
        </div>
        <button 
          onClick={() => {
            if (pdfUrl) URL.revokeObjectURL(pdfUrl); // Cleanup
            setPhase('input');
          }}
          className="text-sm text-slate-400 hover:text-slate-600 transition-colors"
        >
          Discard & Restart
        </button>
      </nav>
      
      <div className="flex-1 flex overflow-hidden">
        {/* Left Pane: The Editor */}
        <div className="w-1/2 h-full overflow-y-auto border-r border-slate-200 bg-slate-50/50 relative">
          <div className="max-w-2xl mx-auto py-12 px-8">
            <ReviewEditor />
          </div>
        </div>
        
        {/* Right Pane: The Visual Preview */}
        <div className="w-1/2 h-full bg-slate-200 flex flex-col items-center justify-center relative p-8">
          
          {pdfUrl ? (
            <iframe 
              src={`${pdfUrl}#toolbar=0&navpanes=0`} 
              className="w-full h-full bg-white shadow-2xl rounded-sm border border-slate-200"
            />
          ) : (
            <div className="w-full h-full max-w-2xl bg-white shadow-2xl rounded-sm flex items-center justify-center border border-slate-200">
               <div className="flex flex-col items-center gap-4">
                 <Loader2 className="animate-spin text-slate-300" size={32} />
                 <p className="text-slate-400 font-medium">Initializing Typst Compiler...</p>
               </div>
            </div>
          )}

          {/* Floating 'Compiling' Indicator */}
          {isCompiling && pdfUrl && (
            <div className="absolute bottom-8 right-8 bg-slate-900 text-white px-4 py-2 rounded-full shadow-lg flex items-center gap-2 text-sm font-medium animate-pulse">
              <Loader2 className="animate-spin" size={16} />
              Rendering edits...
            </div>
          )}
          
        </div>
      </div>
    </main>
  );
}