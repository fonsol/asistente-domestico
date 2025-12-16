import React, { useState, useEffect, useRef } from 'react';
import { sendChatMessage, transcribeAudio, speakText, generateChatImage } from '../services/geminiService';
import { analyzeWithWitAi, WitResponse } from '../services/witService';
import ReactMarkdown from 'react-markdown';
import GardenVisualizer from './GardenVisualizer'; 

interface Message {
    role: 'user' | 'model';
    text: string;
    timestamp: number;
    grounding?: any[]; // For search sources
    imageUrl?: string; // Generated Hero image (Legacy/Top)
    witData?: WitResponse | null; // Added for Wit.ai data
}

interface Props {
    voice: string;
}

const GeneralChat: React.FC<Props> = ({ voice }) => {
    const [messages, setMessages] = useState<Message[]>([]);
    const [input, setInput] = useState('');
    const [loading, setLoading] = useState(false);
    const [processingImages, setProcessingImages] = useState(false);
    const [recording, setRecording] = useState(false);
    const [playingAudio, setPlayingAudio] = useState<number | null>(null); // Index of message playing
    
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const audioChunksRef = useRef<Blob[]>([]);
    const audioContextRef = useRef<AudioContext | null>(null);
    const currentSourceRef = useRef<AudioBufferSourceNode | null>(null);

    // Initial Greeting Message Constant
    const INITIAL_MSG: Message = {
        role: 'model',
        text: 'Hola. Soy tu Editor SEO impulsado por Nano Banana. Pídeme un artículo y generaré una imagen realista ("Cava") y texto optimizado automáticamente con fotos intercaladas si es necesario. ¿Sobre qué tema escribimos hoy?',
        timestamp: Date.now()
    };

    // Load history on mount
    useEffect(() => {
        const saved = localStorage.getItem('chat_history');
        if (saved) {
            try {
                setMessages(JSON.parse(saved));
            } catch (e) {
                console.error("Error loading chat history", e);
                setMessages([INITIAL_MSG]);
            }
        } else {
            setMessages([INITIAL_MSG]);
        }
    }, []);

    // Scroll to bottom
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, processingImages]);

    // Save history whenever it changes - CRITICAL FIX FOR WHITE SCREEN
    useEffect(() => {
        if (messages.length > 0) {
            try {
                localStorage.setItem('chat_history', JSON.stringify(messages));
            } catch (e) {
                console.warn("Storage Quota Exceeded: History not saved to prevent crash.", e);
                // Optionally allow logic to trim history here, but for now just preventing the crash is key.
            }
        }
    }, [messages]);

    // Voice Recording Logic
    const handleMicClick = async () => {
        if (recording) {
            // Stop Recording
            if (mediaRecorderRef.current) {
                mediaRecorderRef.current.stop();
            }
        } else {
            // Start Recording
            try {
                const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                const mediaRecorder = new MediaRecorder(stream);
                mediaRecorderRef.current = mediaRecorder;
                audioChunksRef.current = [];

                mediaRecorder.ondataavailable = (event) => {
                    if (event.data.size > 0) {
                        audioChunksRef.current.push(event.data);
                    }
                };

                mediaRecorder.onstop = async () => {
                    setRecording(false);
                    setLoading(true); // Show loading while transcribing
                    
                    const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
                    const reader = new FileReader();
                    reader.readAsDataURL(audioBlob);
                    reader.onloadend = async () => {
                        const base64String = (reader.result as string).split(',')[1];
                        try {
                            // Using the existing transcribeAudio service
                            const text = await transcribeAudio(base64String, 'audio/webm');
                            if (text) {
                                setInput(prev => (prev ? prev + " " + text : text));
                            }
                        } catch (e) {
                            console.error("Transcription error", e);
                            alert("Error al transcribir el audio.");
                        }
                        setLoading(false);
                    };

                    // Stop all tracks to release mic
                    stream.getTracks().forEach(track => track.stop());
                };

                mediaRecorder.start();
                setRecording(true);
            } catch (e) {
                console.error("Mic access error", e);
                alert("No se pudo acceder al micrófono.");
            }
        }
    };

    // Text-to-Speech Logic
    const handleSpeak = async (text: string, index: number) => {
        if (playingAudio === index) {
            // Stop if already playing this one
            if (audioContextRef.current) {
                audioContextRef.current.close();
                audioContextRef.current = null;
            }
            setPlayingAudio(null);
            return;
        }

        // Stop any currently playing
        if (audioContextRef.current) {
            audioContextRef.current.close();
            audioContextRef.current = null;
        }

        setPlayingAudio(index);
        
        try {
            // Remove markdown syntax for cleaner speech
            const cleanText = text.replace(/!\[.*?\]\(.*?\)/g, '').replace(/[*#_`]/g, '');
            // Pass global voice
            const audioData = await speakText(cleanText.substring(0, 500), voice); 
            if (audioData) {
                const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
                audioContextRef.current = ctx;
                
                const buffer = await ctx.decodeAudioData(audioData);
                const source = ctx.createBufferSource();
                source.buffer = buffer;
                source.connect(ctx.destination);
                currentSourceRef.current = source;
                
                source.onended = () => {
                    setPlayingAudio(null);
                    audioContextRef.current = null;
                };
                
                source.start(0);
            }
        } catch (e) {
            console.error("TTS Error", e);
            setPlayingAudio(null);
        }
    };

    const handleSend = async () => {
        if (!input.trim()) return;

        // Check for deactivation command
        if (input.toLowerCase().includes('desactívate') || input.toLowerCase().includes('desactivar') || input.toLowerCase().includes('apágate')) {
             const userMsg: Message = { role: 'user', text: input, timestamp: Date.now() };
             const goodbyeMsg: Message = { role: 'model', text: 'Entendido. Desactivando sesión y volviendo al inicio... ¡Hasta pronto!', timestamp: Date.now() };
             
             const newHistory = [...messages, userMsg, goodbyeMsg];
             setMessages(newHistory);
             setInput('');
             
             // Deactivate Logic
             setTimeout(() => {
                 setMessages([INITIAL_MSG]); 
             }, 2000);
             return;
        }

        // --- WIT.AI INTEGRATION ---
        // Analyze the user intent *before* sending to Gemini to display metadata
        let witResult: WitResponse | null = null;
        try {
            witResult = await analyzeWithWitAi(input);
        } catch (err) {
            console.warn("Wit.ai analysis failed", err);
        }

        const userMsg: Message = { 
            role: 'user', 
            text: input, 
            timestamp: Date.now(),
            witData: witResult 
        };
        
        const previousMessages = [...messages];
        setMessages(prev => [...prev, userMsg]);
        setInput('');
        setLoading(true);

        try {
            // DETECT HERO IMAGE INTENT (Top of message)
            const imageKeywords = [
                'foto', 'fotos', 'imagen', 'imágenes', 'visual', 'visuales', 
                'dibuja', 'ilustra', 'generar', 'crea', 'artículo', 'blog', 'post'
            ];
            
            const lowerInput = input.toLowerCase();
            const needsHeroImage = imageKeywords.some(keyword => lowerInput.includes(keyword));

            const historyForApi = previousMessages.map(m => ({
                role: m.role,
                parts: [{ text: m.text }]
            }));

            // 1. Start Text Generation & Hero Image Gen (if applicable)
            let heroImageUrl = undefined;
            let textResult = { text: '', grounding: [] as any[] };

            if (needsHeroImage) {
                const [chatRes, imgRes] = await Promise.all([
                    sendChatMessage(historyForApi, input),
                    generateChatImage(input) // Hero image
                ]);
                textResult = chatRes;
                heroImageUrl = imgRes || undefined;
            } else {
                textResult = await sendChatMessage(historyForApi, input);
            }

            // 2. DETECT INLINE IMAGE PLACEHOLDERS {{IMAGE: prompt}}
            let finalText = textResult.text || ""; // Ensure not undefined
            const imageRegex = /\{\{IMAGE: (.*?)\}\}/g;
            const matches = [...finalText.matchAll(imageRegex)];

            if (matches.length > 0) {
                setProcessingImages(true);
                
                // Show intermediate state with placeholders
                const tempMsg: Message = { 
                    role: 'model', 
                    text: finalText + "\n\n*(Generando imágenes adicionales para el artículo...)*", 
                    timestamp: Date.now(),
                    grounding: textResult.grounding,
                    imageUrl: heroImageUrl
                };
                setMessages(prev => [...prev, tempMsg]);

                // Generate inline images concurrently
                const replacements = await Promise.all(matches.map(async (match) => {
                    const prompt = match[1];
                    // Clean prompt for safety in alt tag
                    const safePrompt = prompt.replace(/[\[\]]/g, '');
                    
                    const b64 = await generateChatImage(prompt);
                    
                    return { 
                        original: match[0], 
                        // We construct a standard markdown image. 
                        replacement: b64 
                            ? `\n\n![${safePrompt}](${b64})\n*${safePrompt}*\n\n` 
                            : `*(No se pudo generar imagen: ${safePrompt})*` 
                    };
                }));

                // Apply replacements safely
                replacements.forEach(rep => {
                    // Use callback in replace to avoid special char issues in the replacement string (like $)
                    finalText = finalText.replace(rep.original, () => rep.replacement);
                });
                
                // Update the message with final text including images
                setMessages(prev => {
                    const updated = [...prev];
                    const lastIdx = updated.length - 1;
                    // Ensure we are updating the right message (the one we just added)
                    if (updated[lastIdx] && updated[lastIdx].role === 'model') {
                        updated[lastIdx] = {
                            ...updated[lastIdx],
                            text: finalText
                        };
                    }
                    return updated;
                });
                setProcessingImages(false);

            } else {
                // No inline images, just add message normally
                const modelMsg: Message = { 
                    role: 'model', 
                    text: finalText, 
                    timestamp: Date.now(),
                    grounding: textResult.grounding,
                    imageUrl: heroImageUrl
                };
                setMessages(prev => [...prev, modelMsg]);
            }

        } catch (e: any) {
            console.error("Chat Error:", e);
            let errorText = "Lo siento, tuve un problema al procesar tu mensaje.";
            if (e.message) errorText += ` (${e.message})`;
            setMessages(prev => [...prev, { role: 'model', text: errorText, timestamp: Date.now() }]);
        }
        setLoading(false);
    };

    const handleClear = () => {
        if (confirm("¿Estás seguro de borrar la vista actual?")) {
            setMessages([INITIAL_MSG]);
        }
    };

    const handleShare = (msg: Message) => {
        const shareText = `${msg.text}\n\nGenerado por Asistente Creativo Integral`;
        navigator.clipboard.writeText(shareText);
        alert("Texto copiado al portapapeles para compartir en redes.");
    };

    // Mock function to simulate sending to studio (Cava)
    const handleEditInStudio = (imgUrl: string) => {
       alert("Imagen enviada al Estudio Visual (Visualización) para edición avanzada. Cambia a la pestaña 'Visualización' para editarla.");
    };

    return (
        <div className="h-full flex flex-col bg-white overflow-hidden">
            {/* Header */}
            <div className="p-4 bg-emerald-50 border-b border-emerald-100 flex justify-between items-center">
                <div>
                    <h2 className="text-xl font-serif font-bold text-emerald-900 flex items-center">
                        <i className="fas fa-newspaper mr-2"></i>Redacción SEO 
                        <span className="ml-2 text-[10px] bg-yellow-100 text-yellow-800 px-2 py-0.5 rounded-full border border-yellow-200">
                           <i className="fas fa-bolt mr-1"></i>Nano Banana
                        </span>
                    </h2>
                    <p className="text-xs text-emerald-600">Artículos optimizados + Fotos realistas al instante.</p>
                </div>
                <button 
                    onClick={handleClear}
                    className="text-gray-400 hover:text-emerald-500 text-sm px-3 py-1 rounded border border-transparent hover:border-emerald-200 transition"
                >
                    <i className="fas fa-redo-alt mr-1"></i> Reiniciar
                </button>
            </div>

            {/* Messages Area */}
            <div className="flex-1 overflow-y-auto p-4 space-y-8 bg-slate-50">
                {messages.map((msg, idx) => (
                    <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[95%] md:max-w-[80%] rounded-2xl shadow-sm relative group transition-all ${
                            msg.role === 'user' 
                            ? 'bg-teal-700 text-white rounded-br-none p-4' 
                            : 'bg-white text-gray-800 border border-gray-200 rounded-bl-none p-0 overflow-hidden'
                        }`}>
                            
                            {/* Generated Hero Image rendering (Top) */}
                            {msg.imageUrl && (
                                <div className="relative w-full h-48 md:h-64 bg-gray-100 group/img">
                                    <img 
                                        src={msg.imageUrl} 
                                        alt="Generado por Nano Banana" 
                                        className="w-full h-full object-cover"
                                    />
                                    {/* Cava Integration Overlay */}
                                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover/img:opacity-100 transition flex items-center justify-center gap-4">
                                         <a 
                                            href={msg.imageUrl} 
                                            download={`imagen_ia_${idx}.png`}
                                            className="bg-white/90 px-4 py-2 rounded-full text-emerald-600 hover:scale-105 transition shadow-lg text-xs font-bold"
                                        >
                                            <i className="fas fa-download mr-1"></i> Descargar
                                        </a>
                                        <button 
                                            onClick={() => handleEditInStudio(msg.imageUrl!)}
                                            className="bg-emerald-500 px-4 py-2 rounded-full text-white hover:bg-emerald-600 hover:scale-105 transition shadow-lg text-xs font-bold"
                                        >
                                            <i className="fas fa-palette mr-1"></i> Editar (Cava)
                                        </button>
                                    </div>
                                    <div className="absolute bottom-2 right-2 px-2 py-1 bg-black/60 text-white text-[10px] rounded backdrop-blur-sm">
                                        Portada
                                    </div>
                                </div>
                            )}

                            {/* Markdown Content - Optimized styling for Articles */}
                            <div className={`prose prose-sm max-w-none p-6 ${msg.role === 'user' ? 'prose-invert' : 'prose-emerald'}`}>
                                <ReactMarkdown 
                                    components={{
                                        h1: ({node, ...props}) => <h1 className="text-2xl font-serif font-bold mb-4 text-emerald-900 border-b-2 border-emerald-100 pb-2" {...props} />,
                                        h2: ({node, ...props}) => <h2 className="text-lg font-bold mt-6 mb-2 text-emerald-700 uppercase tracking-wide" {...props} />,
                                        h3: ({node, ...props}) => <h3 className="text-md font-bold mt-4 mb-1 text-emerald-800" {...props} />,
                                        p: ({node, ...props}) => <p className={`mb-3 leading-7 ${msg.role === 'user' ? 'text-white' : 'text-gray-600'}`} {...props} />,
                                        ul: ({node, ...props}) => <ul className="list-disc pl-5 mb-4 space-y-1 bg-emerald-50/50 p-4 rounded-lg" {...props} />,
                                        li: ({node, ...props}) => <li className="pl-1" {...props} />,
                                        strong: ({node, ...props}) => <strong className="font-bold text-emerald-700" {...props} />,
                                        a: ({node, ...props}) => <a className="underline font-bold text-blue-500 hover:text-blue-700" {...props} target="_blank" />,
                                        img: ({node, ...props}) => (
                                            <div className="my-4 relative group/inline">
                                                <img 
                                                    className="w-full rounded-xl shadow-md border border-gray-100" 
                                                    {...props} 
                                                    alt="Inline generated visual"
                                                />
                                                <div className="absolute top-2 right-2 flex gap-2 opacity-0 group-hover/inline:opacity-100 transition">
                                                     <a href={props.src} download className="bg-white/90 p-1.5 rounded-full text-emerald-600 shadow-sm hover:scale-110">
                                                        <i className="fas fa-download text-xs"></i>
                                                     </a>
                                                </div>
                                            </div>
                                        )
                                    }}
                                >
                                    {msg.text}
                                </ReactMarkdown>
                            </div>

                            {/* Wit.ai Intent Metadata Display */}
                            {msg.role === 'user' && msg.witData && msg.witData.intents.length > 0 && (
                                <div className="px-6 pb-4 pt-0">
                                    <div className="border-t border-white/20 pt-2 flex items-center gap-2">
                                        <div className="text-[10px] bg-indigo-900/30 border border-indigo-500/30 px-2 py-1 rounded text-indigo-100 font-mono flex items-center gap-2 shadow-sm">
                                            <i className="fab fa-facebook text-blue-400"></i>
                                            <span className="font-bold text-blue-200">Avatar (Wit.ai):</span>
                                            <span className="text-white bg-blue-500/20 px-1 rounded">{msg.witData.intents[0].name}</span>
                                            <span className="opacity-70 text-[9px]">({Math.round(msg.witData.intents[0].confidence * 100)}%)</span>
                                        </div>
                                    </div>
                                </div>
                            )}
                            
                            {/* Display Grounding Sources */}
                            {msg.grounding && msg.grounding.length > 0 && (
                                <div className="px-6 pb-4 pt-0">
                                    <div className="flex flex-wrap gap-2 pt-4 border-t border-gray-100">
                                        {msg.grounding.map((chunk, i) => {
                                            if (chunk.web) {
                                                return (
                                                    <a 
                                                        key={i} 
                                                        href={chunk.web.uri} 
                                                        target="_blank" 
                                                        rel="noreferrer" 
                                                        className="text-[10px] bg-white border border-gray-200 text-gray-500 px-2 py-1 rounded hover:border-blue-300 hover:text-blue-600 transition flex items-center gap-1"
                                                    >
                                                        <i className="fas fa-link text-[8px]"></i> {chunk.web.title}
                                                    </a>
                                                );
                                            }
                                            return null;
                                        })}
                                    </div>
                                </div>
                            )}

                            {/* Metadata & Actions */}
                            <div className="flex items-center justify-between px-6 py-3 bg-gray-50 border-t border-gray-100">
                                <div className={`text-[10px] opacity-70 ${msg.role === 'user' ? 'text-emerald-100' : 'text-gray-400'}`}>
                                    {new Date(msg.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                                </div>
                                
                                <div className="flex gap-3">
                                     {/* Share/Copy Button */}
                                     {msg.role === 'model' && (
                                        <button 
                                            onClick={() => handleShare(msg)}
                                            className="text-xs flex items-center gap-1 text-gray-400 hover:text-emerald-600 transition"
                                            title="Copiar texto del artículo"
                                        >
                                            <i className="fas fa-copy"></i> Copiar
                                        </button>
                                     )}

                                    {/* TTS Button */}
                                    {msg.role === 'model' && (
                                        <button 
                                            onClick={() => handleSpeak(msg.text, idx)}
                                            className={`text-xs p-1 rounded transition ${playingAudio === idx ? 'text-emerald-500 animate-pulse' : 'text-gray-400 hover:text-emerald-500'}`}
                                            title="Leer en voz alta"
                                        >
                                            <i className={`fas ${playingAudio === idx ? 'fa-stop' : 'fa-volume-up'}`}></i>
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                ))}
                
                {/* Global Loading Indicator (Text) */}
                {loading && (
                    <div className="flex justify-start">
                        <div className="bg-white p-4 rounded-2xl rounded-bl-none shadow-sm border border-gray-100 flex items-center gap-4">
                            <div className="flex space-x-1">
                                <div className="w-1.5 h-6 bg-emerald-400 rounded-full animate-bounce"></div>
                                <div className="w-1.5 h-6 bg-emerald-400 rounded-full animate-bounce" style={{animationDelay: '0.1s'}}></div>
                                <div className="w-1.5 h-6 bg-emerald-400 rounded-full animate-bounce" style={{animationDelay: '0.2s'}}></div>
                            </div>
                            <div className="flex flex-col">
                                <span className="text-xs font-bold text-emerald-800">Generando Artículo...</span>
                                <span className="text-[10px] text-gray-400">Nano Banana creando visuales • Flash redactando texto</span>
                            </div>
                        </div>
                    </div>
                )}
                
                {/* Secondary Loading Indicator (Inline Images) */}
                {processingImages && !loading && (
                    <div className="flex justify-start animate-fade-in">
                        <div className="bg-yellow-50 p-3 rounded-2xl rounded-bl-none shadow-sm border border-yellow-100 flex items-center gap-2">
                            <i className="fas fa-magic text-yellow-500 animate-spin"></i>
                            <span className="text-xs text-yellow-800 font-bold">Creando fotos adicionales para el artículo...</span>
                        </div>
                    </div>
                )}
                <div ref={messagesEndRef} />
            </div>

            {/* Input Area */}
            <div className="p-4 bg-white border-t border-gray-100 shadow-[0_-5px_20px_rgba(0,0,0,0.05)] z-10">
                <div className="flex gap-3 relative">
                    <button
                        onClick={handleMicClick}
                        className={`rounded-xl w-12 h-12 flex items-center justify-center transition shadow-sm ${
                            recording 
                            ? 'bg-red-500 text-white animate-pulse shadow-red-200' 
                            : 'bg-gray-50 text-gray-500 hover:bg-gray-100 border border-gray-200'
                        }`}
                        title={recording ? "Detener grabación" : "Grabar mensaje"}
                    >
                        <i className={`fas ${recording ? 'fa-stop' : 'fa-microphone'}`}></i>
                    </button>

                    <input 
                        type="text" 
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                        placeholder={recording ? "Escuchando..." : "Ej: 'Artículo sobre diseño biofílico' o 'Foto de un jardín moderno'..."}
                        className="flex-1 border border-gray-200 rounded-xl px-4 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500 transition text-gray-700 bg-gray-50/50"
                        disabled={recording}
                    />
                    
                    <button 
                        onClick={handleSend}
                        disabled={loading || (!input.trim() && !recording)}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl w-12 h-12 flex items-center justify-center shadow-lg hover:shadow-emerald-200 transition disabled:opacity-50 disabled:cursor-not-allowed transform active:scale-95"
                    >
                        <i className="fas fa-paper-plane"></i>
                    </button>
                </div>
                <div className="text-center mt-2 h-4">
                     {!recording && !loading && <span className="text-[10px] text-gray-400 flex justify-center gap-4">
                        <span><i className="fas fa-bolt text-yellow-500"></i> Nano Banana Activo</span>
                        <span><i className="fas fa-pen-nib text-emerald-500"></i> Modo Artículo SEO</span>
                     </span>}
                </div>
            </div>
        </div>
    );
};

export default GeneralChat;