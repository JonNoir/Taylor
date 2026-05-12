"use client";

import PictureUploader from '@/components/PictureUploader';
import { useState } from 'react';
import { useCVStore } from '@/store/useCVStore';
import { taylorApi } from '@/lib/api';
import { ExperienceSection, BulletComponent, SkillCategory, EducationEntry, SkillItem } from '@/lib/types';
import { Plus, Trash2, Eye, EyeOff, Wand2, Loader2, GripVertical, X } from 'lucide-react';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragEndEvent, DragOverEvent } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, rectSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

const visibilityClass = (visible: boolean) => visible ? "opacity-100" : "opacity-30 grayscale";

export default function ReviewEditor() {
  const { 
    draft, updateField, addExperience, addEducation, addSkillCategory, addSkill, addHobby,
    toggleVisibility, deleteComponent, jdAnalysis, activeSection, 
    reorderExperiences, reorderSkills, moveSkill, reorderEducation, reorderHobbies, reorderSkillCategories, reorderBullets, moveBullet
  } = useCVStore();

  const[refiningId, setRefiningId] = useState<string | null>(null);
  const[promptOpenId, setPromptOpenId] = useState<string | null>(null);
  const[promptText, setPromptText] = useState("");

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleRegenSummary = async () => {
    if (!draft?.about.summary || !jdAnalysis) return;
    setRefiningId('summary');
    try {
      const instruction = promptText.trim() || "Make it punchier and more tailored.";
      const result = await taylorApi.regenAbout(draft.about.summary, instruction, JSON.stringify(jdAnalysis));
      const newText = typeof result === 'string' ? result : (result.improved_text || result.text || result.content);
      if (newText) updateField('about', 'summary', newText);
    } catch (e) { console.error(e); } 
    finally { setRefiningId(null); setPromptOpenId(null); setPromptText(""); }
  };

  const handleRegenBullet = async (expId: string, bulletId: string, currentText: string) => {
    if (!currentText || !jdAnalysis) return;
    setRefiningId(bulletId);
    try {
      const instruction = promptText.trim() || "Improve this bullet.";
      const result = await taylorApi.regenBullet(currentText, instruction, JSON.stringify(jdAnalysis));
      const newText = typeof result === 'string' ? result : (result.improved_text || result.text || result.content);
      if (newText) updateField(bulletId, 'text', newText, expId);
    } catch (e) { console.error(e); } 
    finally { setRefiningId(null); setPromptOpenId(null); setPromptText(""); }
  };

   const onExpDragOver = (e: DragOverEvent) => {
    if (!draft) return; 
    const { active, over } = e; 
    if (!over) return;
    
    if (active.data.current?.type === 'Bullet') {
      const activeExpId = active.data.current?.expId;
      const overExpId = over.data.current?.type === 'Bullet' ? over.data.current?.expId : over.id; 
      
      if (activeExpId && overExpId && activeExpId !== overExpId) {
        const exp = draft.experiences.find((x: any) => x.id === overExpId);
        const overIndex = over.data.current?.type === 'Bullet' ? exp?.tailored_bullets.findIndex((b: any) => b.id === over.id) : exp?.tailored_bullets.length;
        const newIndex = (overIndex !== undefined && overIndex >= 0) ? overIndex : (exp?.tailored_bullets.length || 0);
        moveBullet(active.id as string, activeExpId, overExpId, newIndex);
      }
    }
  };

  const onExpDragEnd = (e: DragEndEvent) => {
    if (!draft) return; 
    const { active, over } = e;
    if (!over || active.id === over.id) return;

    if (active.data.current?.type === 'Experience') {
      const oldI = draft.experiences.findIndex((x: any) => x.id === active.id);
      const newI = draft.experiences.findIndex((x: any) => x.id === over.id);
      if (oldI !== -1 && newI !== -1) reorderExperiences(oldI, newI);
    } else if (active.data.current?.type === 'Bullet') {
      const expId = active.data.current?.expId;
      if (expId) {
        const exp = draft.experiences.find((x: any) => x.id === expId);
        if (exp) {
          const oldI = exp.tailored_bullets.findIndex((b: any) => b.id === active.id);
          const newI = exp.tailored_bullets.findIndex((b: any) => b.id === over.id);
          if (oldI !== -1 && newI !== -1) reorderBullets(expId, oldI, newI);
        }
      }
    }
  };

  const onEduDragEnd = (e: DragEndEvent) => {
    if (!draft) return; const { active, over } = e;
    if (over && active.id !== over.id) {
      const oldI = draft.education.findIndex((x: any) => x.id === active.id);
      const newI = draft.education.findIndex((x: any) => x.id === over.id);
      reorderEducation(oldI, newI);
    }
  };

  const onHobbiesDragEnd = (e: DragEndEvent) => {
    if (!draft) return; const { active, over } = e;
    if (over && active.id !== over.id) {
      const oldI = draft.hobbies.hobbies.findIndex((x: any) => x.id === active.id);
      const newI = draft.hobbies.hobbies.findIndex((x: any) => x.id === over.id);
      reorderHobbies(oldI, newI);
    }
  };

  const onSkillsDragOver = (e: DragOverEvent) => {
    if (!draft) return; const { active, over } = e; if (!over) return;
    if (active.data.current?.type === 'Skill') {
      const activeCatId = active.data.current?.catId;
      const overCatId = over.data.current?.type === 'Skill' ? over.data.current?.catId : over.id; 
      if (activeCatId && overCatId && activeCatId !== overCatId) {
        const cat = draft.skills.find((c: any) => c.id === overCatId);
        const overIndex = over.data.current?.type === 'Skill' ? cat?.skills.findIndex((s: any) => s.id === over.id) : cat?.skills.length;
        const newIndex = (overIndex !== undefined && overIndex >= 0) ? overIndex : (cat?.skills.length || 0);
        moveSkill(active.id as string, activeCatId, overCatId, newIndex);
      }
    }
  };

  const onSkillsDragEnd = (e: DragEndEvent) => {
    if (!draft) return; const { active, over } = e; if (!over || active.id === over.id) return;
    if (active.data.current?.type === 'Category') {
      const oldI = draft.skills.findIndex((c: any) => c.id === active.id);
      const newI = draft.skills.findIndex((c: any) => c.id === over.id);
      reorderSkillCategories(oldI, newI);
    } else if (active.data.current?.type === 'Skill') {
      const catId = active.data.current?.catId;
      if (catId) {
        const cat = draft.skills.find((c: any) => c.id === catId);
        const oldI = cat?.skills.findIndex((s: any) => s.id === active.id);
        const newI = cat?.skills.findIndex((s: any) => s.id === over.id);
        if (oldI !== undefined && newI !== undefined && oldI !== -1 && newI !== -1) reorderSkills(catId, oldI, newI);
      }
    }
  };

  if (!draft) return null;

  return (
    <div className="flex flex-col pt-16 pb-32 px-16 md:px-24 w-full max-w-5xl mx-auto font-sans text-black relative">
      
      {/* ── 1. ABOUT ── */}
      {activeSection === 'about' && (
        <section className="space-y-16 animate-in fade-in duration-500">
          
          <div className={`flex gap-10 items-end ${visibilityClass(draft.header.visible)}`}>
            <div className="shrink-0"><PictureUploader /></div>
            <div className="flex-1 space-y-2"> 
              <div className="flex justify-between items-start">
                <div className="flex-1">
                  <input 
                    className="w-full text-5xl font-black text-black border-b-[4px] border-transparent hover:border-gray-200 focus:border-black outline-none pb-2 bg-transparent transition-colors rounded-none placeholder:text-gray-200" 
                    value={draft.header.name} 
                    onChange={(e) => updateField('header', 'name', e.target.value)} 
                    placeholder="FULL NAME" 
                  />
                </div>
                <button onClick={() => toggleVisibility('header')} className="text-gray-300 hover:text-orange-500 mt-4 transition-colors">
                  {draft.header.visible ? <Eye size={20} strokeWidth={1.5} /> : <EyeOff size={20} strokeWidth={1.5} />}
                </button>
              </div>
              <div>
                <input 
                  className="w-full text-2xl font-bold text-gray-400 border-b-[4px] border-transparent hover:border-gray-200 focus:border-black outline-none pb-2 bg-transparent transition-colors rounded-none placeholder:text-gray-200" 
                  value={draft.header.aspirational_title} 
                  onChange={(e) => updateField('header', 'aspirational_title', e.target.value)} 
                  placeholder="Target Role / Headline" 
                />
              </div>
            </div>
          </div>

          <div className={`grid grid-cols-2 gap-8 ${visibilityClass(draft.contact.visible)}`}>
            {[
              { id: 'email', label: 'EMAIL', value: draft.contact.email },
              { id: 'phone', label: 'PHONE', value: draft.contact.phone },
              { id: 'linkedin', label: 'LINKEDIN', value: draft.contact.linkedin },
              { id: 'github', label: 'PORTFOLIO', value: draft.contact.github },
            ].map((item) => {
              const isUrl = item.id === 'linkedin' || item.id === 'github';
              const isInvalidUrl = isUrl && item.value && !/^https?:\/\/|^[a-zA-Z0-9\-._~:/?#\[\]@!$&'()*+,;=]+$/.test(item.value);
              
              return (
                <div key={item.id} className="flex flex-col gap-1 group">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{item.label}</label>
                  <input 
                    className={`w-full text-sm font-bold text-black border-b-[3px] outline-none pb-1 bg-transparent transition-colors rounded-none ${isInvalidUrl ? 'border-red-300 focus:border-red-500' : 'border-gray-200 focus:border-black'}`}
                    value={item.value} 
                    onChange={(e) => updateField('contact', item.id, e.target.value)} 
                  />
                  {isInvalidUrl && <div className="text-[9px] text-red-500 mt-1">⚠ URL looks invalid</div>}
                </div>
              );
            })}
          </div>

          <div className={`space-y-4 ${visibilityClass(draft.about.visible)}`}>
            <div className="flex justify-between items-end border-b-[5px] border-black pb-4 mb-8">
              <h3 className="text-xl font-black uppercase tracking-widest text-black">Summary</h3>
              <div className="flex items-center gap-4">
                <button onClick={() => promptOpenId === 'summary' ? handleRegenSummary() : setPromptOpenId('summary')} disabled={refiningId === 'summary'} className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-black hover:text-orange-500 disabled:opacity-50 transition-colors">
                  {refiningId === 'summary' ? <Loader2 size={14} className="animate-spin" /> : <Wand2 size={14} />}
                  {refiningId === 'summary' ? 'Refining...' : promptOpenId === 'summary' ? 'Execute' : 'Regenerate'}
                </button>
                <button onClick={() => toggleVisibility('about')} className="text-gray-400 hover:text-black transition-colors">{draft.about.visible ? <Eye size={16} /> : <EyeOff size={16} />}</button>
              </div>
            </div>
            {promptOpenId === 'summary' && (
              <div className="flex gap-4 items-center mb-6 animate-in fade-in">
                 <input autoFocus className="flex-1 text-sm font-bold border-b-[4px] border-orange-500 pb-2 focus:outline-none bg-transparent text-black rounded-none placeholder:text-gray-300 placeholder:italic" placeholder="Instruction (e.g. Focus on leadership...)" value={promptText} onChange={e => setPromptText(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleRegenSummary()} />
                 <button onClick={() => { setPromptOpenId(null); setPromptText(""); }} className="text-gray-400 hover:text-black"><X size={16}/></button>
              </div>
            )}
            <textarea 
              className="w-full text-lg text-gray-800 leading-loose outline-none resize-none min-h-[160px] bg-transparent focus:text-black transition-colors" 
              value={draft.about.summary} 
              onChange={(e) => updateField('about', 'summary', e.target.value)} 
            />
          </div>
        </section>
      )}

      {/* ── 3. EXPERIENCE ── */}
      {activeSection === 'exp' && (
        <section className="animate-in fade-in duration-500">
          <div className="flex justify-between items-end border-b-[5px] border-black pb-4 mb-10">
            <h3 className="text-xl font-black uppercase tracking-widest text-black">Experience</h3>
            <button onClick={addExperience} className="text-[10px] font-black uppercase tracking-widest text-white bg-black hover:bg-orange-500 px-6 py-2 transition-colors rounded-none flex items-center gap-2"><Plus size={14} strokeWidth={3}/> Add Position</button>
          </div>
          
          <DndContext id="dnd-exp" sensors={sensors} collisionDetection={closestCenter} onDragOver={onExpDragOver} onDragEnd={onExpDragEnd}>
            <SortableContext items={draft.experiences.map((e: any) => e.id)} strategy={verticalListSortingStrategy}>
              <div className="space-y-16">
                {draft.experiences.map((exp: ExperienceSection) => (
                  <SortableExperience key={exp.id} exp={exp} sensors={sensors} promptOpenId={promptOpenId} setPromptOpenId={setPromptOpenId} promptText={promptText} setPromptText={setPromptText} handleRegenBullet={handleRegenBullet} refiningId={refiningId} />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </section>
      )}

      {/* ── 2. EDUCATION ── */}
      {activeSection === 'edu' && (
        <section className="animate-in fade-in duration-500">
          <div className="flex justify-between items-end border-b-[5px] border-black pb-4 mb-10">
            <h3 className="text-xl font-black uppercase tracking-widest text-black">Education</h3>
            <button onClick={addEducation} className="text-[10px] font-black uppercase tracking-widest text-white bg-black hover:bg-orange-500 px-6 py-2 transition-colors rounded-none flex items-center gap-2"><Plus size={14} strokeWidth={3}/> Add Education</button>
          </div>
          <DndContext id="dnd-edu" sensors={sensors} collisionDetection={closestCenter} onDragEnd={onEduDragEnd}>
            <SortableContext items={draft.education.map((e: any) => e.id)} strategy={verticalListSortingStrategy}>
              <div className="space-y-6">
                {draft.education.map((edu: EducationEntry) => <SortableEducation key={edu.id} edu={edu} />)}
              </div>
            </SortableContext>
          </DndContext>
        </section>
      )}

      {/* ── 4. SKILLS ── */}
      {activeSection === 'skills' && (
        <div className="animate-in fade-in duration-500 w-full">
          <div className="flex justify-between items-end border-b-[5px] border-black pb-4 mb-10">
            <h3 className="text-xl font-black uppercase tracking-widest text-black">Skills</h3>
            <button onClick={addSkillCategory} className="text-[10px] font-black uppercase tracking-widest text-white bg-black hover:bg-orange-500 px-6 py-2 transition-colors rounded-none flex items-center gap-2"><Plus size={14} strokeWidth={3}/> Add Category</button>
          </div>
          <DndContext id="dnd-skills" sensors={sensors} collisionDetection={closestCenter} onDragOver={onSkillsDragOver} onDragEnd={onSkillsDragEnd}>
            <SortableContext items={draft.skills.map((c: any) => c.id)} strategy={verticalListSortingStrategy}>
              <div className="space-y-12">
                {draft.skills.map((cat: SkillCategory) => (
                  <SortableSkillCategory key={cat.id} cat={cat} />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </div>
      )}

      {/* ── 5. HOBBIES ── */}
      {activeSection === 'hobbies' && (
        <div className={`animate-in fade-in duration-500 w-full ${visibilityClass(draft.hobbies.visible)}`}>
          <div className="flex justify-between items-end border-b-[5px] border-black pb-4 mb-10">
            <h3 className="text-xl font-black uppercase tracking-widest text-black">Interests</h3>
            <button onClick={() => toggleVisibility(draft.hobbies.id)} className="text-gray-400 hover:text-black transition-colors">{draft.hobbies.visible ? <Eye size={20}/> : <EyeOff size={20}/>}</button>
          </div>
          <DndContext id="dnd-hobbies" sensors={sensors} collisionDetection={closestCenter} onDragEnd={onHobbiesDragEnd}>
            <SortableContext items={draft.hobbies.hobbies.map((h: any) => h.id)} strategy={rectSortingStrategy}>
              <div className="flex flex-wrap gap-3 items-center min-h-[40px]">
                {draft.hobbies.hobbies.map((h: SkillItem) => <SortableHobby key={h.id} hobby={h} draftId={draft.hobbies.id} />)}
                <button onClick={addHobby} className="px-4 py-2 border-2 border-dashed border-gray-300 text-gray-400 font-black uppercase tracking-widest text-[10px] hover:border-black hover:text-black transition-colors rounded-none"><Plus size={14} strokeWidth={3}/></button>
              </div>
            </SortableContext>
          </DndContext>
        </div>
      )}
    </div>
  );
}

// ==========================================
// 🧩 SUB-COMPONENTS
// ==========================================

function SortableExperience({ exp, sensors, promptOpenId, setPromptOpenId, promptText, setPromptText, handleRegenBullet, refiningId }: any) {
  const { updateField, toggleVisibility, deleteComponent, addBullet } = useCVStore();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: exp.id, data: { type: 'Experience' } });
  
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1, zIndex: isDragging ? 10 : 1 };

  return (
    <div ref={setNodeRef} style={style} className={`relative border-b border-gray-200 pb-12 ${visibilityClass(exp.visible)}`}>
      <div className="flex flex-col md:flex-row justify-between items-start gap-8 mb-8">
        
        {/* Left Side Controls - ALWAYS VISIBLE BUT SUBTLE */}
        <div className="flex flex-col gap-4 w-8 pt-1">
          <div {...attributes} {...listeners} className="text-gray-300 hover:text-orange-500 transition-colors cursor-grab active:cursor-grabbing"><GripVertical size={18}/></div>
          <button onClick={() => toggleVisibility(exp.id)} className="text-gray-300 hover:text-black transition-colors">{exp.visible ? <Eye size={18}/> : <EyeOff size={18}/>}</button>
          <button onClick={() => deleteComponent(exp.id)} className="text-gray-300 hover:text-red-500 transition-colors"><Trash2 size={18}/></button>
        </div>

        <div className="flex-1 space-y-2 w-full">
          <input className="w-full font-black text-2xl text-black border-b border-transparent hover:border-gray-200 focus:border-black outline-none bg-transparent transition-colors rounded-none placeholder:text-gray-200" value={exp.role} onChange={(e) => updateField(exp.id, 'role', e.target.value)} placeholder="ROLE TITLE" />
          <input className="w-full font-bold text-base text-gray-500 border-b border-transparent hover:border-gray-200 focus:border-black outline-none bg-transparent transition-colors rounded-none placeholder:text-gray-200" value={exp.company} onChange={(e) => updateField(exp.id, 'company', e.target.value)} placeholder="COMPANY" />
        </div>
        
        <div className="shrink-0 w-32">
          <input className="w-full text-right font-mono text-xs uppercase tracking-widest text-black border-b border-transparent hover:border-gray-200 focus:border-black outline-none bg-transparent transition-colors rounded-none placeholder:text-gray-200" value={exp.dates} onChange={(e) => updateField(exp.id, 'dates', e.target.value)} placeholder="DATES" />
        </div>
      </div>
      
      <SortableContext items={exp.tailored_bullets.map((b: any) => b.id)} strategy={verticalListSortingStrategy}>
        <div className="space-y-4 pl-12 border-l border-gray-100">
           {exp.tailored_bullets.map((b: any) => <SortableBullet key={b.id} bullet={b} expId={exp.id} promptOpenId={promptOpenId} setPromptOpenId={setPromptOpenId} promptText={promptText} setPromptText={setPromptText} handleRegenBullet={handleRegenBullet} refiningId={refiningId} />)}
           <button onClick={() => addBullet(exp.id)} className="text-[10px] font-bold uppercase tracking-widest text-gray-400 hover:text-orange-500 transition-colors flex items-center gap-1 mt-6"><Plus size={12} /> Add Point</button>
        </div>
      </SortableContext>
    </div>
  )
}

function SortableSkillCategory({ cat }: any) {
  const { updateField, toggleVisibility, deleteComponent, addSkill } = useCVStore();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: cat.id, data: { type: 'Category' } });
  
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1, position: 'relative' as const, zIndex: isDragging ? 20 : 1 };

  return (
    <div ref={setNodeRef} style={style} className={`border-b border-gray-200 pb-10 ${visibilityClass(cat.visible)}`}>
      <div className="flex items-center gap-4 mb-6">
        <div {...attributes} {...listeners} className="text-gray-300 hover:text-orange-500 transition-colors cursor-grab active:cursor-grabbing"><GripVertical size={18}/></div>
        <input className="font-bold text-lg text-black uppercase tracking-widest outline-none bg-transparent border-b border-transparent hover:border-gray-200 focus:border-black transition-colors rounded-none" value={cat.category} onChange={(e) => updateField(cat.id, 'category', e.target.value)} />
        <div className="flex gap-3 ml-auto">
          <button onClick={() => toggleVisibility(cat.id)} className="text-gray-300 hover:text-black transition-colors"><Eye size={16}/></button>
          <button onClick={() => deleteComponent(cat.id)} className="text-gray-300 hover:text-red-500 transition-colors"><Trash2 size={16}/></button>
        </div>
      </div>
      <SortableContext id={cat.id} items={cat.skills.map((s: any) => s.id)} strategy={rectSortingStrategy}>
        <div className="flex flex-wrap gap-3 items-center pl-8">
          {cat.skills.map((s: SkillItem) => <SortableSkill key={s.id} skill={s} catId={cat.id} />)}
          <button onClick={() => addSkill(cat.id)} className="p-2 border border-dashed border-gray-300 text-gray-400 hover:border-black hover:text-black transition-colors rounded-none"><Plus size={14}/></button>
        </div>
      </SortableContext>
    </div>
  );
}

function SortableBullet({ bullet, expId, promptOpenId, setPromptOpenId, promptText, setPromptText, handleRegenBullet, refiningId }: any) {
  const { updateField, deleteComponent, toggleVisibility } = useCVStore();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: bullet.id, data: { type: 'Bullet', expId } });
  
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1, zIndex: isDragging ? 10 : 1 };

  return (
    <div ref={setNodeRef} style={style} className={`flex items-start gap-4 relative ${visibilityClass(bullet.visible)}`}>
      <div {...attributes} {...listeners} className="mt-1 text-gray-300 hover:text-orange-500 transition-colors cursor-grab active:cursor-grabbing shrink-0"><GripVertical size={14} /></div>
      <div className="flex-1 flex flex-col gap-2">
        <textarea className="w-full text-sm text-gray-700 leading-relaxed outline-none resize-none min-h-[44px] overflow-hidden bg-transparent border-b border-transparent hover:border-gray-200 focus:border-black transition-colors rounded-none" value={bullet.text} onChange={(e) => updateField(bullet.id, 'text', e.target.value, expId)} onInput={(e) => { e.currentTarget.style.height = 'auto'; e.currentTarget.style.height = `${e.currentTarget.scrollHeight}px`; }} />
        {promptOpenId === bullet.id && (
          <div className="flex gap-4 items-center animate-in fade-in mt-2">
             <input autoFocus className="flex-1 text-sm border-b-2 border-orange-500 pb-1 focus:outline-none bg-transparent text-black rounded-none placeholder:text-gray-300 placeholder:italic" placeholder="Rewrite instruction..." value={promptText} onChange={e => setPromptText(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleRegenBullet(expId, bullet.id, bullet.text)} />
             <button onClick={() => { setPromptOpenId(null); setPromptText(""); }} className="text-gray-400 hover:text-red-500 transition-colors"><X size={14}/></button>
          </div>
        )}
      </div>
      <div className={`flex items-center gap-3 pt-1`}>
        <button onClick={() => setPromptOpenId(promptOpenId === bullet.id ? null : bullet.id)} disabled={refiningId === bullet.id} className={`text-xs font-bold uppercase tracking-widest hover:text-orange-500 transition-colors ${promptOpenId === bullet.id ? 'text-orange-500' : 'text-gray-300'}`}>{refiningId === bullet.id ? '...' : 'Fix'}</button>
        <button onClick={() => toggleVisibility(bullet.id, expId)} className="text-gray-300 hover:text-black transition-colors">{bullet.visible ? <Eye size={14}/> : <EyeOff size={14}/>}</button>
        <button onClick={() => deleteComponent(bullet.id, expId)} className="text-gray-300 hover:text-red-500 transition-colors"><Trash2 size={14}/></button>
      </div>
    </div>
  );
}

