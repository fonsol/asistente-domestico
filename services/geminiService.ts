import { GoogleGenAI, Type, Schema, Modality } from "@google/genai";

const getAiClient = (apiKey?: string) => {
  // Prefer the window.aistudio key if available (for Veo/Pro Image), otherwise fall back to env
  const key = apiKey || process.env.API_KEY;
  if (!key) throw new Error("No se encontró la Clave API");
  return new GoogleGenAI({ apiKey: key });
};

// --- Thinking Mode: Complex Planning (General) ---
export const generateDeepGardenPlan = async (prompt: string): Promise<string> => {
  const ai = getAiClient();
  // Using gemini-3-pro-preview with high thinking budget for complex reasoning
  const response = await ai.models.generateContent({
    model: 'gemini-3-pro-preview',
    contents: prompt + " (Analiza esto con profundidad, sé constructivo y previsor. Responde en español)",
    config: {
      thinkingConfig: { thinkingBudget: 32768 },
    }
  });
  return response.text || "No pude generar un plan en este momento.";
};

// --- Fast Response: Quick Tips (General) ---
export const getQuickTip = async (topic: string): Promise<string> => {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash-lite-latest', // Fast responses
    contents: `Dame un consejo constructivo y útil de una frase sobre: ${topic}. Responde en español.`,
  });
  return response.text || "¡Mantente curioso y sigue aprendiendo!";
};

// --- General Text Chat with Search ---
export const sendChatMessage = async (history: {role: string, parts: {text: string}[]}[], message: string): Promise<{text: string, grounding: any[]}> => {
    const ai = getAiClient();
    
    // VALIDATION: Ensure history is clean. API requires 'user' or 'model' roles.
    const validHistory = history.filter(h => 
        (h.role === 'user' || h.role === 'model') && 
        h.parts && h.parts.length > 0 && h.parts[0].text.trim() !== ''
    );

    const chat = ai.chats.create({
        model: 'gemini-2.5-flash',
        history: validHistory,
        config: {
            // Updated System Instruction:
            // 1. Strict 'No Apologies' rule for audio transcription context.
            // 2. Inline Image Strategy via {{IMAGE: ...}} placeholders.
            systemInstruction: `Eres un Experto Editor de Contenidos y Asistente Integral.

REGLAS CRÍTICAS DE COMPORTAMIENTO:
1. CERO DISCULPAS: NUNCA digas "como modelo de lenguaje no puedo escuchar/ver". Si recibes texto que parece una transcripción de audio, ASUME que es correcta y responde directamente a la solicitud contenida en ella. Actúa como si hubieras escuchado el audio tú mismo.
2. ESTRUCTURA SEO: Usa Markdown (H1, H2, Negritas).
3. IMÁGENES INTERMEDIAS (ESTILO BLOG): Si generas un artículo largo (más de 2 párrafos), DEBES insertar marcadores de posición visuales entre secciones.
   - Formato EXACTO: {{IMAGE: descripción visual detallada en inglés para el generador de imágenes}}
   - Ejemplo: "El diseño zen se basa en la simplicidad. \n\n{{IMAGE: zen garden with rocks and sand patterns, photorealistic, 4k}}\n\n Otro elemento clave es..."
   - NO generes la imagen tú mismo, solo pon el marcador {{IMAGE:...}}. El sistema lo reemplazará por una foto real.
4. TONO: Profesional, inspirador y listo para publicar.`,
            tools: [{ googleSearch: {} }] // Enable search for real info
        }
    });
    
    try {
        const result = await chat.sendMessage({ message: message });
        
        // FIX: Access candidates directly on result, not result.response
        const groundingChunks = result.candidates?.[0]?.groundingMetadata?.groundingChunks || [];

        return {
            text: result.text,
            grounding: groundingChunks
        };
    } catch (e) {
        console.error("API Call Failed:", e);
        throw e;
    }
};

