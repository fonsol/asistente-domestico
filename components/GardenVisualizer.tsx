import React, { useState } from 'react';
import { generateGardenVisual, editGardenVisual } from '../services/geminiService';
import ApiKeySelector from './ApiKeySelector';

const GardenVisualizer: React.FC = () => {
  const [prompt, setPrompt] = useState('');
  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<'GENERATE' | 'EDIT'>('GENERATE');
  const [resolution, setResolution] = useState<'1K' | '2K' | '4K'>('1K');
  const [apiKey, setApiKey] = useState<string | null>(null);

  const handleGenerate = async () => {
    if (!prompt) return;
    if (!apiKey) {
      alert("Por favor selecciona una Clave API primero.");
      return;
    }
    setLoading(true);
    try {
      const img = await generateGardenVisual(prompt, resolution, apiKey);
      setGeneratedImage(img);
    } catch (error) {
      console.error(error);
      alert("Error al generar la imagen.");
    }
    setLoading(false);
  };

  const handleEdit = async () => {
    if (!prompt || !generatedImage) return;
    setLoading(true);
    try {
      // Stripping the prefix for the API
      const base64 = generatedImage.split(',')[1];
      const img = await editGardenVisual(base64, prompt, 'image/png');
      setGeneratedImage(img);
    } catch (error) {
      console.error(error);
      alert("Error al editar la imagen.");
    }
    setLoading(false);
  };

  return (
    <div className="h-full flex flex-col p-4 space-y-4 overflow-y-auto no-scrollbar">
      <h2 className="text-2xl font-serif text-emerald-800 font-bold mb-2">
        <i className="fas fa-palette mr-2"></i> Estudio de Visualización
      </h2>

      <div className="flex space-x-2 bg-emerald-100 p-1 rounded-lg w-fit">
        <button 
          onClick={() => setMode('GENERATE')}
          className={`px-4 py-2 rounded-md text-sm font-bold transition ${mode === 'GENERATE' ? 'bg-white text-emerald-700 shadow' : 'text-emerald-600 hover:bg-emerald-50'}`}
        >
          Generar Nuevo
        </button>
        <button 
          onClick={() => setMode('EDIT')}
          disabled={!generatedImage}
          className={`px-4 py-2 rounded-md text-sm font-bold transition ${mode === 'EDIT' ? 'bg-white text-emerald-700 shadow' : 'text-emerald-600 hover:bg-emerald-50 disabled:opacity-50'}`}
        >
          Editar Existente
        </button>
      </div>

      {mode === 'GENERATE' && !apiKey ? (
         <ApiKeySelector featureName="Pro Image Generation" onKeySelected={() => {
            // Re-check logic handled inside selector, but we need to know we are good to go.
            // Since we don't get the key string back (it's in process.env or system), we assume process.env.API_KEY is now valid for billing-backed calls
            // Actually, for client side key selection, we rely on the window.aistudio state. 
            // We set a dummy key to true to unblock the UI.
            setApiKey("SESSION_KEY"); 
         }} />
      ) : (
        <div className="flex flex-col gap-4">
           {mode === 'GENERATE' && (
             <div className="flex gap-4 items-center">
               <label className="text-sm font-bold text-emerald-700">Tamaño:</label>
               {(['1K', '2K', '4K'] as const).map(res => (
                 <button
                   key={res}
                   onClick={() => setResolution(res)}
                   className={`px-3 py-1 rounded border text-xs font-bold ${resolution === res ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-emerald-600 border-emerald-200'}`}
                 >
                   {res}
                 </button>
               ))}
             </div>
           )}

           <textarea 
             className="w-full border-2 border-emerald-100 rounded-xl p-3 focus:outline-none focus:border-emerald-400 text-emerald-900 placeholder-emerald-300"
             placeholder={mode === 'GENERATE' ? "Describe el jardín de tus sueños (ej. 'Un jardín zen japonés con un estanque koi y arces')..." : "¿Qué deberíamos cambiar? (ej. 'Añade una linterna de piedra junto al estanque')"}
             rows={3}
             value={prompt}
             onChange={(e) => setPrompt(e.target.value)}
           />
           
           <button
             onClick={mode === 'GENERATE' ? handleGenerate : handleEdit}
             disabled={loading}
             className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-6 rounded-xl shadow-md transition flex justify-center items-center"
           >
             {loading ? <i className="fas fa-spinner fa-spin mr-2"></i> : <i className="fas fa-magic mr-2"></i>}
             {loading ? 'Haciendo Magia...' : (mode === 'GENERATE' ? 'Generar Visual' : 'Aplicar Edición')}
           </button>
        </div>
      )}

      <div className="flex-1 bg-white border border-emerald-100 rounded-xl shadow-inner flex items-center justify-center overflow-hidden min-h-[300px] relative group">
        {generatedImage ? (
          <>
            <img src={generatedImage} alt="Diseño de Jardín" className="w-full h-full object-contain" />
            <a href={generatedImage} download="jardin_diseno.png" className="absolute bottom-4 right-4 bg-white/90 p-2 rounded-full text-emerald-600 hover:text-emerald-800 shadow opacity-0 group-hover:opacity-100 transition">
              <i className="fas fa-download"></i>
            </a>
          </>
        ) : (
          <div className="text-center text-emerald-200">
            <i className="fas fa-image text-6xl mb-4"></i>
            <p>Tu visualización aparecerá aquí.</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default GardenVisualizer;