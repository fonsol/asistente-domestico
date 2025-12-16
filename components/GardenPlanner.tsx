import React, { useState } from 'react';
import { generateDeepGardenPlan, findLocalNurseries, searchPlantInfo } from '../services/geminiService';
import ReactMarkdown from 'react-markdown';

const GardenPlanner: React.FC = () => {
  const [input, setInput] = useState('');
  const [result, setResult] = useState('');
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<'PLAN' | 'SEARCH' | 'MAPS'>('PLAN');
  const [grounding, setGrounding] = useState<any[]>([]);

  const handleAction = async () => {
    if (!input) return;
    setLoading(true);
    setResult('');
    setGrounding([]);

    try {
        if (mode === 'PLAN') {
            const plan = await generateDeepGardenPlan(input);
            setResult(plan);
        } else if (mode === 'SEARCH') {
            const res = await searchPlantInfo(input);
            setResult(res.text || "");
            setGrounding(res.grounding || []);
        } else if (mode === 'MAPS') {
            // Get location
            navigator.geolocation.getCurrentPosition(async (pos) => {
                const res = await findLocalNurseries(pos.coords.latitude, pos.coords.longitude, input);
                setResult(res.text || "");
                setGrounding(res.grounding || []);
                setLoading(false);
            }, (err) => {
                setResult("No se pudo acceder a la ubicación para Mapas.");
                setLoading(false);
            });
            return; // Return early to wait for callback
        }
    } catch (e) {
        setResult("Error procesando la solicitud.");
    }
    setLoading(false);
  };

  return (
    <div className="h-full flex flex-col space-y-4 p-4 overflow-hidden">
       <h2 className="text-2xl font-serif text-emerald-800 font-bold mb-2 flex items-center">
        <i className="fas fa-brain mr-2 text-emerald-600"></i> Planificación Profunda e Investigación
      </h2>

      <div className="flex gap-2">
         <button onClick={() => setMode('PLAN')} className={`flex-1 py-2 rounded-lg font-bold text-sm ${mode === 'PLAN' ? 'bg-emerald-600 text-white' : 'bg-white text-emerald-600'}`}>Pensamiento Profundo</button>
         <button onClick={() => setMode('SEARCH')} className={`flex-1 py-2 rounded-lg font-bold text-sm ${mode === 'SEARCH' ? 'bg-emerald-600 text-white' : 'bg-white text-emerald-600'}`}>Búsqueda Web</button>
         <button onClick={() => setMode('MAPS')} className={`flex-1 py-2 rounded-lg font-bold text-sm ${mode === 'MAPS' ? 'bg-emerald-600 text-white' : 'bg-white text-emerald-600'}`}>Buscar Local</button>
      </div>

      <div className="flex gap-2">
         <input 
            type="text" 
            value={input} 
            onChange={(e) => setInput(e.target.value)}
            className="flex-1 border-2 border-emerald-100 rounded-lg p-3 outline-none focus:border-emerald-400"
            placeholder={mode === 'PLAN' ? "Planifica una semana productiva o diseña un jardín complejo..." : mode === 'SEARCH' ? "Busca tendencias de diseño 2025..." : "Encuentra servicios cercanos"}
         />
         <button onClick={handleAction} disabled={loading} className="bg-emerald-600 text-white px-6 rounded-lg font-bold hover:bg-emerald-700 disabled:opacity-50">
            {loading ? <i className="fas fa-spinner fa-spin"></i> : <i className="fas fa-arrow-up"></i>}
         </button>
      </div>

      <div className="flex-1 overflow-y-auto bg-white rounded-xl shadow p-6 prose prose-emerald max-w-none">
         {loading && mode === 'PLAN' && (
             <div className="text-emerald-600 animate-pulse italic">
                Analizando con previsión y detalle constructivo... <br/>
                <span className="text-xs">Presupuesto de Pensamiento: 32k tokens</span>
             </div>
         )}
         <ReactMarkdown>{result}</ReactMarkdown>
         
         {grounding.length > 0 && (
            <div className="mt-6 border-t pt-4">
                <h4 className="text-sm font-bold text-gray-500 uppercase">Fuentes</h4>
                <div className="flex flex-wrap gap-2 mt-2">
                    {grounding.map((chunk, i) => {
                        if (chunk.web) {
                            return <a key={i} href={chunk.web.uri} target="_blank" rel="noreferrer" className="text-xs bg-blue-50 text-blue-600 px-2 py-1 rounded hover:underline">{chunk.web.title}</a>
                        }
                        if (chunk.maps) {
                             return <a key={i} href={chunk.maps.uri} target="_blank" rel="noreferrer" className="text-xs bg-green-50 text-green-600 px-2 py-1 rounded hover:underline"><i className="fas fa-map-marker-alt mr-1"></i>{chunk.maps.title}</a>
                        }
                        return null;
                    })}
                </div>
            </div>
         )}
      </div>
    </div>
  );
};

export default GardenPlanner;