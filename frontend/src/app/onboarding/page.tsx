"use client";

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiClient } from '@/lib/api';

export default function Onboarding() {
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<'idle' | 'uploading' | 'enriching' | 'done'>('idle');
  const router = useRouter();

  const handleUpload = async () => {
    if (!file) return;
    setStatus('uploading');

    const formData = new FormData();
    formData.append('file', file);

    try {
      // 1. Ingest PDF
      await apiClient.post('/api/profile/ingest', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      // 2. Build Talent Graph
      setStatus('enriching');
      await apiClient.post('/api/profile/enrich');

      setStatus('done');
      setTimeout(() => router.push('/'), 1500); // Send back to main workspace
    } catch (error) {
      console.error("Onboarding failed", error);
      alert("Failed to process resume. Check backend logs.");
      setStatus('idle');
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white rounded-3xl shadow-xl p-10 border border-slate-100 text-center">
        <h1 className="text-4xl font-black text-slate-900 tracking-tighter mb-4">Taylor.</h1>
        <p className="text-slate-500 mb-8 font-medium">Welcome. Let's initialize your Talent Graph by analyzing your current CV.</p>

        {status === 'idle' ? (
          <div className="space-y-6">
            <div className="border-2 border-dashed border-slate-200 rounded-2xl p-8 transition-colors hover:border-blue-400">
              <input 
                type="file" 
                accept=".pdf" 
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
              />
            </div>
            <button
              onClick={handleUpload}
              disabled={!file}
              className="w-full py-4 bg-slate-900 text-white font-bold rounded-2xl hover:bg-blue-600 transition-all disabled:opacity-50"
            >
              Initialize Profile
            </button>
          </div>
        ) : (
          <div className="py-10 space-y-4">
            <div className="animate-spin w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full mx-auto"></div>
            <p className="text-slate-800 font-bold">
              {status === 'uploading' ? 'Extracting Shadow DNA...' : 'Architecting Talent Graph...'}
            </p>
            <p className="text-slate-400 text-xs uppercase tracking-widest font-bold animate-pulse">Groq Llama 3.3 70B Active</p>
          </div>
        )}
      </div>
    </main>
  );
}