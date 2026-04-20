import { create } from 'zustand';
import { JDAnalysis, TailoredCV, Experience, Bullet } from '@/lib/types';

interface Skill {
  label: string;
  isEnabled: boolean;
}

interface SkillCategory {
  category: string;
  skills: Skill[];
}

interface CVStore {
  jdAnalysis: JDAnalysis | null;
  draft: any | null; 
  selectedTemplate: string;
  phase: 'input' | 'generating' | 'review' | 'complete';
  generationStage: string;
  generationProgress: number;
  isDirty: boolean;
  regenCount: number;
  
  setJDAnalysis: (analysis: JDAnalysis) => void;
  setDraft: (cv: any) => void;
  setPhase: (phase: 'input' | 'generating' | 'review' | 'complete') => void;
  setGenerationProgress: (stage: string, progress: number) => void;
  updateTitle: (title: string) => void;
  updateSummary: (summary: string) => void;
  updateBullet: (expId: string, bulletIndex: number, text: string) => void;
  restoreBullet: (expId: string, bulletIndex: number) => void; 
  setTemplate: (templateId: string) => void;
  incrementRegenCount: () => void;
  discardDraft: () => void;
  updateExperienceMeta: (expId: string, field: 'company' | 'role' | 'dates', value: string) => void;
  addBullet: (expId: string) => void;
  deleteBullet: (expId: string, bulletIndex: number) => void;
  moveExperience: (expId: string, direction: 'up' | 'down') => void;
  updateContact: (field: string, value: string) => void;
  
  // FIX: Education missing from interface
  updateEducation: (index: number, field: string, value: string) => void;
  addEducation: () => void;
  deleteEducation: (index: number) => void;
  
  toggleSkill: (categoryIdx: number, skillIdx: number) => void;
  
  // NEW: Hobbies
  addHobby: () => void;
  updateHobby: (index: number, value: string) => void;
  deleteHobby: (index: number) => void;
  addExperience: () => void;
  deleteExperience: (expId: string) => void;
  addSkillCategory: () => void;
  deleteSkillCategory: (catIdx: number) => void;
  addSkill: (catIdx: number) => void;
  deleteSkill: (catIdx: number, skillIdx: number) => void;
  updateSkillLabel: (catIdx: number, skillIdx: number, label: string) => void;
  updateCategoryName: (catIdx: number, name: string) => void;
}