function SortableEducation({ edu }: any) {
  const { updateField, deleteComponent, toggleVisibility } = useCVStore();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: edu.id });
  
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 };

  return (
    <div ref={setNodeRef} style={style} className={`flex gap-6 items-start relative border-b border-gray-200 pb-6 ${visibilityClass(edu.visible)}`}>
      <div className="flex flex-col items-center gap-3 w-8 pt-1">
        <div {...attributes} {...listeners} className="text-gray-300 hover:text-orange-500 transition-colors cursor-grab active:cursor-grabbing"><GripVertical size={16}/></div>
        <button onClick={() => toggleVisibility(edu.id)} className="text-gray-300 hover:text-black transition-colors"><EyeOff size={16}/></button>
        <button onClick={() => deleteComponent(edu.id)} className="text-gray-300 hover:text-red-500 transition-colors"><Trash2 size={16}/></button>
      </div>
      <div className="flex-1 space-y-2 w-full">
        <input className="w-full font-bold text-lg text-black border-b border-transparent hover:border-gray-200 focus:border-black outline-none bg-transparent transition-colors rounded-none placeholder:text-gray-200" value={edu.school} onChange={(e) => updateField(edu.id, 'school', e.target.value)} placeholder="INSTITUTION" />
        <input className="w-full text-sm text-gray-500 border-b border-transparent hover:border-gray-200 focus:border-black outline-none bg-transparent transition-colors rounded-none placeholder:text-gray-200" value={edu.major} onChange={(e) => updateField(edu.id, 'major', e.target.value)} placeholder="DEGREE / MAJOR" />
      </div>
      <div className="shrink-0 w-32">
        <input className="w-full text-right font-mono text-xs uppercase tracking-widest text-black border-b border-transparent hover:border-gray-200 focus:border-black outline-none bg-transparent transition-colors rounded-none placeholder:text-gray-200" value={edu.dates} onChange={(e) => updateField(edu.id, 'dates', e.target.value)} placeholder="DATES" />
      </div>
    </div>
  );
}

