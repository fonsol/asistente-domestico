import React, { useState } from 'react';
import { ActiveTab } from './types';
import GardenPlanner from './components/GardenPlanner';
import GardenVisualizer from './components/GardenVisualizer';
import VeoStudio from './components/VeoStudio';
import MediaAnalysis from './components/MediaAnalysis';
import LiveConsultant from './components/LiveConsultant';
import Garden3DStage from './components/Garden3DStage';
import GeneralChat from './components/GeneralChat';
import TodoList from './components/TodoList';
import HistoryLog from './components/HistoryLog';
import { speakText, getQuickTip } from './services/geminiService';

// Add a HOME state that isn't in the enum, or handle null
type AppMode = ActiveTab | 'HOME';

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<AppMode>('HOME');
  const [showTip, setShowTip] = useState(false);
  const [tip, setTip] = useState('');
  
  // Global Voice State
  const [voice, setVoice] = useState('Aoede'); // Default warm female

  const handleQuickTip = async () => {
    setShowTip(true);
    setTip("Pensando...");
    const t = await getQuickTip("creatividad y previsión");
    setTip(t);
  };

  const handleReadTip = async () => {
      if(!tip) return;
      const audioBuffer = await speakText(tip, voice);
      if (audioBuffer) {
        const ctx = new AudioContext();
        const buffer = await ctx.decodeAudioData(audioBuffer);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.start();
      }
  };

  const renderContent = () => {
    switch (activeTab) {
      case ActiveTab.CHAT: return <GeneralChat voice={voice} />;
      case ActiveTab.HISTORY: return <HistoryLog />;
      case ActiveTab.TODO: return <TodoList />;
      case ActiveTab.DESIGN: return <GardenPlanner />;
      case ActiveTab.VISUALIZE: return <GardenVisualizer />;
      case ActiveTab.MEDIA: return <MediaAnalysis />;
      case ActiveTab.VEO: return <VeoStudio />;
      case ActiveTab.CONSULT: return <LiveConsultant voice={voice} />;
      case ActiveTab.THREED: return <Garden3DStage />;
      default: return <Dashboard onNavigate={setActiveTab} />;
    }
  };

  return (
    <div className="flex h-screen bg-[#F0F4F4] text-slate-800 font-sans overflow-hidden">
      
      {/* Modern Sidebar (Only visible on Desktop when in specific tool, or merged) 
          For this redesign, we treat it as a Drawer or simplified rail when a tool is active.
      */}
      <div className={`hidden md:flex flex-col w-20 bg-teal-950 text-teal-100 shadow-2xl z-20 transition-all duration-300 ${activeTab === 'HOME' ? 'w-0 opacity-0 overflow-hidden' : 'w-20'}`}>
         <div className="p-4 flex justify-center border-b border-teal-800">
             <i className="fas fa-leaf text-2xl text-emerald-400"></i>
         </div>
         <div className="flex-1 flex flex-col gap-4 pt-4 items-center">
            {/* Quick Nav Icons */}
            <SidebarIcon icon="fa-home" active={false} onClick={() => setActiveTab('HOME')} tooltip="Inicio" />
            <SidebarIcon icon="fa-comments" active={activeTab === ActiveTab.CHAT} onClick={() => setActiveTab(ActiveTab.CHAT)} tooltip="Chat" />
            <SidebarIcon icon="fa-video" active={activeTab === ActiveTab.VEO} onClick={() => setActiveTab(ActiveTab.VEO)} tooltip="Veo Studio" />
            <SidebarIcon icon="fa-headset" active={activeTab === ActiveTab.CONSULT} onClick={() => setActiveTab(ActiveTab.CONSULT)} tooltip="Live" />
         </div>
      </div>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col relative overflow-hidden bg-gradient-to-br from-slate-50 to-emerald-50/30">
        
        {/* Universal Header / Back Navigation */}
        <header className="h-16 bg-white/80 backdrop-blur-md border-b border-slate-200 flex items-center justify-between px-6 z-10 shrink-0">
             <div className="flex items-center gap-4">
                 {activeTab !== 'HOME' && (
                     <button 
                        onClick={() => setActiveTab('HOME')}
                        className="w-10 h-10 rounded-full bg-slate-100 hover:bg-emerald-100 text-slate-600 hover:text-emerald-700 transition flex items-center justify-center group"
                        title="Volver al Inicio"
                     >
                         <i className="fas fa-arrow-left text-lg group-hover:-translate-x-1 transition-transform"></i>
                     </button>
                 )}
                 <h1 className="text-xl font-serif font-bold text-teal-900 tracking-tight">
                     {activeTab === 'HOME' ? 'Dream Garden AI' : getTitle(activeTab)}
                 </h1>
             </div>

             <div className="flex items-center gap-4">
                 {/* Voice Selector Widget */}
                 <div className="flex items-center gap-2 bg-slate-100 px-3 py-1.5 rounded-full border border-slate-200">
                     <i className="fas fa-microphone-lines text-teal-600 text-xs"></i>
                     <select 
                        value={voice} 
                        onChange={(e) => setVoice(e.target.value)}
                        className="bg-transparent text-xs font-bold text-slate-700 outline-none cursor-pointer"
                     >
                         <option value="Aoede">Voz: Aoede (Fem)</option>
                         <option value="Kore">Voz: Kore (Fem)</option>
                         <option value="Fenrir">Voz: Fenrir (Masc)</option>
                         <option value="Puck">Voz: Puck (Masc)</option>
                         <option value="Charon">Voz: Charon (Masc)</option>
                     </select>
                 </div>

                 <button onClick={handleQuickTip} className="text-emerald-600 hover:bg-emerald-50 p-2 rounded-full transition">
                     <i className="fas fa-lightbulb text-lg"></i>
                 </button>
             </div>
        </header>

        <div className="flex-1 overflow-hidden relative">
            {renderContent()}
        </div>

        {/* Quick Tip Toast */}
        {showTip && (
            <div className="absolute bottom-6 right-6 bg-white p-4 rounded-xl shadow-2xl border-l-4 border-emerald-500 max-w-sm animate-bounce-in z-50">
                <div className="flex justify-between items-start mb-2">
                    <h4 className="font-bold text-teal-800">Inspiración</h4>
                    <button onClick={() => setShowTip(false)} className="text-gray-400 hover:text-gray-600"><i className="fas fa-times"></i></button>
                </div>
                <p className="text-sm text-gray-600 mb-3">{tip}</p>
                {tip !== "Pensando..." && (
                    <button onClick={handleReadTip} className="text-xs bg-emerald-100 text-emerald-700 px-2 py-1 rounded hover:bg-emerald-200">
                        <i className="fas fa-volume-up mr-1"></i> Escuchar
                    </button>
                )}
            </div>
        )}
      </main>
    </div>
  );
};

