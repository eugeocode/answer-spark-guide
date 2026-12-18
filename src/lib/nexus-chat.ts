import { z } from "zod";

export const NEXUS_MODEL_ID = "nvidia/nemotron-3-ultra-550b-a55b:free";
export const MAX_CHAT_MESSAGES = 12;
export const MAX_MESSAGE_CHARS = 2_000;

export const nexusChatInputSchema = z
  .object({
    consent: z.boolean().refine((value) => value, "Debes aceptar el procesamiento externo para continuar."),
    messages: z
      .array(
        z.object({
          role: z.enum(["user", "assistant"]),
          content: z.string().trim().min(1).max(MAX_MESSAGE_CHARS),
        }),
      )
      .min(1)
      .max(MAX_CHAT_MESSAGES),
  })
  .superRefine((value, context) => {
    if (value.messages.at(-1)?.role !== "user") {
      context.addIssue({ code: "custom", message: "La última intervención debe ser una pregunta." });
    }
    const totalChars = value.messages.reduce((total, message) => total + message.content.length, 0);
    if (totalChars > 16_000) {
      context.addIssue({ code: "custom", message: "La conversación es demasiado larga; reiníciala para continuar." });
    }
  });

export type NexusChatInput = z.infer<typeof nexusChatInputSchema>;
export type NexusSource = { title: string; publisher: string; url: string };
export type NexusChatResult =
  | { ok: true; answer: string; sources: NexusSource[]; model: typeof NEXUS_MODEL_ID }
  | {
      ok: false;
      code: "configuration" | "model_unavailable" | "rate_limited" | "timeout" | "connection" | "invalid_response" | "provider";
      error: string;
    };

const WMO_GENERA: NexusSource = {
  title: "International Cloud Atlas — Géneros de nubes",
  publisher: "Organización Meteorológica Mundial",
  url: "https://cloudatlas.wmo.int/en/clouds-genera.html",
};
const MET_CLOUDS: NexusSource = {
  title: "Types of clouds",
  publisher: "Met Office",
  url: "https://weather.metoffice.gov.uk/learn-about/weather/types-of-weather/clouds",
};
const MET_WHITE: NexusSource = {
  title: "Why are clouds white?",
  publisher: "Met Office",
  url: "https://weather.metoffice.gov.uk/learn-about/weather/types-of-weather/clouds/why-are-clouds-white",
};

function normalize(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

export function selectOfficialSources(value: string): NexusSource[] {
  const text = normalize(value);
  const isMeteorological = /nub|cielo|meteor|torment|lluvi|precip|cirro|cumul|estrato|nimbo|condens|vapor/.test(text);
  if (!isMeteorological) return [];
  if (/blanc|color|gris|negr/.test(text)) return [MET_WHITE, WMO_GENERA];
  return [WMO_GENERA, MET_CLOUDS];
}

/** Redacts common identifiers before any text leaves the server for OpenRouter. */
export function redactPersonalData(value: string) {
  return value
    .replace(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi, "[correo oculto]")
    .replace(/\b(?:\d[\s-]?){12,18}\d\b/g, "[tarjeta oculta]")
    .replace(/\b(?:\+?\d[\d\s().-]{7,}\d)\b/g, "[teléfono oculto]")
    .replace(/\b\d{6,}\b/g, "[documento oculto]")
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, "[dirección IP oculta]")
    .replace(
      /\b(contraseña|password|clave|token|api[ _-]?key)\s*(?:es|=|:)?\s*[^\s,;.]+/gi,
      "$1: [dato oculto]",
    )
    .replace(
      /\bmi\s+(?:género|genero|nacionalidad|religión|religion|raza)\s+(?:es|son)\s+[^.,;\n]+/gi,
      "mi atributo personal: [oculto]",
    )
    .replace(
      /\bsoy\s+(?:mujer|hombre|masculino|femenino|católico|católica|musulmán|musulmana|judío|judía|cristiano|cristiana)\b/gi,
      "soy [atributo personal oculto]",
    );
}

/** The backend owns source links; model-invented URLs never reach the interface. */
export function stripUnverifiedLinks(value: string) {
  return value
    .replace(/\[([^\]]+)]\((?:https?:\/\/|www\.)[^)]+\)/gi, "$1")
    .replace(/(?:https?:\/\/|www\.)\S+/gi, "[enlace no verificado omitido]");
}

export function cleanModelText(value: string) {
  return stripUnverifiedLinks(value)
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
}

export function isExpectedFreeTextModel(model: {
  id: string;
  pricing: { prompt: string; completion: string };
  architecture: { inputModalities: string[]; outputModalities: string[] };
}) {
  return (
    model.id === NEXUS_MODEL_ID &&
    Number(model.pricing.prompt) === 0 &&
    Number(model.pricing.completion) === 0 &&
    model.architecture.inputModalities.includes("text") &&
    model.architecture.outputModalities.includes("text")
  );
}
