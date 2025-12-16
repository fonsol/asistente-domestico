export interface WitResponse {
  text: string;
  intents: { id: string; name: string; confidence: number }[];
  entities: Record<string, any[]>;
  traits: Record<string, any[]>;
}

// App Name: avatar
// App ID: 2610240386021851
// Client Token: MTRHMFUM2OBOLWQUIJ5S74HH4JZO5C72
const WIT_SERVER_TOKEN = "ZITTY2KP6CJUHG2AHMCST7PP6G65IXWU";
const API_VERSION = "20251213";

export const analyzeWithWitAi = async (text: string): Promise<WitResponse | null> => {
  try {
    const q = encodeURIComponent(text);
    const uri = `https://api.wit.ai/message?v=${API_VERSION}&q=${q}`;
    
    const response = await fetch(uri, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${WIT_SERVER_TOKEN}`,
        'Content-Type': 'application/json'
      }
    });

    if (!response.ok) {
      console.warn("Wit.ai API returned error:", response.status);
      return null;
    }

    const data = await response.json();
    return data as WitResponse;
  } catch (error) {
    console.error("Error connecting to Wit.ai:", error);
    return null;
  }
};