export const useCVStore = create<CVStore>((set) => ({
  jdAnalysis: null,
  draft: null,
  selectedTemplate: 'template.typ',
  phase: 'input',
  generationStage: '',
  generationProgress: 0,
  isDirty: false,
  regenCount: 0,

  setJDAnalysis: (analysis) => set({ jdAnalysis: analysis }),
  
  setDraft: (cv) => {
    const draftWithUIState = { 
      ...cv,
      skills: (cv.skills ||[]).map((cat: any) => ({
        ...cat,
        skills: cat.skills.map((s: string | any) => {
          if (typeof s === 'string') return { label: s, isEnabled: true };
          return s; 
        })
      })),
      experiences: (cv.experiences ||[]).map((exp: Experience) => ({
        ...exp,
        tailored_bullets: (exp.tailored_bullets ||[]).map((b: Bullet) => ({ 
          ...b, 
          _original: b.text 
        }))
      }))
    };
    set({ draft: draftWithUIState, isDirty: false });
  },
  
  setPhase: (phase) => set({ phase }),
  setGenerationProgress: (stage, progress) => set({ generationStage: stage, generationProgress: progress }),
  setTemplate: (templateId) => set({ selectedTemplate: templateId }),

  updateTitle: (title) => set((state) => {
    if (!state.draft) return state;
    return { 
      draft: { ...state.draft, meta: { ...state.draft.meta, aspirational_title: title } },
      isDirty: true 
    };
  }),

  updateSummary: (summary) => set((state) => {
    if (!state.draft) return state;
    return { 
      draft: { ...state.draft, profile: { ...state.draft.profile, summary } },
      isDirty: true 
    };
  }),

  updateBullet: (expId, bulletIndex, text) => set((state) => {
    if (!state.draft) return state;
    const newExperiences = [...state.draft.experiences];
    const expIdx = newExperiences.findIndex(e => e.id === expId);
    if (expIdx > -1) {
      newExperiences[expIdx].tailored_bullets[bulletIndex].text = text;
    }
    return { draft: { ...state.draft, experiences: newExperiences }, isDirty: true };
  }),

  restoreBullet: (expId, bulletIndex) => set((state) => {
    if (!state.draft) return state;
    const newExperiences = [...state.draft.experiences];
    const expIdx = newExperiences.findIndex(e => e.id === expId);
    if (expIdx > -1) {
      const original = newExperiences[expIdx].tailored_bullets[bulletIndex]._original;
      if (original) newExperiences[expIdx].tailored_bullets[bulletIndex].text = original;
    }
    return { draft: { ...state.draft, experiences: newExperiences } };
  }),

  updateExperienceMeta: (expId, field, value) => set((state) => {
    if (!state.draft) return state;
    const newExperiences = state.draft.experiences.map((exp: any) => {
      if (exp.id !== expId) return exp;
      return { ...exp, [field]: value };
    });
    return { draft: { ...state.draft, experiences: newExperiences }, isDirty: true };
  }),

  addBullet: (expId) => set((state) => {
    if (!state.draft) return state;
    const newExperiences = state.draft.experiences.map((exp: any) => {
      if (exp.id !== expId) return exp;
      const newBullets = [...(exp.tailored_bullets || [])];
      newBullets.push({
        id: `b_manual_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
        text: "",
        intent: "manual",
        _original: "" 
      });
      return { ...exp, tailored_bullets: newBullets };
    });
    return { draft: { ...state.draft, experiences: newExperiences }, isDirty: true };
  }),

  deleteBullet: (expId, bulletIndex) => set((state) => {
    if (!state.draft) return state;
    const newExperiences = state.draft.experiences.map((exp: any) => {
      if (exp.id !== expId) return exp;
      const newBullets =[...exp.tailored_bullets];
      newBullets.splice(bulletIndex, 1);
      return { ...exp, tailored_bullets: newBullets };
    });
    return { draft: { ...state.draft, experiences: newExperiences }, isDirty: true };
  }),

  moveExperience: (expId, direction) => set((state) => {
    if (!state.draft) return state;
    const exps =[...state.draft.experiences];
    const idx = exps.findIndex(e => e.id === expId);
    if (idx < 0) return state;
    if (direction === 'up' && idx > 0) {[exps[idx - 1], exps[idx]] = [exps[idx], exps[idx - 1]];} 
    else if (direction === 'down' && idx < exps.length - 1) {[exps[idx + 1], exps[idx]] = [exps[idx], exps[idx + 1]];}
    return { draft: { ...state.draft, experiences: exps }, isDirty: true };
  }),

  updateContact: (field, value) => set((state) => {
    if (!state.draft) return state;
    return {
      draft: { ...state.draft, profile: { 
        ...state.draft.profile, 
        contact: { ...state.draft.profile.contact, [field]: value } 
      }},
      isDirty: true
    };
  }),

  updateEducation: (index, field, value) => set((state) => {
    if (!state.draft) return state;
    const newEdu =[...state.draft.profile.education];
    newEdu[index] = { ...newEdu[index], [field]: value };
    return {
      draft: { ...state.draft, profile: { ...state.draft.profile, education: newEdu } },
      isDirty: true
    };
  }),

  // FIX: Added missing Education implementations
  addEducation: () => set((state) => {
    if (!state.draft) return state;
    const newEdu = [...(state.draft.profile?.education || [])];
    newEdu.push({ School: '', Major: '', dates: '' });
    return {
      draft: { ...state.draft, profile: { ...state.draft.profile, education: newEdu } },
      isDirty: true
    };
  }),

  deleteEducation: (index) => set((state) => {
    if (!state.draft) return state;
    const newEdu = [...(state.draft.profile?.education || [])];
    newEdu.splice(index, 1);
    return {
      draft: { ...state.draft, profile: { ...state.draft.profile, education: newEdu } },
      isDirty: true
    };
  }),

  toggleSkill: (catIdx, skillIdx) => set((state) => {
    if (!state.draft) return state;
    const newSkills = [...state.draft.skills];
    const currentStatus = newSkills[catIdx].skills[skillIdx].isEnabled;
    newSkills[catIdx].skills[skillIdx].isEnabled = !currentStatus;
    return { draft: { ...state.draft, skills: newSkills }, isDirty: true };
  }),

  // NEW: Hobbies implementations
  addHobby: () => set((state) => {
    if (!state.draft) return state;
    const newHobbies = [...(state.draft.profile?.hobbies || [])];
    newHobbies.push('');
    return {
      draft: { ...state.draft, profile: { ...state.draft.profile, hobbies: newHobbies } },
      isDirty: true
    };
  }),

  updateHobby: (index, value) => set((state) => {
    if (!state.draft) return state;
    const newHobbies = [...(state.draft.profile?.hobbies || [])];
    newHobbies[index] = value;
    return {
      draft: { ...state.draft, profile: { ...state.draft.profile, hobbies: newHobbies } },
      isDirty: true
    };
  }),

  deleteHobby: (index) => set((state) => {
    if (!state.draft) return state;
    const newHobbies = [...(state.draft.profile?.hobbies || [])];
    newHobbies.splice(index, 1);
    return {
      draft: { ...state.draft, profile: { ...state.draft.profile, hobbies: newHobbies } },
      isDirty: true
    };
  }),

  addExperience: () => set((state) => {
    if (!state.draft) return state;
    const newExp = {
      id: `exp_manual_${Date.now()}`,
      role: "New Role",
      company: "Company Name",
      dates: "Jan 2024 - Present",
      description: "",
      tailored_bullets: [{ id: `b_init_${Date.now()}`, text: "Accomplishment...", intent: "manual", _original: "" }]
    };
    return { draft: { ...state.draft, experiences: [newExp, ...state.draft.experiences] }, isDirty: true };
  }),

  deleteExperience: (expId) => set((state) => {
    if (!state.draft) return state;
    return {
      draft: { ...state.draft, experiences: state.draft.experiences.filter((e: any) => e.id !== expId) },
      isDirty: true
    };
  }),

  addSkillCategory: () => set((state) => {
    if (!state.draft) return state;
    const newSkills = [...(state.draft.skills || [])];
    newSkills.push({ category: "New Category", skills: [{ label: "Skill", isEnabled: true }] });
    return { draft: { ...state.draft, skills: newSkills }, isDirty: true };
  }),

  deleteSkillCategory: (catIdx) => set((state) => {
    if (!state.draft) return state;
    const newSkills = [...state.draft.skills];
    newSkills.splice(catIdx, 1);
    return { draft: { ...state.draft, skills: newSkills }, isDirty: true };
  }),

  addSkill: (catIdx) => set((state) => {
    if (!state.draft) return state;
    const newSkills = [...state.draft.skills];
    newSkills[catIdx].skills.push({ label: "New Skill", isEnabled: true });
    return { draft: { ...state.draft, skills: newSkills }, isDirty: true };
  }),

  deleteSkill: (catIdx, skillIdx) => set((state) => {
    if (!state.draft) return state;
    const newSkills = [...state.draft.skills];
    newSkills[catIdx].skills.splice(skillIdx, 1);
    return { draft: { ...state.draft, skills: newSkills }, isDirty: true };
  }),

  updateSkillLabel: (catIdx, skillIdx, label) => set((state) => {
    if (!state.draft) return state;
    const newSkills = [...state.draft.skills];
    newSkills[catIdx].skills[skillIdx].label = label;
    return { draft: { ...state.draft, skills: newSkills }, isDirty: true };
  }),

  updateCategoryName: (catIdx, name) => set((state) => {
    if (!state.draft) return state;
    const newSkills = [...state.draft.skills];
    newSkills[catIdx].category = name;
    return { draft: { ...state.draft, skills: newSkills }, isDirty: true };
  }),

  incrementRegenCount: () => set((state) => ({ regenCount: state.regenCount + 1 })),
  discardDraft: () => set({ draft: null, jdAnalysis: null, phase: 'input', isDirty: false, generationProgress: 0 }),
}));