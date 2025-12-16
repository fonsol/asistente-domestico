import React, { useState, useEffect } from 'react';

interface Props {
  onKeySelected: () => void;
  featureName: string;
}

const ApiKeySelector: React.FC<Props> = ({ onKeySelected, featureName }) => {
  const [hasKey, setHasKey] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    checkKey();
  }, []);

  const checkKey = async () => {
    const win = window as any;
    if (win.aistudio) {
      const selected = await win.aistudio.hasSelectedApiKey();
      setHasKey(selected);
      if (selected) onKeySelected();
    }
    setLoading(false);
  };

  const handleSelectKey = async () => {
    const win = window as any;
    if (win.aistudio) {
        try {
            await win.aistudio.openSelectKey();
            // Race condition mitigation: Assume success if no error thrown
            setHasKey(true);
            onKeySelected();
        } catch (e) {
            console.error("Selección de clave fallida/cancelada", e);
        }
    }
  };

  if (loading) return <div className="p-4 text-emerald-700">Verificando permisos...</div>;
  if (hasKey) return null; // Invisible if key exists

  return (
    <div className="flex flex-col items-center justify-center p-8 bg-emerald-50 border border-emerald-200 rounded-xl my-4">
      <div className="text-4xl mb-4 text-emerald-600"><i className="fas fa-key"></i></div>
      <h3 className="text-xl font-bold text-emerald-900 mb-2">Desbloquear {featureName}</h3>
      <p className="text-emerald-700 text-center mb-6 max-w-md">
        Para usar modelos de alta fidelidad como Veo e Imágenes Gemini 3 Pro, necesitas conectar la facturación de tu proyecto de Google Cloud.
      </p>
      <button 
        onClick={handleSelectKey}
        className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-6 rounded-full transition shadow-lg flex items-center gap-2"
      >
        <span>Seleccionar Clave API de Pago</span>
        <i className="fas fa-arrow-right"></i>
      </button>
      <a 
        href="https://ai.google.dev/gemini-api/docs/billing" 
        target="_blank" 
        rel="noreferrer"
        className="mt-4 text-sm text-emerald-600 underline"
      >
        Aprende sobre facturación
      </a>
    </div>
  );
};

export default ApiKeySelector;