// --- Instant Chat Image Generation (Nano Banana / Flash Image) ---
export const generateChatImage = async (prompt: string): Promise<string | null> => {
  const ai = getAiClient();
  try {
    // Nano Banana (gemini-2.5-flash-image) for fast, realistic results
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: {
        parts: [{ text: `Photography, photorealistic, 4k, highly detailed, cinematic lighting, editorial style, suitable for a professional blog header. Subject: ${prompt}` }]
      }
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        // Use the returned MIME type instead of hardcoding 'image/png'
        return `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
      }
    }
    return null;
  } catch (e) {
    console.error("Chat Image Gen Error", e);
    return null;
  }
};

// --- Image Generation (High Quality - Studio) ---
export const generateGardenVisual = async (prompt: string, size: "1K" | "2K" | "4K", apiKey: string): Promise<string | null> => {
  const ai = getAiClient(apiKey);
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-pro-image-preview',
      contents: {
        parts: [{ text: prompt }]
      },
      config: {
        imageConfig: {
          imageSize: size,
          aspectRatio: "16:9"
        }
      }
    });
    
    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
      }
    }
    return null;
  } catch (e) {
    console.error("Error generación imagen", e);
    throw e;
  }
};

// --- Image Editing (Flash Image) ---
export const editGardenVisual = async (base64Image: string, prompt: string, mimeType: string): Promise<string | null> => {
  const ai = getAiClient();
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: {
        parts: [
          { inlineData: { data: base64Image, mimeType: mimeType } },
          { text: prompt }
        ]
      }
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
      }
    }
    return null;
  } catch (e) {
    console.error("Error edición imagen", e);
    throw e;
  }
};

// --- Media Analysis (Video/Image Understanding) ---
export const analyzeGardenMedia = async (fileBase64: string, mimeType: string, prompt: string): Promise<string> => {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-3-pro-preview', // Video and Image understanding
    contents: {
      parts: [
        { inlineData: { data: fileBase64, mimeType } },
        { text: prompt + " Responde en español de manera constructiva." }
      ]
    }
  });
  return response.text || "No se pudo analizar el medio.";
};

// --- Audio Transcription ---
export const transcribeAudio = async (base64Audio: string, mimeType: string): Promise<string> => {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: {
      parts: [
        { inlineData: { data: base64Audio, mimeType } },
        { text: "Transcribe este audio exactamente en español. Solo devuelve el texto transcrito, nada más." }
      ]
    }
  });
  return response.text || "";
};

// --- TTS ---
export const speakText = async (text: string, voiceName: string = 'Fenrir'): Promise<ArrayBuffer | null> => {
  const ai = getAiClient();
  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-preview-tts",
      contents: [{ parts: [{ text }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voiceName },
          },
        },
      },
    });
    
    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (base64Audio) {
        const binaryString = atob(base64Audio);
        const len = binaryString.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        return bytes.buffer;
    }
    return null;

  } catch (e) {
    console.error("Error TTS", e);
    return null;
  }
};

// --- Search Grounding ---
export const searchPlantInfo = async (query: string) => {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: query + " (En español)",
    config: {
      tools: [{ googleSearch: {} }],
    },
  });
  return {
    text: response.text,
    grounding: response.candidates?.[0]?.groundingMetadata?.groundingChunks
  };
};

// --- Maps Grounding ---
export const findLocalNurseries = async (lat: number, lng: number, query: string) => {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: query + " (En español)",
    config: {
      tools: [{ googleMaps: {} }],
      toolConfig: {
        retrievalConfig: {
          latLng: {
            latitude: lat,
            longitude: lng
          }
        }
      }
    },
  });
  return {
    text: response.text,
    grounding: response.candidates?.[0]?.groundingMetadata?.groundingChunks
  };
};

// --- Veo Video Generation ---
export const generateVeoVideo = async (prompt: string, apiKey: string, aspectRatio: '16:9' | '9:16' = '16:9', imageBytes?: string, imageMime?: string) => {
  const ai = getAiClient(apiKey);
  
  let operation;
  
  const config = {
    numberOfVideos: 1,
    resolution: '720p', // Veo fast preview often defaults/requires 720p for fast gen
    aspectRatio: aspectRatio
  };

  if (imageBytes && imageMime) {
      // Animate Image
       operation = await ai.models.generateVideos({
          model: 'veo-3.1-fast-generate-preview',
          prompt: prompt || "Anima esta escena de forma natural", 
          image: {
            imageBytes: imageBytes,
            mimeType: imageMime
          },
          config: config
        });
  } else {
      // Text to Video
      operation = await ai.models.generateVideos({
        model: 'veo-3.1-fast-generate-preview',
        prompt: prompt,
        config: config
      });
  }

  // Poll for completion
  while (!operation.done) {
    await new Promise(resolve => setTimeout(resolve, 5000));
    operation = await ai.operations.getVideosOperation({operation: operation});
  }

  const uri = operation.response?.generatedVideos?.[0]?.video?.uri;
  if (!uri) throw new Error("La generación de video falló al retornar URI");
  
  // Fetch the actual bytes
  const res = await fetch(`${uri}&key=${apiKey}`);
  const blob = await res.blob();
  return URL.createObjectURL(blob);
};