// Helper Components
const SidebarIcon = ({icon, active, onClick, tooltip}: any) => (
    <button 
        onClick={onClick} 
        title={tooltip}
        className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all ${active ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-900/50' : 'text-teal-400 hover:bg-teal-900 hover:text-white'}`}
    >
        <i className={`fas ${icon}`}></i>
    </button>
);

const Dashboard = ({onNavigate}: {onNavigate: (tab: ActiveTab) => void}) => {
    return (
        <div className="h-full overflow-y-auto p-6 md:p-10 no-scrollbar">
            <div className="max-w-6xl mx-auto">
                <div className="mb-10 text-center md:text-left">
                    <h2 className="text-4xl font-serif font-bold text-teal-950 mb-2">Diseña tu Espacio Soñado</h2>
                    <p className="text-slate-500 max-w-2xl">Selecciona una herramienta para comenzar tu viaje de diseño, visualización y planificación.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                    <MenuCard 
                        title="Chat & Redacción" 
                        desc="Asistente de texto y generador de artículos" 
                        icon="fa-comments" 
                        color="bg-indigo-100 text-indigo-600"
                        onClick={() => onNavigate(ActiveTab.CHAT)}
                    />
                    <MenuCard 
                        title="Consultora en Vivo" 
                        desc="Voz y Video en tiempo real" 
                        icon="fa-headset" 
                        color="bg-rose-100 text-rose-600"
                        onClick={() => onNavigate(ActiveTab.CONSULT)}
                    />
                    <MenuCard 
                        title="Estudio Visual" 
                        desc="Generación de imágenes 4K" 
                        icon="fa-image" 
                        color="bg-emerald-100 text-emerald-600"
                        onClick={() => onNavigate(ActiveTab.VISUALIZE)}
                    />
                     <MenuCard 
                        title="Estudio Veo" 
                        desc="Generación de Video Cinematográfico" 
                        icon="fa-video" 
                        color="bg-purple-100 text-purple-600"
                        onClick={() => onNavigate(ActiveTab.VEO)}
                    />
                    <MenuCard 
                        title="Planificador" 
                        desc="Investigación profunda y mapas" 
                        icon="fa-brain" 
                        color="bg-sky-100 text-sky-600"
                        onClick={() => onNavigate(ActiveTab.DESIGN)}
                    />
                    <MenuCard 
                        title="Análisis Multimedia" 
                        desc="Entender fotos y audio" 
                        icon="fa-eye" 
                        color="bg-amber-100 text-amber-600"
                        onClick={() => onNavigate(ActiveTab.MEDIA)}
                    />
                     <MenuCard 
                        title="Escenario 3D" 
                        desc="Visualización espacial interactiva" 
                        icon="fa-cube" 
                        color="bg-slate-100 text-slate-600"
                        onClick={() => onNavigate(ActiveTab.THREED)}
                    />
                     <MenuCard 
                        title="Tareas" 
                        desc="Gestión de proyectos" 
                        icon="fa-check-square" 
                        color="bg-teal-100 text-teal-600"
                        onClick={() => onNavigate(ActiveTab.TODO)}
                    />
                     <MenuCard 
                        title="Historial" 
                        desc="Registro de interacciones" 
                        icon="fa-history" 
                        color="bg-gray-100 text-gray-600"
                        onClick={() => onNavigate(ActiveTab.HISTORY)}
                    />
                </div>
            </div>
        </div>
    );
};

const MenuCard = ({title, desc, icon, color, onClick}: any) => (
    <button 
        onClick={onClick}
        className="flex flex-col items-start p-6 bg-white rounded-2xl shadow-sm border border-slate-100 hover:shadow-xl hover:-translate-y-1 transition-all duration-300 group text-left h-full"
    >
        <div className={`w-12 h-12 rounded-xl flex items-center justify-center text-xl mb-4 ${color} group-hover:scale-110 transition-transform`}>
            <i className={`fas ${icon}`}></i>
        </div>
        <h3 className="text-lg font-bold text-slate-800 mb-1">{title}</h3>
        <p className="text-sm text-slate-500 leading-relaxed">{desc}</p>
        <div className="mt-auto pt-4 flex items-center text-xs font-bold uppercase tracking-wider opacity-0 group-hover:opacity-100 transition-opacity" style={{color: color.split(' ')[1]}}>
            Abrir <i className="fas fa-arrow-right ml-2"></i>
        </div>
    </button>
);

const getTitle = (tab: ActiveTab) => {
    switch(tab) {
        case ActiveTab.CHAT: return "Chat Inteligente";
        case ActiveTab.CONSULT: return "Consultora Live";
        case ActiveTab.DESIGN: return "Planificación";
        case ActiveTab.VISUALIZE: return "Estudio de Imagen";
        case ActiveTab.VEO: return "Estudio de Video";
        case ActiveTab.MEDIA: return "Análisis";
        case ActiveTab.THREED: return "Entorno 3D";
        case ActiveTab.TODO: return "Tareas";
        case ActiveTab.HISTORY: return "Historial";
        default: return "App";
    }
}

export default App;