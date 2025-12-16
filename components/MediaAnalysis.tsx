import React, { useState } from 'react';
import { analyzeGardenMedia, transcribeAudio } from '../services/geminiService';

const MediaAnalysis: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [analysis, setAnalysis] = useState('');
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<'VISUAL' | 'AUDIO'>('VISUAL');

  const handleAnalyze = async () => {
    if (!file) return;
    setLoading(true);
    try {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = async () => {
            const base64 = (reader.result as string).split(',')[1];
            let res = '';
            
            if (mode === 'VISUAL') {
                 res = await analyzeGardenMedia(base64, file.type, "Analiza esta escena de jardín. Identifica plantas, problemas de diseño y mejoras potenciales. Responde en español.");
            } else {
                 res = await transcribeAudio(base64, file.type);
            }
            setAnalysis(res);
            setLoading(false);
        };
    } catch (e) {
        setAnalysis("Error analizando el medio.");
        setLoading(false);
    }
  };

  return (
    <div className="h-full p-4 flex flex-col space-y-4">
       <h2 className="text-2xl font-serif text-emerald-800 font-bold mb-2">
        <i className="fas fa-microscope mr-2"></i> Inteligencia Multimedia
      </h2>

      <div className="flex space-x-4 mb-4">
          <button onClick={() => { setMode('VISUAL'); setFile(null); setAnalysis(''); }} className={`px-4 py-2 rounded-lg font-bold ${mode === 'VISUAL' ? 'bg-emerald-600 text-white' : 'bg-white text-emerald-600'}`}>
             <i className="fas fa-camera mr-2"></i>Foto/Video
          </button>
          <button onClick={() => { setMode('AUDIO'); setFile(null); setAnalysis(''); }} className={`px-4 py-2 rounded-lg font-bold ${mode === 'AUDIO' ? 'bg-emerald-600 text-white' : 'bg-white text-emerald-600'}`}>
             <i className="fas fa-microphone-alt mr-2"></i>Notas de Audio
          </button>
      </div>

      <div className="border-2 border-dashed border-emerald-300 rounded-xl p-8 text-center bg-emerald-50 hover:bg-emerald-100 transition">
          <input 
            type="file" 
            accept={mode === 'VISUAL' ? "image/*,video/*" : "audio/*"}
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="hidden"
            id="file-upload"
          />
          <label htmlFor="file-upload" className="cursor-pointer block w-full h-full">
             <i className={`fas ${file ? 'fa-check-circle text-emerald-600' : 'fa-cloud-upload-alt text-emerald-400'} text-5xl mb-2`}></i>
             <p className="text-emerald-800 font-bold">{file ? file.name : `Subir ${mode === 'VISUAL' ? 'Foto o Video' : 'Archivo de Audio'}`}</p>
          </label>
      </div>

      <button onClick={handleAnalyze} disabled={!file || loading} className="w-full bg-emerald-600 text-white py-3 rounded-xl font-bold hover:bg-emerald-700 disabled:opacity-50">
          {loading ? 'Analizando...' : 'Iniciar Análisis'}
      </button>

      {analysis && (
          <div className="bg-white p-6 rounded-xl shadow-md border border-emerald-100 flex-1 overflow-y-auto">
              <h3 className="font-bold text-emerald-800 mb-2">Análisis de Gemini:</h3>
              <p className="text-gray-700 whitespace-pre-wrap">{analysis}</p>
          </div>
      )}
    </div>
  );
};

export default MediaAnalysis;