"use client";

import ReviewEditor from '@/components/ReviewEditor';
import GenerationProgress from '@/components/GenerationProgress';
import { useState, useEffect, useCallback } from 'react';
import { useCVStore } from '@/store/useCVStore';
import { taylorApi } from '@/lib/api';
import { useRouter } from 'next/navigation';
import { TailoredCV } from '@/lib/types';
import { prepareCompilePayload } from '@/lib/compileTransform'; // <-- ADDED IMPORT
import { 
  Loader2, Download, User, Briefcase, GraduationCap, Code, Heart, 
  LayoutTemplate, Target, Zap, FileText, CalendarClock, CircleCheck,
  RefreshCw, Trash2, History, BookmarkPlus, X, ChevronDown, ChevronUp
} from 'lucide-react';

export default function Home() {
  const router = useRouter();
  const[isMounted, setIsMounted] = useState(false); 
  const [error, setError] = useState<string | null>(null);
  
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const[isCompiling, setIsCompiling] = useState(false);
  const[templates, setTemplates] = useState<any[]>([]);
  const [leftWidth, setLeftWidth] = useState(50); 
  const[isDragging, setIsDragging] = useState(false);

  const { 
    phase, setPhase, setJDAnalysis, jdAnalysis, setGenerationProgress, setDraft, draft, 
    selectedTemplate, setTemplate,
    cvMode, setCVMode, isJDSidebarOpen, toggleJDSidebar,
    isTemplateBandOpen, toggleTemplateBand,
    activeSection, setActiveSection, rawJdText, setRawJdText, masterProfile, setMasterProfile, updateMasterProfile, isMasterDirty, setMasterDirty,
    savedApplications, saveApplication, loadApplication, deleteApplication, 
  } = useCVStore();

  const sanitizeFilename = (value: string) => value.replace(/[^a-zA-Z0-9_\-]/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '');

  const buildDraftFromMaster = (profile: any): TailoredCV => {
    const personal = profile.personal_info || profile.profile || {};
    return {
      header: {
        id: 'header',
        visible: true,
        aspirational_title: personal.summary || personal.headline || '',
        name: personal.name || '',
        picture: personal.picture || 'profile.jpg',
      },
      about: {
        id: 'about',
        visible: true,
        canRegen: true,
        summary: personal.summary || '',
      },
      contact: {
        id: 'contact',
        visible: true,
        email: personal.contact?.email || '',
        phone: personal.contact?.phone || '',
        linkedin: personal.contact?.linkedin || '',
        github: personal.contact?.github || '',
      },
      experiences: (profile.master_experience ||[]).map((exp: any, idx: number) => ({
        id: exp.id || `exp_${idx}`,
        visible: true,
        company: exp.company || '',
        role: exp.role || '',
        dates: exp.dates || '',
        tailored_bullets: (exp.bullet_points_raw || exp.tailored_bullets ||[]).map((text: string, j: number) => ({
          id: `b_${idx}_${j}`,
          visible: true,
          text: text || '',
          intent: 'general',
          _original: text || '',
          canRegen: true,
        })),
      })),
      skills: (profile.master_skills ||[]).map((cat: any, idx: number) => ({
        id: `cat_${idx}`,
        visible: true,
        category: cat.category || '',
        skills: (cat.skills ||[]).map((skill: any, j: number) => ({
          id: `skill_${idx}_${j}`,
          visible: true,
          label: typeof skill === 'string' ? skill : skill?.label || '',
        })),
      })),
      education: (personal.education ||[]).map((edu: any, idx: number) => ({
        id: `edu_${idx}`,
        visible: true,
        school: edu.School || edu.school || '',
        major: edu.Major || edu.major || '',
        dates: edu.dates || '',
      })),
      hobbies: {
        id: 'hobbies',
        visible: true,
        hobbies:[],
      },
    };
  };

  useEffect(() => setIsMounted(true),[]);

  useEffect(() => {
    taylorApi.getProfile()
      .then(p => {
        if (p?.master_experience?.length) {
          setMasterProfile(p);
          if (!draft) {
            setDraft(buildDraftFromMaster(p));
          }
        } else {
          router.push('/onboarding');
        }
      })
      .catch(() => router.push('/onboarding'));
    taylorApi.getTemplates().then(setTemplates).catch(console.error);
  },[router, setMasterProfile, setDraft, draft]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging) return;
      const newWidth = ((e.clientX - 64) / (window.innerWidth - 64)) * 100;
      // Clamp bounds to a 60/40 maximum ratio
      if (newWidth >= 40 && newWidth <= 60) setLeftWidth(newWidth);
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
      
      // CRITICAL FIX: Transform frontend UI schema to valid Typst shape 
      const blob = await taylorApi.compilePDF(templateId, draft);
      
        setPdfUrl((prevUrl) => {
        if (prevUrl) URL.revokeObjectURL(prevUrl);
        return URL.createObjectURL(blob);
      });
    } catch (err) { 
      console.error(err); 
    } 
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
    const name = draft?.header.name || masterProfile?.personal_info?.name || 'Taylor';
    const title = draft?.header.aspirational_title || masterProfile?.personal_info?.summary || 'CV';
    const filename = `${sanitizeFilename(name)}_${sanitizeFilename(title)}_${new Date().getFullYear()}.pdf`;
    const a = document.createElement('a'); a.href = pdfUrl;
    a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
  };

  const handleSaveMaster = async () => {
    if (!masterProfile) return;
    try {
      await taylorApi.saveProfile(masterProfile);
      setMasterDirty(false);
    } catch (err) {
      console.error("Failed to save master profile", err);
    }
  };

  const handleSaveToHistory = () => {
    const company = window.prompt("What company is this application for?", "e.g., Google");
    if (company) saveApplication(company);
  };

  const renderSourceProfile = () => {
    if (!masterProfile) return <div className="text-center py-32 font-black uppercase tracking-widest text-gray-300">Loading source profile...</div>;

    const personal = masterProfile.personal_info || masterProfile.profile || {};
    const experiences = masterProfile.master_experience || [];
    const skills = masterProfile.master_skills ||[];
    const education = personal.education ||[];

    const ensureContact = (p: any) => {
      if (!p.personal_info) p.personal_info = {};
      if (!p.personal_info.contact) p.personal_info.contact = {};
      return p.personal_info.contact;
    };

    return (
      <div className="p-12 space-y-10 animate-in fade-in duration-500">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
          <div className="space-y-6">
            <input 
              className="w-full text-4xl font-black bg-transparent border-b-2 border-transparent hover:border-gray-200 focus:border-black outline-none transition-colors pb-1 text-black placeholder:text-gray-200"
              value={personal.name || ''} 
              onChange={e => updateMasterProfile(p => { if(!p.personal_info) p.personal_info={}; p.personal_info.name = e.target.value; })}
              placeholder="Full Name"
            />
            <p className="text-sm uppercase tracking-[0.25em] font-black text-gray-500">Source Profile</p>
            <div className="space-y-4 text-sm text-gray-700">
              <textarea 
                className="w-full text-sm text-gray-700 bg-transparent border-b-2 border-transparent hover:border-gray-200 focus:border-black outline-none min-h-[100px] resize-none transition-colors placeholder:text-gray-200"
                value={personal.summary || ''}
                onChange={e => updateMasterProfile(p => { if(!p.personal_info) p.personal_info={}; p.personal_info.summary = e.target.value; })}
                placeholder="Professional Summary"
              />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 pt-2">
                <div><strong className="block text-[10px] uppercase tracking-widest text-gray-400 mb-1">Email</strong> <input className="w-full bg-transparent border-b border-transparent hover:border-gray-200 focus:border-black outline-none transition-colors text-black" value={personal.contact?.email || ''} onChange={e => updateMasterProfile(p => { ensureContact(p).email = e.target.value; })} /></div>
                <div><strong className="block text-[10px] uppercase tracking-widest text-gray-400 mb-1">Phone</strong> <input className="w-full bg-transparent border-b border-transparent hover:border-gray-200 focus:border-black outline-none transition-colors text-black" value={personal.contact?.phone || ''} onChange={e => updateMasterProfile(p => { ensureContact(p).phone = e.target.value; })} /></div>
                <div><strong className="block text-[10px] uppercase tracking-widest text-gray-400 mb-1">LinkedIn</strong> <input className="w-full bg-transparent border-b border-transparent hover:border-gray-200 focus:border-black outline-none transition-colors text-black" value={personal.contact?.linkedin || ''} onChange={e => updateMasterProfile(p => { ensureContact(p).linkedin = e.target.value; })} /></div>
                <div><strong className="block text-[10px] uppercase tracking-widest text-gray-400 mb-1">GitHub</strong> <input className="w-full bg-transparent border-b border-transparent hover:border-gray-200 focus:border-black outline-none transition-colors text-black" value={personal.contact?.github || ''} onChange={e => updateMasterProfile(p => { ensureContact(p).github = e.target.value; })} /></div>
              </div>
            </div>
          </div>
          
          <div className="space-y-6">
            <div>
              <h3 className="text-lg font-black uppercase tracking-[0.15em] text-gray-600">Skills</h3>
              <div className="grid gap-4 mt-4">
                {skills.map((cat: any, idx: number) => (
                  <div key={idx} className="border border-gray-200 p-4 rounded-none group">
                    <input 
                      className="w-full text-xs uppercase tracking-[0.2em] font-black text-gray-500 bg-transparent border-b border-transparent hover:border-gray-200 focus:border-black outline-none transition-colors mb-3"
                      value={cat.category || ''}
                      onChange={e => updateMasterProfile(p => p.master_skills[idx].category = e.target.value)}
                      placeholder="Category Name"
                    />
                    <div className="flex flex-wrap gap-2">
                      {(cat.skills ||[]).map((skill: string, sIdx: number) => (
                        <input 
                          key={sIdx}
                          className="inline-block text-[11px] uppercase tracking-[0.18em] text-gray-700 bg-gray-50 border border-gray-100 hover:border-gray-300 focus:border-black outline-none px-2 py-1 min-w-[80px]"
                          value={skill}
                          onChange={e => updateMasterProfile(p => p.master_skills[idx].skills[sIdx] = e.target.value)}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-10">
          <div>
            <h3 className="text-xl font-black uppercase tracking-[0.15em] text-gray-900 mb-6">Experience</h3>
            <div className="space-y-6">
              {experiences.map((exp: any, idx: number) => (
                <div key={exp.id || idx} className="border border-gray-200 p-6 rounded-none">
                  <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-4 mb-4">
                    <div className="flex-1 w-full">
                      <input className="w-full text-lg font-black bg-transparent border-b border-transparent hover:border-gray-200 focus:border-black outline-none transition-colors text-black" value={exp.company || ''} onChange={e => updateMasterProfile(p => p.master_experience[idx].company = e.target.value)} placeholder="Company" />
                      <input className="w-full text-sm text-gray-500 bg-transparent border-b border-transparent hover:border-gray-200 focus:border-black outline-none transition-colors mt-1" value={exp.role || ''} onChange={e => updateMasterProfile(p => p.master_experience[idx].role = e.target.value)} placeholder="Role" />
                    </div>
                    <div className="w-32 shrink-0">
                      <input className="w-full text-right text-sm uppercase tracking-[0.15em] text-gray-400 bg-transparent border-b border-transparent hover:border-gray-200 focus:border-black outline-none transition-colors" value={exp.dates || ''} onChange={e => updateMasterProfile(p => p.master_experience[idx].dates = e.target.value)} placeholder="Dates" />
                    </div>
                  </div>
                  <ul className="list-disc list-outside ml-4 text-sm text-gray-700 space-y-3">
                    {(exp.bullet_points_raw ||[]).map((bullet: string, bIdx: number) => (
                      <li key={bIdx}>
                        <textarea 
                          className="w-full bg-transparent border-b border-transparent hover:border-gray-200 focus:border-black outline-none resize-none transition-colors text-black"
                          value={bullet}
                          onChange={e => updateMasterProfile(p => p.master_experience[idx].bullet_points_raw[bIdx] = e.target.value)}
                          onInput={(e) => { e.currentTarget.style.height = 'auto'; e.currentTarget.style.height = `${e.currentTarget.scrollHeight}px`; }}
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          {education.length > 0 && (
            <div>
              <h3 className="text-xl font-black uppercase tracking-[0.15em] text-gray-900 mb-6">Education</h3>
              <div className="grid gap-4">
                {education.map((edu: any, idx: number) => (
                  <div key={idx} className="border border-gray-200 p-4 rounded-none flex flex-col gap-2">
                    <input className="w-full font-black bg-transparent border-b border-transparent hover:border-gray-200 focus:border-black outline-none transition-colors text-black" value={edu.School || edu.school || ''} onChange={e => updateMasterProfile(p => { p.personal_info.education[idx].School = e.target.value; })} placeholder="Institution" />
                    <input className="w-full text-sm text-gray-600 bg-transparent border-b border-transparent hover:border-gray-200 focus:border-black outline-none transition-colors" value={edu.Major || edu.major || ''} onChange={e => updateMasterProfile(p => { p.personal_info.education[idx].Major = e.target.value; })} placeholder="Major / Degree" />
                    <input className="w-full text-xs uppercase tracking-[0.15em] text-gray-400 bg-transparent border-b border-transparent hover:border-gray-200 focus:border-black outline-none transition-colors" value={edu.dates || ''} onChange={e => updateMasterProfile(p => { p.personal_info.education[idx].dates = e.target.value; })} placeholder="Dates" />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderHistoryPanel = () => {
    if (savedApplications.length === 0) {
      return <div className="text-center py-32 font-black uppercase tracking-widest text-gray-300">No saved history yet.</div>;
    }

    return (
      <div className="p-12 space-y-6">
        {savedApplications.map((app) => (
          <div key={app.id} className="border border-gray-200 p-6 rounded-none flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
              <div>
                <div className="text-lg font-black">{app.company}</div>
                <div className="text-sm text-gray-500">{app.role} • {new Date(app.date).toLocaleDateString()}</div>
              </div>
              <div className="flex gap-3">
                <button onClick={() => loadApplication(app.id)} className="px-4 py-2 bg-black text-white text-[10px] font-black uppercase tracking-[0.15em] rounded-none">Load</button>
                <button onClick={() => deleteApplication(app.id)} className="px-4 py-2 border border-black text-black text-[10px] font-black uppercase tracking-[0.15em] rounded-none">Delete</button>
              </div>
            </div>
            <div className="text-sm text-gray-600">{app.rawJdText ? `JD: ${app.rawJdText.slice(0, 120)}${app.rawJdText.length > 120 ? '...' : ''}` : 'No JD attached'}</div>
          </div>
        ))}
      </div>
    );
  };

  if (!isMounted) return null;

  return (
    <main className="h-screen w-screen bg-white flex overflow-hidden text-black font-sans selection:bg-orange-500 selection:text-white">
      
      {/* 1. THE FLUSH BLACK TASKBAR */}
      <nav className="w-16 bg-black flex flex-col items-center pt-4 pb-0 shrink-0 z-30">
        <div className="text-white font-black text-xl tracking-tighter mt-2" style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>TAYLOR.</div>
        {/* Icons centered perfectly in the remaining space */}
        <div className="flex-1 flex flex-col items-center justify-center gap-8 w-full">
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
      <div style={{ width: `calc(${leftWidth}% - 64px)` }} className="h-full flex flex-col relative shrink-0 border-r-2 border-gray-100">
        
        {/* EDITORIAL TOP NAV */}
        <header className="h-20 flex items-end justify-between px-12 border-b-2 border-gray-100 shrink-0 bg-white z-10 relative">
          <div className="flex gap-10 h-full items-end">
            {[
              { id: 'original', label: 'Source Profile' },
              { id: 'tailored', label: 'Tailored Draft' },
              { id: 'history', label: 'History' }
            ].map(tab => (
              <button 
                key={tab.id}
                onClick={() => setCVMode(tab.id as any)} 
                className={`relative pb-6 text-[11px] font-black uppercase tracking-[0.15em] transition-colors ${cvMode === tab.id ? 'text-black' : 'text-gray-400 hover:text-black'}`}
              >
                {tab.label}
                {cvMode === tab.id && (
                  <span className="absolute -bottom-[2px] left-0 w-full h-[5px] bg-black z-20" />
                )}
              </button>
            ))}
          </div>

        <div className="flex items-center gap-6 pb-6">
            {cvMode === 'original' && isMasterDirty && (
              <button onClick={handleSaveMaster} className="text-[11px] font-black uppercase tracking-widest text-orange-500 hover:text-black transition-colors animate-pulse">
                Save Source
              </button>
            )}
            {draft && cvMode === 'tailored' && (
              <button onClick={handleSaveToHistory} className="text-[11px] font-black uppercase tracking-widest text-black hover:text-orange-500 transition-colors">
                Save Draft
              </button>
            )}
            <button onClick={() => { if (pdfUrl) URL.revokeObjectURL(pdfUrl); setDraft(null); setJDAnalysis(null); setRawJdText(''); setCVMode('original'); }} disabled={phase === 'generating'} className="text-[11px] font-black uppercase tracking-widest text-gray-400 hover:text-red-600 transition-colors disabled:opacity-50">
              Clear
            </button>
          </div>
        </header>

        {/* EDITOR SCROLL AREA with Brutalist Scrollbar */}
        <div className="flex-1 overflow-y-auto bg-white scroll-smooth relative [&::-webkit-scrollbar]:w-2[&::-webkit-scrollbar-track]:bg-gray-100 [&::-webkit-scrollbar-thumb]:bg-black[&::-webkit-scrollbar-thumb]:rounded-none">
          {phase === 'generating' ? (
             <div className="flex h-full items-center justify-center"><GenerationProgress /></div>
          ) : cvMode === 'tailored' ? (
             draft ? <ReviewEditor /> : <div className="text-center py-32 font-black uppercase tracking-widest text-gray-300">No Draft Generated</div>
          ) : cvMode === 'original' ? (
             renderSourceProfile()
          ) : (
             renderHistoryPanel()
          )}
        </div>

        {/* FLOATING ASYMMETRICAL JD CONTEXT */}
        <div className="absolute bottom-6 right-6 z-40 flex flex-col items-end">
          {isJDSidebarOpen && (
            <div className="bg-white border-4 border-black w-[400px] flex flex-col max-h-[calc(100vh-12rem)] shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] rounded-none animate-in fade-in slide-in-from-bottom-2 mb-3">
              <div className="h-12 border-b-4 border-black flex items-center justify-between px-6 shrink-0 bg-black text-white">
                <span className="text-[11px] font-black uppercase tracking-[0.15em]">Target Context</span>
                <button onClick={toggleJDSidebar} className="hover:text-orange-500 transition-colors"><X size={16}/></button>
              </div>
              <div className="flex-1 overflow-y-auto p-6 space-y-6 [&::-webkit-scrollbar]:w-2[&::-webkit-scrollbar-track]:bg-gray-100[&::-webkit-scrollbar-thumb]:bg-black [&::-webkit-scrollbar-thumb]:rounded-none">
                <textarea
                  className="w-full h-40 p-4 text-xs bg-gray-50 border-2 border-gray-200 focus:border-black outline-none resize-none text-black font-mono transition-colors rounded-none placeholder:text-gray-300"
                  placeholder="PASTE TARGET JOB DESCRIPTION..."
                  value={rawJdText} onChange={(e) => setRawJdText(e.target.value)} disabled={phase === 'generating'}
                />
                <button onClick={handleGenerate} disabled={!rawJdText.trim() || phase === 'generating'} className="w-full py-4 bg-black hover:bg-orange-500 text-white text-[11px] font-black uppercase tracking-[0.15em] transition-colors rounded-none disabled:opacity-50 flex items-center justify-center gap-2">
                  {phase === 'generating' ? <Loader2 size={14} className="animate-spin" /> : <Zap size={14} />}
                  {draft ? 'Update & Regenerate' : 'Generate Draft'}
                </button>

                {jdAnalysis && (
                  <div className="pt-6 border-t-2 border-gray-100 space-y-6">
                    <div>
                      <h3 className="text-[10px] font-black text-gray-400 uppercase tracking-[0.15em] mb-2">Role Target</h3>
                      <div className="text-lg font-black text-black">{jdAnalysis.aspirational_title}</div>
                      <div className="text-xs font-bold text-gray-500 mt-1 uppercase tracking-widest">{jdAnalysis.domain}</div>
                    </div>
                    <div>
                      <h3 className="text-[10px] font-black text-gray-400 uppercase tracking-[0.15em] mb-3">Intent Stack</h3>
                      <div className="flex flex-wrap gap-2">
                        {jdAnalysis.intent_stack?.map((intent: string) => (
                          <span key={intent} className="px-3 py-1.5 border-2 border-black text-black text-[10px] font-black uppercase tracking-widest rounded-none">{intent}</span>
                        ))}
                      </div>
                    </div>
                    <div>
                      <h3 className="text-[10px] font-black text-gray-400 uppercase tracking-[0.15em] mb-3">Keywords</h3>
                      <div className="flex flex-wrap gap-2">
                        {jdAnalysis.keywords?.slice(0, 10).map((kw: string) => (
                          <span key={kw} className="px-3 py-1.5 bg-gray-100 text-gray-600 text-[10px] uppercase font-bold tracking-widest rounded-none">{kw}</span>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
          <button onClick={toggleJDSidebar} className={`border-2 border-black px-6 py-3.5 text-[11px] font-black uppercase tracking-[0.15em] transition-colors rounded-none shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] ${isJDSidebarOpen ? 'bg-black text-white' : 'bg-white text-black hover:bg-orange-500 hover:text-white hover:border-orange-500'}`}>
            <Target size={14} className="inline mr-2 -mt-0.5"/>
            JD Context {isJDSidebarOpen ? <ChevronDown size={14} className="inline ml-1 -mt-0.5"/> : <ChevronUp size={14} className="inline ml-1 -mt-0.5"/>}
          </button>
        </div>
      </div>

      {/* 3. FLUSH SPLITTER */}
      <div 
        className="w-[2px] bg-transparent z-40 cursor-col-resize relative flex justify-center group" 
        onMouseDown={() => setIsDragging(true)}
      >
        <div className="absolute inset-y-0 -left-2 w-5 bg-transparent" />
        <div className="w-[2px] h-full bg-gray-200 group-hover:bg-orange-500 transition-colors" />
      </div>

      {/* 4. EDGE-TO-EDGE PDF VIEWER */}
      <div style={{ width: `${100 - leftWidth}%` }} className="h-full flex flex-col bg-gray-100 relative shrink-0">
        
        {isDragging && <div className="absolute inset-0 z-50 bg-transparent" />}

        <div className="absolute top-4 right-4 z-40">
          <button onClick={handleDownload} disabled={!pdfUrl || isCompiling || phase === 'generating'} className="bg-black hover:bg-orange-500 text-white text-[10px] font-black uppercase tracking-[0.15em] px-4 py-2.5 transition-colors disabled:opacity-50 rounded-none flex items-center gap-2 shadow-[2px_2px_0px_0px_rgba(0,0,0,0.15)]">
            <Download size={12} strokeWidth={3} /> Export PDF
          </button>
        </div>

        <div className="flex-1 w-full h-full">
          {!draft ? (
            <div className="flex flex-col items-center justify-center h-full text-gray-300">
              <FileText size={48} className="mb-4" strokeWidth={1} />
              <p className="font-black text-xs uppercase tracking-[0.15em]">Awaiting Generation</p>
            </div>
          ) : pdfUrl ? (
            <iframe src={`${pdfUrl}#toolbar=0&navpanes=0&view=FitH`} className="w-full h-full border-none" /> 
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-gray-400">
              <Loader2 className="animate-spin mb-4" size={32} />
              <p className="font-black text-[11px] uppercase tracking-[0.15em]">Compiling</p>
            </div>
          )}
          
          {isCompiling && pdfUrl && (
            <div className="absolute bottom-4 right-4 bg-orange-500 text-white px-6 py-3 rounded-none flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.15em] animate-pulse z-10">
              <Loader2 className="animate-spin" size={14} /> Rendering
            </div>
          )}
        </div>
        
        {/* FLOATING TEMPLATE PICKER */}
        <div className="absolute bottom-6 left-6 z-40 flex flex-col items-start">
          {isTemplateBandOpen && (
            <div className="bg-white border-4 border-black p-4 mb-3 flex gap-3 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] rounded-none animate-in fade-in slide-in-from-bottom-2">
              {templates.map(tmpl => (
                <button 
                  key={tmpl.id} onClick={() => setTemplate(tmpl.id)} 
                  className={`w-28 h-28 border-2 flex flex-col items-center justify-center transition-all rounded-none ${selectedTemplate === tmpl.id ? 'border-black bg-black text-white' : 'border-gray-200 bg-white hover:border-black text-gray-600'}`}
                >
                  <LayoutTemplate size={24} className="mb-3 opacity-80" strokeWidth={1.5} />
                  <span className="text-[10px] font-black text-center leading-tight uppercase tracking-widest px-2">{tmpl.display_name}</span>
                </button>
              ))}
            </div>
          )}
          <button 
            onClick={toggleTemplateBand} 
            className="bg-white border-2 border-black text-black px-6 py-3.5 rounded-none flex items-center gap-3 hover:bg-orange-500 hover:text-white hover:border-orange-500 transition-colors text-[11px] font-black uppercase tracking-[0.15em] shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]"
          >
            <LayoutTemplate size={16}/> Templates {isTemplateBandOpen ? <ChevronDown size={16}/> : <ChevronUp size={16}/>}
          </button>
        </div>
      </div>
    </main>
  );
}