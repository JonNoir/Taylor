"use client";

import { useCVStore } from '@/store/useCVStore';
import { Experience, Bullet } from '@/lib/types';
import { Plus, Trash2, RotateCcw, Building2, Briefcase, Calendar } from 'lucide-react';

export default function ReviewEditor() {
  const { 
    draft, 
    updateTitle, 
    updateSummary, 
    updateBullet, 
    restoreBullet,
    updateExperienceMeta,
    addBullet,
    deleteBullet 
  } = useCVStore();

  if (!draft) return null;

  return (
    <div className="flex flex-col space-y-12 pb-32">
      {/* 1. HEADER SECTION */}
      <section className="space-y-6">
        <div className="space-y-2">
          <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">Aspirational Title</h3>
          <input
            type="text"
            className="w-full text-4xl font-bold text-slate-900 border-b border-transparent hover:border-slate-200 focus:border-blue-500 focus:bg-white outline-none transition-all pb-2 bg-transparent"
            value={draft.meta.aspirational_title}
            onChange={(e) => updateTitle(e.target.value)}
            placeholder="e.g. Senior Product Designer"
          />
        </div>
        
        <div className="space-y-2">
          <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">Executive Summary</h3>
          <textarea
            className="w-full text-slate-600 leading-relaxed border border-transparent hover:border-slate-200 focus:border-blue-500 focus:bg-white focus:shadow-sm outline-none transition-all p-3 h-36 resize-none rounded-xl bg-transparent"
            value={draft.profile.summary}
            onChange={(e) => updateSummary(e.target.value)}
            placeholder="Describe your professional essence..."
          />
        </div>
      </section>

      {/* 2. EXPERIENCE SECTION */}
      <section className="space-y-8">
        <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">Tailored Experience</h3>
        
        {draft.experiences.map((exp: Experience, expIdx: number) => {
          const currentExpId = exp.id;
          
          return (
            <div key={currentExpId} className="group relative bg-white border border-slate-200 rounded-2xl p-8 shadow-sm hover:shadow-md transition-all">
              
              {/* JOB METADATA EDITING */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-slate-400 focus-within:text-blue-500">
                    <Briefcase size={16} />
                    <input 
                      className="flex-1 font-bold text-slate-900 bg-transparent border-b border-transparent hover:border-slate-200 focus:border-blue-500 outline-none transition-colors"
                      value={exp.role}
                      onChange={(e) => updateExperienceMeta(currentExpId, 'role', e.target.value)}
                      placeholder="Role Title"
                    />
                  </div>
                  <div className="flex items-center gap-2 text-slate-400 focus-within:text-blue-500">
                    <Building2 size={16} />
                    <input 
                      className="flex-1 text-sm font-medium text-slate-600 bg-transparent border-b border-transparent hover:border-slate-200 focus:border-blue-500 outline-none transition-colors"
                      value={exp.company}
                      onChange={(e) => updateExperienceMeta(currentExpId, 'company', e.target.value)}
                      placeholder="Company Name"
                    />
                  </div>
                </div>
                <div className="flex items-start md:justify-end gap-2 text-slate-400 focus-within:text-blue-500">
                  <Calendar size={14} className="mt-1" />
                  <input 
                    className="text-sm font-mono text-slate-500 bg-transparent border-b border-transparent hover:border-slate-200 focus:border-blue-500 outline-none transition-colors md:text-right w-full max-w-[180px]"
                    value={exp.dates}
                    onChange={(e) => updateExperienceMeta(currentExpId, 'dates', e.target.value)}
                    placeholder="Dates"
                  />
                </div>
              </div>

              {/* BULLETS LIST */}
              <div className="space-y-3">
                {exp.tailored_bullets.map((bullet, bIdx: number) => (
                  <div key={bullet.id} className="relative group/bullet flex items-start gap-3">
                    <div className="mt-2.5 w-1.5 h-1.5 rounded-full bg-blue-400 shrink-0" />
                    
                    <textarea
                      className="flex-1 text-sm text-slate-700 bg-transparent border border-transparent hover:bg-slate-50 focus:bg-blue-50/50 focus:border-blue-100 rounded-lg p-2 transition-all resize-none min-h-[50px] outline-none"
                      value={bullet.text}
                      onChange={(e) => updateBullet(currentExpId, bIdx, e.target.value)}
                      placeholder="Enter a tailored achievement..."
                    />
                    
                    {/* ACTIONS: DELETE & UNDO */}
                    <div className="flex flex-col opacity-0 group-hover/bullet:opacity-100 transition-opacity gap-1">
                      <button
                        onClick={() => deleteBullet(currentExpId, bIdx)}
                        className="p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                        title="Remove Bullet"
                      >
                        <Trash2 size={14} />
                      </button>

                      {bullet.text !== bullet._original && bullet._original && (
                        <button
                          onClick={() => restoreBullet(currentExpId, bIdx)}
                          className="p-1.5 text-slate-300 hover:text-blue-500 hover:bg-blue-50 rounded-lg transition-colors"
                          title="Restore AI Version"
                        >
                          <RotateCcw size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}

                {/* ADD BULLET BUTTON */}
                <button
                  onClick={() => addBullet(currentExpId)}
                  className="flex items-center gap-2 mt-4 text-[11px] font-bold text-blue-600 hover:text-blue-700 hover:bg-blue-50 px-3 py-2 rounded-lg transition-all"
                >
                  <Plus size={14} /> ADD BULLET
                </button>
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}