import React, { useEffect, useRef, useState } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality, FunctionDeclaration, Type } from '@google/genai';

interface ChatHistoryItem {
    role: 'user' | 'model';
    text: string;
    timestamp: number;
}

interface Props {
    voice: string; // Passed from App global state
}

const LiveConsultant: React.FC<Props> = ({ voice }) => {
  const [active, setActive] = useState(false);
  const [status, setStatus] = useState("En Espera");
  const [volumeLevel, setVolumeLevel] = useState(0);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment'); 
  
  // Video Zoom State
  const [zoomLevel, setZoomLevel] = useState(1);
  
  // Real-time caption state
  const [realtimeInput, setRealtimeInput] = useState("");
  const [realtimeOutput, setRealtimeOutput] = useState("");
  
  // Session Transcript for Sharing
  const [transcript, setTranscript] = useState<{role: string, text: string}[]>([]);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  
  // Refs for Connection Management
  const sessionRef = useRef<any>(null); 
  const shouldReconnectRef = useRef<boolean>(false); // CRITICAL: Tracks user intent vs error
  const reconnectTimeoutRef = useRef<number | null>(null);
  const videoIntervalRef = useRef<number | null>(null);
  
  // Audio Context refs
  const inputAudioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const outputNodeRef = useRef<GainNode | null>(null);
  const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef<number>(0);

  // Transcription State for History (Accumulators)
  const currentInputTransRef = useRef('');
  const currentOutputTransRef = useRef('');

  // 1. CLEANUP RESOURCES (Audio/Video Processing)
  const cleanupAudio = () => {
      // Don't close contexts immediately on reconnect, just stop processing
      if (scriptProcessorRef.current) {
          try { scriptProcessorRef.current.disconnect(); } catch (e) {}
          scriptProcessorRef.current = null;
      }
      stopAllAudio();
      if (videoIntervalRef.current) {
          clearInterval(videoIntervalRef.current);
          videoIntervalRef.current = null;
      }
  };

  const fullShutdown = () => {
      cleanupAudio();
      if (inputAudioContextRef.current) {
          try { inputAudioContextRef.current.close(); } catch (e) {}
          inputAudioContextRef.current = null;
      }
      if (outputAudioContextRef.current) {
          try { outputAudioContextRef.current.close(); } catch (e) {}
          outputAudioContextRef.current = null;
      }
      if (stream) {
          stream.getTracks().forEach(t => t.stop());
      }
      setStream(null);
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
  }

  const stopAllAudio = () => {
    sourcesRef.current.forEach(source => {
        try { source.stop(); } catch(e) {}
    });
    sourcesRef.current.clear();
    nextStartTimeRef.current = 0;
  };

  // 2. PERMISSIONS
  const requestPermissions = async () => {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({ 
          audio: {
              channelCount: 1,
              echoCancellation: { ideal: true }, 
              autoGainControl: { ideal: true },
              noiseSuppression: { ideal: true },
              sampleRate: { ideal: 16000 }
          }, 
          video: { 
              facingMode: facingMode,
              width: { ideal: 1280 },
              height: { ideal: 720 }
          } 
      });
      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        videoRef.current.play().catch(e => console.warn("Video play interrupted", e));
      }
      setStatus("Cámara Activa");
    } catch (err) {
      console.error("Error accessing media devices:", err);
      setStatus("Sin Permisos");
    }
  };

  const switchCamera = async () => {
    if (!stream) return;
    const nextMode = facingMode === 'user' ? 'environment' : 'user';
    try {
        stream.getTracks().forEach(t => t.stop());
        const newStream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true },
            video: { facingMode: nextMode }
        });
        setStream(newStream);
        setFacingMode(nextMode);
        if (videoRef.current) {
            videoRef.current.srcObject = newStream;
            videoRef.current.play();
        }
        // If active, we need to restart the audio pipeline with new stream
        if (active && inputAudioContextRef.current) {
             connectToGemini(newStream); // Trigger seamless reconnect with new stream
        }
    } catch (err) {
        console.error("Error switching camera:", err);
    }
  };

  const saveToHistory = (role: 'user' | 'model', text: string) => {
      if (!text.trim()) return;
      try {
          const newItem: ChatHistoryItem = { role, text, timestamp: Date.now() };
          const existing = localStorage.getItem('chat_history');
          let history: ChatHistoryItem[] = existing ? JSON.parse(existing) : [];
          history.push(newItem);
          localStorage.setItem('chat_history', JSON.stringify(history));
      } catch (e) { console.error(e); }
  };

  const getLocationContext = async (): Promise<string> => {
      return new Promise((resolve) => {
          if (!navigator.geolocation) { resolve(""); return; }
          navigator.geolocation.getCurrentPosition(
              (pos) => resolve(`GPS: ${pos.coords.latitude}, ${pos.coords.longitude}.`),
              () => resolve(""),
              { enableHighAccuracy: true, timeout: 3000 }
          );
      });
  };

  const getRecentHistoryContext = (): string => {
      try {
          const saved = localStorage.getItem('chat_history');
          if (!saved) return "";
          const history: ChatHistoryItem[] = JSON.parse(saved);
          return history.slice(-8).map(msg => `${msg.role === 'user' ? 'U' : 'A'}: ${msg.text}`).join('\n');
      } catch (e) { return ""; }
  };

  const downsampleTo16k = (buffer: Float32Array, sampleRate: number): Float32Array => {
      if (sampleRate === 16000) return buffer;
      const ratio = sampleRate / 16000;
      const newLength = Math.ceil(buffer.length / ratio);
      const result = new Float32Array(newLength);
      for (let i = 0; i < newLength; i++) {
          const offset = Math.floor(i * ratio);
          const resultOffset = Math.min(offset, buffer.length - 1);
          result[i] = buffer[resultOffset];
      }
      return result;
  };

  const createBlob = (data: Float32Array) => {
    const l = data.length;
    const int16 = new Int16Array(l);
    for (let i = 0; i < l; i++) {
        let s = Math.max(-1, Math.min(1, data[i]));
        int16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }
    let binary = '';
    const bytes = new Uint8Array(int16.buffer);
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return { data: btoa(binary), mimeType: 'audio/pcm;rate=16000' };
  };

  // 3. CORE CONNECTION LOGIC
  const connectToGemini = async (currentStream?: MediaStream) => {
      // If user wanted to stop, don't reconnect
      if (!shouldReconnectRef.current) return;

      try {
        if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
        
        // Clean partial state from previous connection attempt
        cleanupAudio();

        setStatus("Conectando...");
        
        const loc = await getLocationContext();
        const hist = getRecentHistoryContext();
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
        
        // Use provided stream or current state stream
        let activeStream = currentStream || stream;
        
        // If no stream exists, try to get it again
        if (!activeStream) {
            try {
                activeStream = await navigator.mediaDevices.getUserMedia({ 
                    audio: { echoCancellation: true, noiseSuppression: true }, 
                    video: { facingMode: facingMode } 
                });
                setStream(activeStream);
                if (videoRef.current) {
                   videoRef.current.srcObject = activeStream;
                   videoRef.current.play();
                }
            } catch (e) {
                setStatus("Error: Sin Media");
                // Retry in 2s
                reconnectTimeoutRef.current = window.setTimeout(() => connectToGemini(), 2000);
                return;
            }
        }

        // Initialize Audio Contexts if missing
        if (!inputAudioContextRef.current || inputAudioContextRef.current.state === 'closed') {
            const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
            inputAudioContextRef.current = new AudioContextClass();
        }
        if (!outputAudioContextRef.current || outputAudioContextRef.current.state === 'closed') {
            const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
            outputAudioContextRef.current = new AudioContextClass();
        }

        const inputCtx = inputAudioContextRef.current;
        const outputCtx = outputAudioContextRef.current;
        
        if (inputCtx.state === 'suspended') await inputCtx.resume();
        if (outputCtx.state === 'suspended') await outputCtx.resume();

        // Output Node
        if (!outputNodeRef.current) {
            const node = outputCtx.createGain();
            node.connect(outputCtx.destination);
            outputNodeRef.current = node;
        }

        const endSessionTool: FunctionDeclaration = {
            name: "endSession",
            description: "User explicitly requests to stop/close the session.",
            parameters: { type: Type.OBJECT, properties: {} }
        };

        const systemInstr = `Eres consultora experta.
GPS: ${loc}
HISTORIAL: ${hist}
Instrucciones:
1. MANTÉN CONEXIÓN: Nunca te despidas cerrando la sesión a menos que el usuario diga "Cierra la sesión".
2. VISIÓN RÁPIDA: Describe lo que ves al instante.
3. DATOS: Usa googleSearch para verificar.
4. Si hay silencio, espera pacientemente.`;

        const sessionPromise = ai.live.connect({
            model: 'gemini-2.5-flash-native-audio-preview-09-2025',
            callbacks: {
                onopen: () => {
                    setStatus("Conectado (Estable)");
                    // Audio Input Processing
                    const source = inputCtx.createMediaStreamSource(activeStream!);
                    const scriptProcessor = inputCtx.createScriptProcessor(4096, 1, 1);
                    scriptProcessorRef.current = scriptProcessor;

                    scriptProcessor.onaudioprocess = (e) => {
                        const inputData = e.inputBuffer.getChannelData(0);
                        
                        // Meter logic
                        let sum = 0;
                        for(let i=0; i<inputData.length; i++) sum += inputData[i] * inputData[i];
                        setVolumeLevel(Math.min(100, Math.sqrt(sum/inputData.length) * 400));

                        // Send Data
                        const pcmBlob = createBlob(downsampleTo16k(inputData, inputCtx.sampleRate));
                        sessionPromise.then(s => s.sendRealtimeInput({ media: pcmBlob })).catch(() => {});
                    };

                    source.connect(scriptProcessor);
                    scriptProcessor.connect(inputCtx.destination);

                    // Video Streaming (High Speed)
                    startVideoLoop(sessionPromise);
                },
                onmessage: async (msg: LiveServerMessage) => {
                    const { serverContent } = msg;
                    if (serverContent?.inputTranscription) {
                        currentInputTransRef.current += serverContent.inputTranscription.text;
                        setRealtimeInput(currentInputTransRef.current);
                    }
                    if (serverContent?.outputTranscription) {
                        currentOutputTransRef.current += serverContent.outputTranscription.text;
                        setRealtimeOutput(currentOutputTransRef.current);
                    }
                    if (serverContent?.turnComplete) {
                        if (currentInputTransRef.current.trim()) {
                            saveToHistory('user', currentInputTransRef.current);
                            setTranscript(p => [...p, {role:'user', text: currentInputTransRef.current}]);
                            currentInputTransRef.current = '';
                            setRealtimeInput('');
                        }
                        if (currentOutputTransRef.current.trim()) {
                            saveToHistory('model', currentOutputTransRef.current);
                            setTranscript(p => [...p, {role:'model', text: currentOutputTransRef.current}]);
                            currentOutputTransRef.current = '';
                            setRealtimeOutput('');
                        }
                    }
                    if (serverContent?.interrupted) {
                        stopAllAudio();
                        currentOutputTransRef.current = ''; 
                    }
                    if (msg.toolCall) {
                        for(const fc of msg.toolCall.functionCalls) {
                            if(fc.name === 'endSession') {
                                handleManualDisconnect(); // Valid disconnection
                            }
                        }
                    }
                    const audioData = serverContent?.modelTurn?.parts[0]?.inlineData?.data;
                    if (audioData) await playAudio(audioData, outputCtx, outputNodeRef.current!);
                },
                onclose: (e) => {
                    console.log("Session closed", e);
                    // RECONNECT LOGIC
                    if (shouldReconnectRef.current) {
                        setStatus("Reconectando...");
                        reconnectTimeoutRef.current = window.setTimeout(() => connectToGemini(), 500);
                    }
                },
                onerror: (e) => {
                    console.error("Session Error", e);
                    // RECONNECT LOGIC
                    if (shouldReconnectRef.current) {
                        setStatus("Error - Reconectando...");
                        reconnectTimeoutRef.current = window.setTimeout(() => connectToGemini(), 1000);
                    }
                }
            },
            config: {
                responseModalities: [Modality.AUDIO],
                speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice || 'Aoede' } } },
                tools: [{ functionDeclarations: [endSessionTool] }, { googleSearch: {} }],
                inputAudioTranscription: {},
                outputAudioTranscription: {},
                systemInstruction: systemInstr
            }
        });
        
        sessionRef.current = sessionPromise;

      } catch (err) {
          console.error("Fatal Connection Error", err);
          if (shouldReconnectRef.current) {
              reconnectTimeoutRef.current = window.setTimeout(() => connectToGemini(), 2000);
          }
      }
  };

  const startVideoLoop = (sessionPromise: Promise<any>) => {
      if (videoIntervalRef.current) clearInterval(videoIntervalRef.current);
      
      const canvas = canvasRef.current;
      const vid = videoRef.current;
      if (!canvas || !vid) return;

      const ctx = canvas.getContext('2d');
      // 100ms Interval (10fps)
      videoIntervalRef.current = window.setInterval(() => {
          if (!shouldReconnectRef.current) { clearInterval(videoIntervalRef.current!); return; }
          
          if (vid.readyState === 4 && ctx) {
              canvas.width = vid.videoWidth;
              canvas.height = vid.videoHeight;
              ctx.drawImage(vid, 0, 0);
              const base64 = canvas.toDataURL('image/jpeg', 0.5).split(',')[1];
              
              sessionPromise.then(s => s.sendRealtimeInput({ media: { mimeType: 'image/jpeg', data: base64 } }))
                            .catch(() => {}); // Ignore send errors, auto-reconnect handles it
          }
      }, 100);
  };

  const playAudio = async (base64: string, ctx: AudioContext, node: GainNode) => {
     try {
         const binaryString = atob(base64);
         const len = binaryString.length;
         const bytes = new Uint8Array(len);
         for (let i = 0; i < len; i++) bytes[i] = binaryString.charCodeAt(i);
         const dataInt16 = new Int16Array(bytes.buffer);
         const audioBuffer = ctx.createBuffer(1, dataInt16.length, 24000);
         const channelData = audioBuffer.getChannelData(0);
         for(let i=0; i<dataInt16.length; i++) channelData[i] = dataInt16[i] / 32768.0;
         
         const source = ctx.createBufferSource();
         source.buffer = audioBuffer;
         source.connect(node);
         
         const startTime = Math.max(nextStartTimeRef.current, ctx.currentTime);
         source.start(startTime);
         nextStartTimeRef.current = startTime + audioBuffer.duration;
         sourcesRef.current.add(source);
         source.onended = () => sourcesRef.current.delete(source);
     } catch (e) { console.error(e); }
  };

  // 4. USER CONTROLS
  const handleStart = () => {
      shouldReconnectRef.current = true; // Set INTENT to active
      setActive(true);
      connectToGemini();
  };

  const handleManualDisconnect = () => {
      shouldReconnectRef.current = false; // Set INTENT to inactive
      setActive(false);
      setStatus("Desconectado");
      fullShutdown();
      sessionRef.current = null;
      setRealtimeInput("");
      setRealtimeOutput("");
  };

  // Cleanup on unmount only
  useEffect(() => {
      return () => {
          shouldReconnectRef.current = false;
          fullShutdown();
      };
  }, []);

  return (
    <div className="flex flex-col h-full bg-slate-900 text-white relative overflow-hidden">
      {/* Background Graphic */}
      <div className="absolute inset-0 z-0 bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900"></div>
      <div className="absolute inset-0 z-0 opacity-10 pointer-events-none" 
           style={{ backgroundImage: 'radial-gradient(circle, #34d399 1px, transparent 1px)', backgroundSize: '30px 30px' }}>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center p-4 z-10 w-full h-full">
          
          {/* Status Header */}
          <div className="absolute top-4 left-4 z-30 flex items-center gap-3">
             <div className={`backdrop-blur-md border px-4 py-2 rounded-lg flex items-center gap-2 transition-colors duration-300 ${active ? 'bg-emerald-900/40 border-emerald-500/50' : 'bg-black/40 border-white/10'}`}>
                 <div className={`w-2.5 h-2.5 rounded-full ${active ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-red-400'}`}></div>
                 <span className={`font-mono text-xs tracking-widest uppercase font-bold ${active ? 'text-emerald-300' : 'text-gray-300'}`}>{status}</span>
             </div>
             <div className="backdrop-blur-md border border-white/10 bg-black/40 px-3 py-2 rounded-lg text-xs font-bold text-gray-300">
                 <i className="fas fa-microphone-alt mr-2 text-teal-400"></i>{voice}
             </div>
             <div className="backdrop-blur-md border border-white/10 bg-black/40 px-3 py-2 rounded-lg text-xs font-bold text-gray-300 hidden md:flex items-center">
                 <i className="fas fa-location-dot mr-2 text-blue-400"></i>GPS
             </div>
          </div>

          {/* Top Right Controls */}
          <div className="absolute top-4 right-4 z-30 flex gap-2">
            {transcript.length > 0 && (
                <button onClick={() => { navigator.clipboard.writeText(JSON.stringify(transcript)); alert("Copiado"); }} className="bg-black/40 backdrop-blur-md border border-white/10 p-3 rounded-full text-white hover:bg-blue-600 transition shadow-lg">
                    <i className="fas fa-copy text-lg"></i>
                </button>
            )}
            {stream && (
                <button onClick={switchCamera} className="bg-black/40 backdrop-blur-md border border-white/10 p-3 rounded-full text-white hover:bg-emerald-600 transition shadow-lg">
                    <i className="fas fa-camera-rotate text-lg"></i>
                </button>
            )}
          </div>

          {/* Viewport */}
          <div className="relative w-full max-w-[95%] h-[80vh] bg-black/40 rounded-3xl border border-white/10 overflow-hidden shadow-2xl backdrop-blur-sm flex flex-col">
            <div className="flex-1 relative overflow-hidden bg-black flex items-center justify-center">
                <div className="relative w-full h-full transition-transform duration-100 ease-out origin-center" style={{ transform: `scale(${zoomLevel})` }}>
                    <video ref={videoRef} className={`w-full h-full object-cover transition-all duration-700 ${stream ? 'opacity-100' : 'opacity-0'} ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`} autoPlay muted playsInline />
                </div>
                <canvas ref={canvasRef} className="hidden" />

                {/* Zoom */}
                {stream && (
                     <div className="absolute right-4 top-1/2 transform -translate-y-1/2 flex flex-col gap-2 z-40 bg-black/30 backdrop-blur-md p-2 rounded-full border border-white/10">
                        <button onClick={() => setZoomLevel(z => Math.min(4, z + 0.5))} className="text-white hover:text-emerald-400 p-2"><i className="fas fa-plus"></i></button>
                        <div className="text-[10px] text-center font-mono font-bold text-white">{zoomLevel.toFixed(1)}x</div>
                        <button onClick={() => setZoomLevel(z => Math.max(1, z - 0.5))} className="text-white hover:text-emerald-400 p-2"><i className="fas fa-minus"></i></button>
                     </div>
                )}

                {/* Placeholder */}
                {!stream && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-12 bg-gradient-to-b from-transparent to-black/60 z-10">
                        <div className="w-32 h-32 rounded-full border border-emerald-500/30 flex items-center justify-center mb-8 relative">
                            <div className="absolute inset-0 bg-emerald-500/10 rounded-full animate-ping"></div>
                            <i className="fas fa-eye text-5xl text-emerald-400"></i>
                        </div>
                        <h2 className="text-4xl font-serif font-bold text-white mb-4 tracking-tight">Conexión Persistente</h2>
                        <p className="text-emerald-100/70 max-w-lg text-lg font-light leading-relaxed">
                            Sistema de reconexión automática activo. Pulsa conectar para iniciar sesión ininterrumpida.
                        </p>
                    </div>
                )}
            </div>

            {/* Captions */}
            {active && (realtimeInput || realtimeOutput) && (
                <div className="absolute top-16 left-0 right-0 p-8 flex flex-col gap-3 items-center justify-start pointer-events-none z-20">
                    {realtimeInput && (
                        <div className="text-emerald-300 text-lg font-medium text-center drop-shadow-md bg-black/40 p-3 rounded-xl backdrop-blur-md border border-emerald-500/20 max-w-3xl">
                            <span className="text-xs uppercase opacity-70 mr-2 font-bold">Tú</span>{realtimeInput}
                        </div>
                    )}
                    {realtimeOutput && (
                         <div className="text-white text-xl font-bold text-center drop-shadow-md bg-emerald-900/60 p-4 rounded-xl backdrop-blur-md border border-emerald-400/30 max-w-3xl">
                            <span className="text-xs uppercase opacity-70 mr-2 text-emerald-300 font-bold">Locutora</span>{realtimeOutput}
                         </div>
                    )}
                </div>
            )}

            {/* Visualizer */}
            {active && (
                <div className="absolute bottom-0 left-0 right-0 h-48 bg-gradient-to-t from-black via-black/60 to-transparent flex items-end justify-center pb-8 gap-1.5 pointer-events-none z-20">
                     {Array.from({length: 40}).map((_, i) => {
                         const center = 20;
                         const dist = Math.abs(i - center);
                         const spread = Math.max(0, 1 - (dist / 18)); 
                         const h = (volumeLevel * 2 * spread) + 4;
                         return <div key={i} className="w-1.5 rounded-full bg-emerald-400/80 transition-all duration-75" style={{ height: `${Math.min(150, h)}px` }}></div>;
                     })}
                </div>
            )}
            
            {/* Controls */}
            <div className="absolute bottom-6 left-0 right-0 flex gap-6 items-center justify-center z-30 pointer-events-auto">
                {!active && !stream && (
                    <button onClick={requestPermissions} className="relative w-16 h-16 rounded-full bg-slate-800 border border-slate-600 flex items-center justify-center hover:bg-emerald-600 hover:border-emerald-400 transition-all duration-300 shadow-xl group">
                        <i className="fas fa-power-off text-xl text-white"></i>
                    </button>
                )}
                {stream && !active && (
                    <button onClick={handleStart} className="relative w-16 h-16 rounded-full bg-emerald-600 border border-emerald-400 flex items-center justify-center hover:bg-emerald-500 transition-all duration-300 transform hover:scale-110 shadow-xl">
                        <i className="fas fa-satellite-dish text-xl text-white"></i>
                        <div className="absolute -top-10 bg-black/70 text-white text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition">Conectar</div>
                    </button>
                )}
                {active && (
                    <button onClick={handleManualDisconnect} className="relative w-16 h-16 rounded-full bg-slate-800 border border-red-900/50 flex items-center justify-center hover:bg-red-600/90 hover:border-red-500 transition-all duration-300 transform hover:scale-105 shadow-xl">
                        <i className="fas fa-times text-xl text-white"></i>
                        <div className="absolute -top-10 bg-black/70 text-white text-xs px-2 py-1 rounded">Desconectar</div>
                    </button>
                )}
            </div>
          </div>
      </div>
    </div>
  );
};

export default LiveConsultant;