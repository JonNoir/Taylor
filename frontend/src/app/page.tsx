"use client";

import ReviewEditor from '@/components/ReviewEditor';
import GenerationProgress from '@/components/GenerationProgress';
import { useState, useEffect, useCallback } from 'react';
import { useCVStore } from '@/store/useCVStore';
import { taylorApi } from '@/lib/api';
import { useRouter } from 'next/navigation';
import { 
  Loader2, Download, User, Briefcase, GraduationCap, Code, Heart, 
  LayoutTemplate, Target, Zap, FileText, CalendarClock, CircleCheck,
  RefreshCw, Trash2, History, BookmarkPlus, X, ChevronDown, ChevronUp
} from 'lucide-react';

export default function Home() {
  const router = useRouter();
  const [isMounted, setIsMounted] = useState(false); 
  const [error, setError] = useState<string | null>(null);
  
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const[isCompiling, setIsCompiling] = useState(false);
  const [templates, setTemplates] = useState<any[]>([]);
  const [leftWidth, setLeftWidth] = useState(50); 
  const[isDragging, setIsDragging] = useState(false);

  const { 
    phase, setPhase, setJDAnalysis, jdAnalysis, setGenerationProgress, setDraft, draft, 
    selectedTemplate, setTemplate,
    cvMode, setCVMode, isJDSidebarOpen, toggleJDSidebar,
    isTemplateBandOpen, toggleTemplateBand,
    activeSection, setActiveSection, rawJdText, setRawJdText, masterProfile, setMasterProfile,
    savedApplications, saveApplication, loadApplication, deleteApplication
  } = useCVStore();

  useEffect(() => setIsMounted(true),[]);

  useEffect(() => {
    taylorApi.getProfile()
      .then(p => p?.master_experience?.length ? setMasterProfile(p) : router.push('/onboarding'))
      .catch(() => router.push('/onboarding'));
    taylorApi.getTemplates().then(setTemplates).catch(console.error);
  }, [router, setMasterProfile]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging) return;
      const newWidth = ((e.clientX - 64) / (window.innerWidth - 64)) * 100;
      if (newWidth > 20 && newWidth < 80) setLeftWidth(newWidth);
    };
    const handleMouseUp = () => setIsDragging(false);
    
    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    } else {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging]);

  const handleCompile = useCallback(async () => {
    if (!draft) return;
    setIsCompiling(true);
    try {
      const templateId = selectedTemplate.replace('.typ', '');
      const blob = await taylorApi.compilePDF(templateId, draft);
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      setPdfUrl(URL.createObjectURL(blob));
    } catch (err) { console.error(err); } 
    finally { setIsCompiling(false); }
  }, [draft, selectedTemplate]); 

  useEffect(() => {
    if (phase === 'review' && draft) {
      const timer = setTimeout(() => handleCompile(), 1500);
      return () => clearTimeout(timer);
    }
  },[draft, selectedTemplate, phase, handleCompile]);

  const handleGenerate = async () => {
    if (!rawJdText.trim()) return;
    setError(null);
    try {
      setPhase('generating'); setCVMode('tailored'); setGenerationProgress('Analyzing...', 5);
      const analysisData = await taylorApi.analyzeJD(rawJdText);
      setJDAnalysis(analysisData);
      const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';
      const response = await fetch(`${API_URL}/api/generate/stream`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jd_analysis: analysisData })
      });
      if (!response.body) throw new Error("No stream");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n\n'); buffer = lines.pop() || '';
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const parsed = JSON.parse(line.slice(6));
            if (parsed.stage === 'complete') { setDraft(parsed.data); setActiveSection('about'); setPhase('review'); }
            else if (parsed.stage === 'error') throw new Error(parsed.message);
            else setGenerationProgress(parsed.message, parsed.progress);
          }
        }
      }
    } catch (err: any) { setError(err.message); setPhase('review'); }
  };

  const handleDownload = () => {
    if (!pdfUrl) return;
    const a = document.createElement('a'); a.href = pdfUrl;
    a.download = `Taylor_CV_${new Date().getFullYear()}.pdf`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
  };

  const handleSaveToHistory = () => {
    const company = window.prompt("What company is this application for?", "e.g., Google");
    if (company) saveApplication(company);
  };

  if (!isMounted) return null;

  return (
    <main className="h-screen w-screen bg-white flex overflow-hidden text-black font-sans selection:bg-orange-500 selection:text-white">
      
      {/* 1. THE FLUSH BLACK TASKBAR */}
      <nav className="w-16 bg-black flex flex-col items-center py-6 shrink-0 z-30 justify-between">
        <div className="flex flex-col items-center gap-8 w-full">
          <div className="text-white font-black text-xl tracking-tighter rotate-90 mb-6">TAYLOR.</div>
          {[
            { id: 'about', icon: User },
            { id: 'exp', icon: Briefcase },
            { id: 'edu', icon: GraduationCap },
            { id: 'skills', icon: Code },
            { id: 'hobbies', icon: Heart },
          ].map(item => (
            <button 
              key={item.id} 
              onClick={() => setActiveSection(item.id)}
              className={`relative flex items-center justify-center w-full py-4 transition-colors ${activeSection === item.id ? 'text-orange-500' : 'text-zinc-600 hover:text-white'}`}
            >
              {activeSection === item.id && <div className="absolute left-0 top-0 bottom-0 w-1 bg-orange-500" />}
              <item.icon size={22} strokeWidth={activeSection === item.id ? 2.5 : 1.5} />
            </button>
          ))}
        </div>
      </nav>

      {/* 2. THE EDITOR PANEL */}
      <div style={{ width: `calc(${leftWidth}% - 64px)` }} className="h-full flex flex-col relative shrink-0 border-r border-gray-200">
        
        {/* EDITORIAL TOP NAV */}
        <header className="h-16 flex items-center justify-between px-8 border-b border-black shrink-0 bg-white z-10">
          <div className="flex gap-8 h-full">
            {[
              { id: 'original', label: 'Source Profile' },
              { id: 'tailored', label: 'Tailored Draft' },
              { id: 'history', label: 'History' }
            ].map(tab => (
              <button 
                key={tab.id}
                onClick={() => setCVMode(tab.id as any)} 
                className={`h-full flex items-center text-xs font-bold uppercase tracking-[0.15em] transition-colors border-b-2 ${cvMode === tab.id ? 'border-black text-black' : 'border-transparent text-gray-400 hover:text-black'}`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-4">
            {draft && (
              <button onClick={handleSaveToHistory} className="text-xs font-bold uppercase tracking-widest text-black hover:text-orange-500 transition-colors">
                Save
              </button>
            )}
            <button onClick={() => { if (pdfUrl) URL.revokeObjectURL(pdfUrl); setDraft(null); setJDAnalysis(null); setRawJdText(''); setCVMode('original'); }} disabled={phase === 'generating'} className="text-xs font-bold uppercase tracking-widest text-gray-400 hover:text-red-600 transition-colors disabled:opacity-50">
              Clear
            </button>
            <button onClick={toggleJDSidebar} className={`ml-4 border border-black px-4 py-2 text-xs font-bold uppercase tracking-widest transition-colors rounded-none ${isJDSidebarOpen ? 'bg-black text-white' : 'bg-white text-black hover:bg-orange-500 hover:text-white hover:border-orange-500'}`}>
              JD Context
            </button>
          </div>
        </header>

        {/* EDITOR SCROLL AREA */}
        <div className="flex-1 overflow-y-auto bg-white scroll-smooth relative pb-32">
          {phase === 'generating' ? (
             <div className="flex h-full items-center justify-center"><GenerationProgress /></div>
          ) : cvMode === 'tailored' ? (
             draft ? <ReviewEditor /> : <div className="text-center py-32 font-bold uppercase tracking-widest text-gray-300">No Draft Generated</div>
          ) : (
             <div className="text-center py-32 font-bold uppercase tracking-widest text-gray-300">Mode active</div>
          )}
        </div>

        {/* FLOATING PANEL: TARGET CONTEXT */}
        {isJDSidebarOpen && (
          <div className="absolute top-20 right-8 w-[400px] bg-white border-2 border-black z-50 flex flex-col max-h-[calc(100vh-10rem)] shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] rounded-none animate-in fade-in zoom-in-95">
            <div className="h-12 border-b-2 border-black flex items-center justify-between px-6 shrink-0 bg-black text-white">
              <span className="text-xs font-bold uppercase tracking-widest">Target Context</span>
              <button onClick={toggleJDSidebar} className="hover:text-orange-500 transition-colors"><X size={16}/></button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <textarea
                className="w-full h-40 p-4 text-xs bg-white border border-gray-300 focus:border-black outline-none resize-none text-black font-mono transition-colors rounded-none placeholder:text-gray-300"
                placeholder="PASTE TARGET JOB DESCRIPTION..."
                value={rawJdText} onChange={(e) => setRawJdText(e.target.value)} disabled={phase === 'generating'}
              />
              <button onClick={handleGenerate} disabled={!rawJdText.trim() || phase === 'generating'} className="w-full py-4 bg-black hover:bg-orange-500 text-white text-xs font-bold uppercase tracking-widest transition-colors rounded-none disabled:opacity-50 flex items-center justify-center gap-2">
                {phase === 'generating' ? <Loader2 size={14} className="animate-spin" /> : <Zap size={14} />}
                {draft ? 'Update & Regenerate' : 'Generate Draft'}
              </button>

              {jdAnalysis && (
                <div className="pt-6 border-t border-gray-200 space-y-6">
                  <div>
                    <h3 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">Role Target</h3>
                    <div className="text-base font-bold text-black">{jdAnalysis.aspirational_title}</div>
                    <div className="text-xs text-gray-500 mt-1 uppercase tracking-widest">{jdAnalysis.domain}</div>
                  </div>
                  <div>
                    <h3 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-3">Intent Stack</h3>
                    <div className="flex flex-wrap gap-2">
                      {jdAnalysis.intent_stack?.map((intent: string) => (
                        <span key={intent} className="px-2 py-1 border border-black text-black text-[10px] font-bold uppercase rounded-none">{intent}</span>
                      ))}
                    </div>
                  </div>
                  <div>
                    <h3 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-3">Keywords</h3>
                    <div className="flex flex-wrap gap-2">
                      {jdAnalysis.keywords?.slice(0, 10).map((kw: string) => (
                        <span key={kw} className="px-2 py-1 bg-gray-100 text-gray-600 text-[10px] uppercase font-bold rounded-none">{kw}</span>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 3. FLUSH SPLITTER */}
      <div 
        className="w-[1px] bg-transparent z-40 cursor-col-resize relative flex justify-center group" 
        onMouseDown={() => setIsDragging(true)}
      >
        <div className="absolute inset-y-0 -left-2 w-5 bg-transparent" />
        <div className="w-[1px] h-full bg-gray-200 group-hover:bg-orange-500 transition-colors" />
      </div>

      {/* 4. EDGE-TO-EDGE PDF VIEWER */}
      <div style={{ width: `${100 - leftWidth}%` }} className="h-full flex flex-col bg-gray-100 relative shrink-0">
        
        {isDragging && <div className="absolute inset-0 z-50 bg-transparent" />}

        <div className="absolute top-4 right-4 z-40">
          <button onClick={handleDownload} disabled={!pdfUrl || isCompiling || phase === 'generating'} className="bg-black hover:bg-orange-500 text-white text-xs font-bold uppercase tracking-widest px-6 py-3 transition-colors disabled:opacity-50 rounded-none flex items-center gap-2 shadow-2xl">
            <Download size={14} /> Export PDF
          </button>
        </div>

        <div className="flex-1 w-full h-full">
          {!draft ? (
            <div className="flex flex-col items-center justify-center h-full text-gray-300">
              <FileText size={48} className="mb-4" strokeWidth={1} />
              <p className="font-bold text-sm uppercase tracking-widest">Awaiting Generation</p>
            </div>
          ) : pdfUrl ? (
            <iframe src={`${pdfUrl}#toolbar=0&navpanes=0&view=FitH`} className="w-full h-full border-none" /> 
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-gray-400">
              <Loader2 className="animate-spin mb-4" size={32} />
              <p className="font-bold text-xs uppercase tracking-widest">Compiling</p>
            </div>
          )}
          
          {isCompiling && pdfUrl && (
            <div className="absolute bottom-4 right-4 bg-orange-500 text-white px-4 py-2 rounded-none flex items-center gap-2 text-xs font-bold uppercase tracking-widest animate-pulse z-10">
              <Loader2 className="animate-spin" size={14} /> Rendering
            </div>
          )}
        </div>
        
        {/* FLOATING TEMPLATE PICKER */}
        <div className="absolute bottom-6 left-6 z-40 flex flex-col items-start">
          {isTemplateBandOpen && (
            <div className="bg-white border-2 border-black p-4 mb-3 flex gap-3 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] rounded-none animate-in fade-in slide-in-from-bottom-2">
              {templates.map(tmpl => (
                <button 
                  key={tmpl.id} onClick={() => setTemplate(tmpl.id)} 
                  className={`w-24 h-24 border flex flex-col items-center justify-center transition-all rounded-none ${selectedTemplate === tmpl.id ? 'border-black bg-black text-white' : 'border-gray-200 bg-white hover:border-black text-gray-600'}`}
                >
                  <LayoutTemplate size={20} className="mb-3 opacity-80" strokeWidth={1.5} />
                  <span className="text-[9px] font-bold text-center leading-tight uppercase tracking-widest px-1">{tmpl.display_name}</span>
                </button>
              ))}
            </div>
          )}
          <button 
            onClick={toggleTemplateBand} 
            className="bg-white border-2 border-black text-black px-6 py-3 rounded-none flex items-center gap-2 hover:bg-orange-500 hover:text-white hover:border-orange-500 transition-colors text-xs font-bold uppercase tracking-widest shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]"
          >
            <LayoutTemplate size={14}/> Templates {isTemplateBandOpen ? <ChevronDown size={14}/> : <ChevronUp size={14}/>}
          </button>
        </div>
      </div>
    </main>
  );
}