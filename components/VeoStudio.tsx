import React, { useState } from 'react';
import { generateVeoVideo } from '../services/geminiService';
import ApiKeySelector from './ApiKeySelector';

const VeoStudio: React.FC = () => {
  const [prompt, setPrompt] = useState('');
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16'>('16:9');
  const [file, setFile] = useState<File | null>(null);
  const [zoom, setZoom] = useState(1);

  const handleGenerate = async () => {
    if (!apiKey) return;
    setLoading(true);
    setVideoUrl(null);
    try {
        let imageBytes = undefined;
        let imageMime = undefined;

        if (file) {
             const reader = new FileReader();
             reader.readAsDataURL(file);
             await new Promise<void>(resolve => {
                 reader.onload = () => resolve();
             });
             if (reader.result) {
                 imageBytes = (reader.result as string).split(',')[1];
                 imageMime = file.type;
             }
        }

      const url = await generateVeoVideo(prompt, apiKey, aspectRatio, imageBytes, imageMime);
      setVideoUrl(url);
    } catch (e) {
      console.error(e);
      alert("La generación de video falló. Por favor intenta de nuevo.");
    }
    setLoading(false);
  };

  return (
    <div className="h-full flex flex-col p-4 space-y-4 overflow-y-auto no-scrollbar">
      <h2 className="text-2xl font-serif text-teal-800 font-bold mb-2">
        <i className="fas fa-film mr-2"></i> Vista Previa Cinematográfica (Veo)
      </h2>

      {!apiKey ? (
         <ApiKeySelector featureName="Veo Video Generation" onKeySelected={() => setApiKey(process.env.API_KEY || 'SESSION_KEY')} />
      ) : (
         <div className="flex flex-col gap-4 bg-white p-4 rounded-xl border border-teal-100 shadow-sm">
            <div className="flex gap-4">
                 <button 
                    onClick={() => setAspectRatio('16:9')}
                    className={`flex-1 py-2 border rounded-lg ${aspectRatio === '16:9' ? 'bg-teal-600 text-white' : 'text-teal-600'}`}
                 >
                    Paisaje (16:9)
                 </button>
                 <button 
                    onClick={() => setAspectRatio('9:16')}
                    className={`flex-1 py-2 border rounded-lg ${aspectRatio === '9:16' ? 'bg-teal-600 text-white' : 'text-teal-600'}`}
                 >
                    Retrato (9:16)
                 </button>
            </div>

            <div>
                <label className="block text-sm font-bold text-teal-700 mb-1">Subir Imagen (Opcional - Para Animación)</label>
                <input 
                    type="file" 
                    accept="image/*"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                    className="w-full text-sm text-teal-600 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100"
                />
            </div>

            <textarea 
                value={prompt}
                onChange={e => setPrompt(e.target.value)}
                placeholder="Describe el movimiento de la cámara y la escena (ej. 'Vuelo de dron sobre un jardín de cabaña exuberante con luz matutina')"
                className="w-full border p-2 rounded-lg focus:ring-2 ring-teal-300 outline-none"
                rows={3}
            />

            <button 
                onClick={handleGenerate}
                disabled={loading}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 rounded-lg shadow-md transition disabled:opacity-50"
            >
                {loading ? 'Renderizando (Esto puede tardar un minuto)...' : 'Generar Video'}
            </button>
         </div>
      )}

      <div className="flex-1 bg-black rounded-xl overflow-hidden flex flex-col items-center justify-center min-h-[300px] relative group">
        {loading && <div className="text-white animate-pulse">Creando tu obra maestra cinematográfica...</div>}
        
        {!loading && videoUrl && (
            <div className="w-full h-full overflow-hidden relative">
                <div 
                    className="w-full h-full transition-transform duration-100"
                    style={{transform: `scale(${zoom})`, transformOrigin: 'center center'}}
                >
                    <video src={videoUrl} controls autoPlay loop className="w-full h-full object-contain" />
                </div>
                {/* Simple Zoom Controls */}
                <div className="absolute bottom-4 right-4 flex gap-2 bg-black/50 p-2 rounded-lg backdrop-blur z-10 opacity-0 group-hover:opacity-100 transition">
                     <button onClick={() => setZoom(Math.max(1, zoom - 0.5))} className="text-white hover:text-teal-400"><i className="fas fa-minus"></i></button>
                     <span className="text-white text-xs font-mono w-8 text-center">{zoom}x</span>
                     <button onClick={() => setZoom(Math.min(4, zoom + 0.5))} className="text-white hover:text-teal-400"><i className="fas fa-plus"></i></button>
                </div>
            </div>
        )}
        
        {!loading && !videoUrl && <div className="text-gray-500">La salida de video aparecerá aquí</div>}
      </div>
    </div>
  );
};

export default VeoStudio;