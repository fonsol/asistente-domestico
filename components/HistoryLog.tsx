import React, { useState, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';

interface Message {
    role: 'user' | 'model';
    text: string;
    timestamp: number;
    grounding?: any[];
}

const HistoryLog: React.FC = () => {
  const [history, setHistory] = useState<Message[]>([]);

  useEffect(() => {
    const saved = localStorage.getItem('chat_history');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
            setHistory(parsed);
        }
      } catch (e) {
        console.error("Error loading history", e);
      }
    }
  }, []);

  const clearHistory = () => {
      if(confirm("¿Estás seguro de eliminar permanentemente el historial?")) {
          localStorage.removeItem('chat_history');
          setHistory([]);
      }
  };

  const downloadHistory = () => {
      const text = history.map(m => `[${new Date(m.timestamp || Date.now()).toLocaleString()}] ${m.role ? m.role.toUpperCase() : 'UNKNOWN'}: ${m.text || ''}`).join('\n\n');
      const blob = new Blob([text], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'historial_asistente.txt';
      a.click();
  };

  return (
    <div className="h-full flex flex-col p-4 bg-slate-50 overflow-hidden">
      <div className="flex justify-between items-center mb-4">
         <h2 className="text-2xl font-serif text-emerald-800 font-bold">
            <i className="fas fa-history mr-2"></i> Historial de Interacciones
         </h2>
         <div className="flex gap-2">
             <button onClick={downloadHistory} className="text-emerald-600 hover:text-emerald-800 px-3 py-1 border border-emerald-200 rounded text-sm transition">
                <i className="fas fa-download mr-1"></i> Exportar
             </button>
             <button onClick={clearHistory} className="text-red-400 hover:text-red-600 px-3 py-1 border border-red-200 rounded text-sm transition">
                <i className="fas fa-trash mr-1"></i> Limpiar
             </button>
         </div>
      </div>

      <div className="flex-1 overflow-y-auto space-y-4 p-2 no-scrollbar">
        {history.length === 0 ? (
            <div className="text-center text-gray-400 mt-20">
                <i className="fas fa-book-open text-5xl mb-4 opacity-20"></i>
                <p>No hay historial guardado aún.</p>
            </div>
        ) : (
            history.map((msg, idx) => (
                <div key={idx} className={`p-4 rounded-lg border ${msg.role === 'user' ? 'bg-white border-emerald-100 ml-8' : 'bg-slate-100 border-gray-200 mr-8'}`}>
                    <div className="flex justify-between items-center mb-2">
                        <span className={`text-xs font-bold uppercase ${msg.role === 'user' ? 'text-emerald-600' : 'text-slate-600'}`}>
                            {msg.role === 'user' ? 'Tú' : 'Asistente'}
                        </span>
                        <span className="text-[10px] text-gray-400">
                            {msg.timestamp ? new Date(msg.timestamp).toLocaleString() : ''}
                        </span>
                    </div>
                    <div className="prose prose-sm max-w-none text-gray-700">
                        <ReactMarkdown>{msg.text || ''}</ReactMarkdown>
                    </div>
                     {/* Show saved sources if any */}
                     {msg.grounding && msg.grounding.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-gray-200/50">
                            <span className="text-[10px] font-bold text-gray-400 mr-2">FUENTES:</span>
                            {msg.grounding.map((g: any, i: number) => g.web ? (
                                <a key={i} href={g.web.uri} target="_blank" className="text-[10px] text-blue-500 hover:underline mr-2">{g.web.title}</a>
                            ) : null)}
                        </div>
                    )}
                </div>
            ))
        )}
      </div>
    </div>
  );
};

export default HistoryLog;