function SortableSkill({ skill, catId }: any) {
  const { updateField, deleteComponent, toggleVisibility } = useCVStore();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: skill.id, data: { type: 'Skill', catId } });
  
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 };

  return (
    <div ref={setNodeRef} style={style} className={`flex items-center gap-1 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest transition-all border rounded-none ${skill.visible ? 'border-black text-black bg-white' : 'border-gray-200 text-gray-400 line-through bg-gray-50'}`}>
      <div {...attributes} {...listeners} className="text-gray-300 hover:text-orange-500 transition-colors cursor-grab active:cursor-grabbing pr-1"><GripVertical size={12} /></div>
      <input className="bg-transparent outline-none min-w-[60px] focus:min-w-[120px] transition-all text-ellipsis" value={skill.label} onChange={(e) => updateField(skill.id, 'label', e.target.value, catId)} />
      <button onClick={() => toggleVisibility(skill.id, catId)} className="text-gray-300 hover:text-orange-500 pl-1 transition-colors"><EyeOff size={10}/></button>
      <button onClick={() => deleteComponent(skill.id, catId)} className="text-gray-300 hover:text-red-500 pl-1 transition-colors"><X size={12}/></button>
    </div>
  );
}

function SortableHobby({ hobby, draftId }: any) {
  const { updateField, deleteComponent, toggleVisibility } = useCVStore();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: hobby.id });
  
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 };

  return (
    <div ref={setNodeRef} style={style} className={`flex items-center gap-1 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest transition-all border rounded-none ${hobby.visible ? 'border-black text-black bg-white' : 'border-gray-200 text-gray-400 line-through bg-gray-50'}`}>
      <div {...attributes} {...listeners} className="text-gray-300 hover:text-orange-500 transition-colors cursor-grab active:cursor-grabbing pr-1"><GripVertical size={12} /></div>
      <input className="bg-transparent outline-none min-w-[60px] focus:min-w-[120px] transition-all text-ellipsis" value={hobby.label} onChange={(e) => updateField(hobby.id, 'label', e.target.value, draftId)} />
      <button onClick={() => toggleVisibility(hobby.id, draftId)} className="text-gray-300 hover:text-orange-500 pl-1 transition-colors"><EyeOff size={10}/></button>
      <button onClick={() => deleteComponent(hobby.id, draftId)} className="text-gray-300 hover:text-red-500 pl-1 transition-colors"><X size={12}/></button>
    </div>
  );
}