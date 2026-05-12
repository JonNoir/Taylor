import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { persist } from 'zustand/middleware';
import { TailoredCV, JDAnalysis } from '@/lib/types';

export interface SavedApplication {
  id: string;
  role: string;
  company: string;
  date: string;
  draft: TailoredCV;
  rawJdText: string;
  jdAnalysis: JDAnalysis;
}

interface CVStore {
  jdAnalysis: JDAnalysis | null;
  draft: TailoredCV | null;
  selectedTemplate: string;
  phase: 'input' | 'generating' | 'review' | 'complete';
  isDirty: boolean;
  generationStage: string;
  generationProgress: number;

  cvMode: 'original' | 'tailored' | 'history'; // Added 'history' mode
  isJDSidebarOpen: boolean;
  isTemplateBandOpen: boolean;
  leftNavExpanded: boolean;
  activeSection: string;
  rawJdText: string;
  masterProfile: any | null;
  
  savedApplications: SavedApplication[]; // NEW: History tracking

  isMasterDirty: boolean;
  setMasterDirty: (dirty: boolean) => void;

  setJDAnalysis: (analysis: JDAnalysis | null) => void;
  setDraft: (cv: any) => void;
  setPhase: (phase: 'input' | 'generating' | 'review' | 'complete') => void;
  setGenerationProgress: (stage: string, progress: number) => void;
  setTemplate: (templateId: string) => void;

  setCVMode: (mode: 'original' | 'tailored' | 'history') => void;
  toggleJDSidebar: () => void;
  toggleTemplateBand: () => void;
  toggleLeftNav: () => void;
  setActiveSection: (section: string) => void;
  setRawJdText: (text: string) => void;
  setMasterProfile: (profile: any) => void;
  updateMasterProfile: (updater: (profile: any) => void) => void;

  // NEW: History Actions
  saveApplication: (companyName: string) => void;
  loadApplication: (id: string) => void;
  deleteApplication: (id: string) => void;

  // CRUD & DND...
  moveComponent: (id: string, direction: 'up' | 'down', parentId?: string) => void;
  toggleVisibility: (id: string, parentId?: string) => void;
  deleteComponent: (id: string, parentId?: string) => void;
  updateField: (id: string, field: string, value: string, parentId?: string) => void;
  addExperience: () => void;
  addBullet: (expId: string) => void;
  addEducation: () => void;
  addSkillCategory: () => void;
  addSkill: (catId: string) => void;
  addHobby: () => void;
  restoreBullet: (bulletId: string, expId: string) => void;
  reorderExperiences: (oldIndex: number, newIndex: number) => void;
  reorderBullets: (expId: string, oldIndex: number, newIndex: number) => void;
  moveBullet: (activeId: string, sourceExpId: string, destExpId: string, newIndex: number) => void;
  moveSkill: (activeId: string, sourceCatId: string, destCatId: string, newIndex: number) => void;
  reorderSkills: (catId: string, oldIndex: number, newIndex: number) => void;
  reorderSkillCategories: (oldIndex: number, newIndex: number) => void;
  reorderEducation: (oldIndex: number, newIndex: number) => void;
  reorderHobbies: (oldIndex: number, newIndex: number) => void;
}

