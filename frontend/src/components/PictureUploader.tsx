"use client";

import { useState, useCallback } from 'react';
import Cropper from 'react-easy-crop';
import { Camera, Upload, X, Loader2 } from 'lucide-react';
import { useCVStore } from '@/store/useCVStore';
import { taylorApi } from '@/lib/api';

// Helper to extract the cropped image using HTML5 Canvas
const createImage = (url: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener('load', () => resolve(image));
    image.addEventListener('error', (error) => reject(error));
    image.src = url;
  });

async function getCroppedImg(imageSrc: string, pixelCrop: any): Promise<Blob | null> {
  const image = await createImage(imageSrc);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  if (!ctx) return null;

  canvas.width = pixelCrop.width;
  canvas.height = pixelCrop.height;

  ctx.drawImage(
    image,
    pixelCrop.x,
    pixelCrop.y,
    pixelCrop.width,
    pixelCrop.height,
    0,
    0,
    pixelCrop.width,
    pixelCrop.height
  );

  return new Promise((resolve) => {
    canvas.toBlob((file) => resolve(file), 'image/jpeg', 0.95);
  });
}

export default function PictureUploader() {
  const { draft, updateField } = useCVStore();
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const[croppedAreaPixels, setCroppedAreaPixels] = useState(null);
  const [isUploading, setIsUploading] = useState(false);

  const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      let imageDataUrl = await readFile(file);
      setImageSrc(imageDataUrl);
    }
  };

  const readFile = (file: File): Promise<string> => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.addEventListener('load', () => resolve(reader.result as string), false);
      reader.readAsDataURL(file);
    });
  };

  const onCropComplete = useCallback((croppedArea: any, croppedAreaPixels: any) => {
    setCroppedAreaPixels(croppedAreaPixels);
  },[]);

  const handleSave = async () => {
    if (!imageSrc || !croppedAreaPixels) return;
    setIsUploading(true);
    
    try {
      const croppedImageBlob = await getCroppedImg(imageSrc, croppedAreaPixels);
      if (!croppedImageBlob) throw new Error("Canvas crop failed");

      // Create a unique filename for the backend
      const filename = `profile_${Date.now()}.jpg`;
      const fileToUpload = new File([croppedImageBlob], filename, { type: 'image/jpeg' });

      // Upload to FastAPI backend
      const response = await taylorApi.uploadPicture(fileToUpload);
      
      if (response.status === 'success') {
        // Update store with new filename. Typst will instantly see this and recompile!
        updateField('header', 'picture', response.filename);
        setImageSrc(null); // Close modal
      }
    } catch (e) {
      console.error("Upload failed:", e);
      alert("Failed to upload picture.");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <>
      {/* TRIGGER BUTTON (Sleek Avatar Placeholder) */}
      <div className="relative group cursor-pointer w-16 h-16 rounded-full bg-slate-100 border-2 border-dashed border-slate-300 hover:border-blue-500 flex items-center justify-center overflow-hidden transition-colors">
        <Camera size={20} className="text-slate-400 group-hover:text-blue-500 transition-colors" />
        <input 
          type="file" 
          accept="image/*" 
          onChange={onFileChange} 
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
        {/* If picture isn't default, show a small indicator */}
        {draft?.header.picture && draft.header.picture !== 'profile.jpg' && (
          <div className="absolute inset-0 bg-blue-500/10 flex items-center justify-center">
             <span className="text-[8px] font-bold text-blue-700 bg-white/80 px-1 rounded">SET</span>
          </div>
        )}
      </div>

      {/* CROPPER MODAL */}
      {imageSrc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/80 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col">
            
            <div className="flex items-center justify-between p-4 border-b border-slate-100">
              <h3 className="font-bold text-slate-800">Reframe Picture</h3>
              <button onClick={() => setImageSrc(null)} className="p-1 text-slate-400 hover:text-slate-600 bg-slate-100 rounded-full"><X size={16} /></button>
            </div>

            <div className="relative w-full h-80 bg-slate-900">
              <Cropper
                image={imageSrc}
                crop={crop}
                zoom={zoom}
                aspect={1} // Force square crop for CVs
                cropShape="round" // Visual guide
                showGrid={false}
                onCropChange={setCrop}
                onCropComplete={onCropComplete}
                onZoomChange={setZoom}
              />
            </div>

            <div className="p-4 space-y-4">
              <div className="flex items-center gap-4">
                <span className="text-xs font-bold text-slate-400">ZOOM</span>
                <input
                  type="range"
                  value={zoom}
                  min={1}
                  max={3}
                  step={0.1}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="flex-1 accent-blue-600"
                />
              </div>

              <button
                onClick={handleSave}
                disabled={isUploading}
                className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl flex items-center justify-center gap-2 transition-all disabled:opacity-50"
              >
                {isUploading ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
                {isUploading ? 'Processing...' : 'Apply Picture'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}