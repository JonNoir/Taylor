"use client";
import { useCVStore } from '@/store/useCVStore';

export default function GenerationProgress() {
  const { generationStage, generationProgress } = useCVStore();

  return (
    <div className="flex flex-col items-center justify-center min-h-[400px] w-full max-w-md mx-auto">
      <div className="w-16 h-16 mb-8 relative">
        <div className="absolute inset-0 border-4 border-slate-100 rounded-full"></div>
        <div className="absolute inset-0 border-4 border-blue-600 rounded-full border-t-transparent animate-spin"></div>
      </div>
      <h2 className="text-xl font-semibold text-slate-800 mb-2">
        {generationStage || "Initializing Taylor Engine..."}
      </h2>
      <div className="w-full mt-6">
        <div className="flex justify-between text-xs font-medium text-slate-400 mb-2 uppercase tracking-wider">
          <span>Progress</span>
          <span>{generationProgress}%</span>
        </div>
        <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
          <div 
            className="h-full bg-blue-600 rounded-full transition-all duration-300 ease-out"
            style={{ width: `${generationProgress}%` }}
          />
        </div>
      </div>
    </div>
  );
}