export const useCVStore = create<CVStore>()(
  persist(
    immer((set) => ({
      jdAnalysis: null,
      draft: null,
      selectedTemplate: 'template',
      phase: 'review', // Default to review to avoid flash of input screen
      isDirty: false,
      generationStage: '',
      generationProgress: 0,

      cvMode: 'tailored',
      isJDSidebarOpen: true,
      isTemplateBandOpen: true,
      leftNavExpanded: false,
      activeSection: 'about',
      rawJdText: '',
      masterProfile: null,
      isMasterDirty: false,
      savedApplications:[],

      setCVMode: (m) => set((s) => { s.cvMode = m; }),
      toggleJDSidebar: () => set((s) => { s.isJDSidebarOpen = !s.isJDSidebarOpen; }),
      toggleTemplateBand: () => set((s) => { s.isTemplateBandOpen = !s.isTemplateBandOpen; }),
      toggleLeftNav: () => set((s) => { s.leftNavExpanded = !s.leftNavExpanded; }),
      setActiveSection: (sec) => set((s) => { s.activeSection = sec; }),
      setRawJdText: (t) => set((s) => { s.rawJdText = t; }),
      setMasterProfile: (p) => set((state) => { state.masterProfile = p; }),
      setMasterDirty: (dirty) => set((state) => { state.isMasterDirty = dirty; }),
      updateMasterProfile: (updater) => set((state) => {
      if (state.masterProfile) {
        updater(state.masterProfile);
        state.isMasterDirty = true;
      }
    }),

      setJDAnalysis: (a) => set((s) => { s.jdAnalysis = a; }),
      setPhase: (p) => set((s) => { s.phase = p; }),
      setGenerationProgress: (st, pr) => set((s) => { s.generationStage = st; s.generationProgress = pr; }),
      setTemplate: (t) => set((s) => { s.selectedTemplate = t; }),

      // HISTORY ACTIONS
      saveApplication: (companyName) => set((state) => {
        if (!state.draft || !state.jdAnalysis) return;
        const newApp: SavedApplication = {
          id: `app_${Date.now()}`,
          role: state.jdAnalysis.aspirational_title || 'Unknown Role',
          company: companyName,
          date: new Date().toISOString(),
          draft: state.draft,
          rawJdText: state.rawJdText,
          jdAnalysis: state.jdAnalysis
        };
        state.savedApplications.unshift(newApp);
      }),
      loadApplication: (id) => set((state) => {
        const app = state.savedApplications.find(a => a.id === id);
        if (app) {
          state.draft = app.draft;
          state.jdAnalysis = app.jdAnalysis;
          state.rawJdText = app.rawJdText;
          state.cvMode = 'tailored';
          state.phase = 'review';
        }
      }),
      deleteApplication: (id) => set((state) => {
        state.savedApplications = state.savedApplications.filter(a => a.id !== id);
      }),

      // ... KEEP REST OF YOUR ACTIONS EXACTLY AS THEY WERE ...
      setDraft: (cv) => set((state) => {

              if (cv.header) {
          state.draft = null;
          state.isDirty = false;
          return;
        }
        state.draft = {
          header: { id: 'header', visible: true, aspirational_title: cv.meta?.aspirational_title || '', name: cv.profile?.name || '', picture: cv.profile?.picture || 'profile.jpg' },
          about: { id: 'about', visible: true, canRegen: true as const, summary: cv.profile?.summary || '' },
          contact: { id: 'contact', visible: true, email: cv.profile?.contact?.email || '', phone: cv.profile?.contact?.phone || '', linkedin: cv.profile?.contact?.linkedin || '', github: cv.profile?.contact?.github || '' },
          experiences: (cv.experiences ||[]).map((exp: any, i: number) => ({ id: exp.id || `exp_${i}`, visible: true, company: exp.company || '', role: exp.role || '', dates: exp.dates || '', tailored_bullets: (exp.tailored_bullets ||[]).map((b: any, j: number) => ({ id: b.id || `b_${i}_${j}`, visible: true, text: b.text || '', intent: b.intent || 'general', _original: b.text || '', canRegen: true as const })) })),
          skills: (cv.skills ||[]).filter((cat: any) => cat.category !== 'Hobby & Interests' && cat.category !== 'Hobbies').map((cat: any, i: number) => ({ id: `cat_${i}`, visible: true, category: cat.category, skills: (cat.skills ||[]).map((s: any, j: number) => ({ id: `skill_${i}_${j}`, visible: true, label: typeof s === 'string' ? s : s.label || '' })) })),
          education: (cv.profile?.education ||[]).map((edu: any, i: number) => ({ id: `edu_${i}`, visible: true, school: edu.School || edu.school || '', major: edu.Major || edu.major || '', dates: edu.dates || '' })),
          hobbies: { id: 'hobbies', visible: true, hobbies: (() => { const hc = (cv.skills ||[]).find((c: any) => c.category === 'Hobby & Interests' || c.category === 'Hobbies'); const raw = hc?.skills || cv.interests ||[]; return raw.map((h: any, i: number) => ({ id: `hobby_${i}`, visible: true, label: typeof h === 'string' ? h : h.label || '' })); })() },
        };
        state.isDirty = false;
      }),
      addExperience: () => set((state) => { state.draft?.experiences.unshift({ id: `exp_new_${Date.now()}`, visible: true, company: '', role: '', dates: '', tailored_bullets:[] }); state.isDirty = true; }),
      addBullet: (expId) => set((state) => { const exp = state.draft?.experiences.find((e) => e.id === expId); if (exp) { exp.tailored_bullets.push({ id: `b_new_${Date.now()}`, visible: true, text: '', intent: 'manual', _original: '', canRegen: true as const }); state.isDirty = true; } }),
      addEducation: () => set((state) => { state.draft?.education.push({ id: `edu_new_${Date.now()}`, visible: true, school: '', major: '', dates: '' }); state.isDirty = true; }),
      addSkillCategory: () => set((state) => { state.draft?.skills.push({ id: `cat_new_${Date.now()}`, visible: true, category: 'New Category', skills:[] }); state.isDirty = true; }),
      addSkill: (catId) => set((state) => { const cat = state.draft?.skills.find(c => c.id === catId); if (cat) { cat.skills.push({ id: `skill_new_${Date.now()}`, visible: true, label: 'New Skill' }); state.isDirty = true; } }),
      addHobby: () => set((state) => { state.draft?.hobbies.hobbies.push({ id: `hobby_new_${Date.now()}`, visible: true, label: 'New Hobby' }); state.isDirty = true; }),
      moveComponent: (id, direction, parentId) => set((state) => { if (!state.draft) return; let arr: any[] | undefined; if (parentId) { const exp = state.draft.experiences.find(e => e.id === parentId); if (exp && exp.tailored_bullets.some(b => b.id === id)) arr = exp.tailored_bullets; const cat = state.draft.skills.find(c => c.id === parentId); if (cat && cat.skills.some(s => s.id === id)) arr = cat.skills; if (state.draft.hobbies.id === parentId) arr = state.draft.hobbies.hobbies; } else { if (state.draft.experiences.some(e => e.id === id)) arr = state.draft.experiences; else if (state.draft.education.some(e => e.id === id)) arr = state.draft.education; else if (state.draft.skills.some(c => c.id === id)) arr = state.draft.skills; } if (!arr) return; const idx = arr.findIndex((item) => item.id === id); if (idx < 0) return; if (direction === 'up' && idx > 0) { [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]]; state.isDirty = true; } if (direction === 'down' && idx < arr.length - 1) { [arr[idx + 1], arr[idx]] =[arr[idx], arr[idx + 1]]; state.isDirty = true; } }),
      toggleVisibility: (id, parentId) => set((state) => { if (!state.draft) return; if (parentId) { const exp = state.draft.experiences.find(e => e.id === parentId); if (exp) { const b = exp.tailored_bullets.find(b => b.id === id); if (b) { b.visible = !b.visible; state.isDirty = true; return; } } const cat = state.draft.skills.find(c => c.id === parentId); if (cat) { const s = cat.skills.find(s => s.id === id); if (s) { s.visible = !s.visible; state.isDirty = true; return; } } if (state.draft.hobbies.id === parentId) { const h = state.draft.hobbies.hobbies.find(h => h.id === id); if (h) { h.visible = !h.visible; state.isDirty = true; return; } } } else { const sections =[state.draft.header, state.draft.about, state.draft.contact, state.draft.hobbies, ...state.draft.experiences, ...state.draft.skills, ...state.draft.education]; const item = sections.find(s => s.id === id); if (item) { item.visible = !item.visible; state.isDirty = true; } } }),
      deleteComponent: (id, parentId) => set((state) => { if (!state.draft) return; if (parentId) { const exp = state.draft.experiences.find(e => e.id === parentId); if (exp) { exp.tailored_bullets = exp.tailored_bullets.filter(b => b.id !== id); state.isDirty = true; return; } const cat = state.draft.skills.find(c => c.id === parentId); if (cat) { cat.skills = cat.skills.filter(s => s.id !== id); state.isDirty = true; return; } if (state.draft.hobbies.id === parentId) { state.draft.hobbies.hobbies = state.draft.hobbies.hobbies.filter(h => h.id !== id); state.isDirty = true; return; } } else { state.draft.experiences = state.draft.experiences.filter(e => e.id !== id); state.draft.education = state.draft.education.filter(e => e.id !== id); state.draft.skills = state.draft.skills.filter(c => c.id !== id); state.isDirty = true; } }),
      updateField: (id, field, value, parentId) => set((state) => { if (!state.draft) return; if (id === 'header') { (state.draft.header as any)[field] = value; } else if (id === 'about') { (state.draft.about as any)[field] = value; } else if (id === 'contact') { (state.draft.contact as any)[field] = value; } else if (parentId) { const exp = state.draft.experiences.find(e => e.id === parentId); if (exp) { const b = exp.tailored_bullets.find(b => b.id === id); if (b) { (b as any)[field] = value; state.isDirty = true; return; } } const cat = state.draft.skills.find(c => c.id === parentId); if (cat) { const s = cat.skills.find(s => s.id === id); if (s) { (s as any)[field] = value; state.isDirty = true; return; } } if (state.draft.hobbies.id === parentId) { const h = state.draft.hobbies.hobbies.find(h => h.id === id); if (h) { (h as any)[field] = value; state.isDirty = true; return; } } } else { let item = state.draft.experiences.find(e => e.id === id) || state.draft.education.find(e => e.id === id) || state.draft.skills.find(c => c.id === id); if (item) { (item as any)[field] = value; state.isDirty = true; } } }),
      reorderExperiences: (oldIndex, newIndex) => set((state) => { if (!state.draft) return; const [movedItem] = state.draft.experiences.splice(oldIndex, 1); state.draft.experiences.splice(newIndex, 0, movedItem); state.isDirty = true; }),
      reorderBullets: (expId, oldIndex, newIndex) => set((state) => { const exp = state.draft?.experiences.find(e => e.id === expId); if (exp) { const[movedItem] = exp.tailored_bullets.splice(oldIndex, 1); exp.tailored_bullets.splice(newIndex, 0, movedItem); state.isDirty = true; } }),
      reorderSkills: (catId, oldIndex, newIndex) => set((state) => { const cat = state.draft?.skills.find(c => c.id === catId); if (cat) { const [movedItem] = cat.skills.splice(oldIndex, 1); cat.skills.splice(newIndex, 0, movedItem); state.isDirty = true; } }),
      reorderSkillCategories: (oldIndex, newIndex) => set((state) => { if (!state.draft) return; const[movedItem] = state.draft.skills.splice(oldIndex, 1); state.draft.skills.splice(newIndex, 0, movedItem); state.isDirty = true; }),
      reorderEducation: (oldIndex, newIndex) => set((state) => { if (!state.draft) return; const[movedItem] = state.draft.education.splice(oldIndex, 1); state.draft.education.splice(newIndex, 0, movedItem); state.isDirty = true; }),
      reorderHobbies: (oldIndex, newIndex) => set((state) => { if (!state.draft) return; const [movedItem] = state.draft.hobbies.hobbies.splice(oldIndex, 1); state.draft.hobbies.hobbies.splice(newIndex, 0, movedItem); state.isDirty = true; }),
      moveBullet: (activeId, sourceExpId, destExpId, newIndex) => set((state) => { if (!state.draft) return; const sourceExp = state.draft.experiences.find(e => e.id === sourceExpId); const destExp = state.draft.experiences.find(e => e.id === destExpId); if (sourceExp && destExp) { const bulletIndex = sourceExp.tailored_bullets.findIndex(b => b.id === activeId); if (bulletIndex === -1) return; const [movedBullet] = sourceExp.tailored_bullets.splice(bulletIndex, 1); destExp.tailored_bullets.splice(newIndex, 0, movedBullet); state.isDirty = true } }),
      moveSkill: (activeId, sourceCatId, destCatId, newIndex) => set((state) => { if (!state.draft) return; const sourceCat = state.draft.skills.find(c => c.id === sourceCatId); const destCat = state.draft.skills.find(c => c.id === destCatId); if (sourceCat && destCat) { const skillIndex = sourceCat.skills.findIndex(s => s.id === activeId); if (skillIndex === -1) return; const [movedSkill] = sourceCat.skills.splice(skillIndex, 1); destCat.skills.splice(newIndex, 0, movedSkill); state.isDirty = true; } }),
      restoreBullet: (bulletId, expId) => set((state) => { const exp = state.draft?.experiences.find(e => e.id === expId); const bullet = exp?.tailored_bullets.find(b => b.id === bulletId); if (bullet && bullet._original) { bullet.text = bullet._original; state.isDirty = true; } }),
    })),
    {
      name: 'taylor-cv-storage', 
      // Only persist the necessary fields to localStorage, ignore ephemeral UI state like 'phase'
      partialize: (state) => ({
        draft: state.draft,
        jdAnalysis: state.jdAnalysis,
        rawJdText: state.rawJdText,
        savedApplications: state.savedApplications
      }),
    }
  )
);