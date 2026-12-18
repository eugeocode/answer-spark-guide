import { useMutation } from "@tanstack/react-query";
import { createFileRoute, useHydrated } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  Bot,
  Check,
  CloudSun,
  Copy,
  History,
  LifeBuoy,
  Moon,
  RotateCcw,
  Send,
  Sun,
  ThumbsDown,
  ThumbsUp,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { askNexusQuestion } from "@/lib/nexus-chat.functions";
import {
  MAX_CHAT_MESSAGES,
  MAX_MESSAGE_CHARS,
  type NexusChatInput,
  type NexusChatResult,
  type NexusSource,
} from "@/lib/nexus-chat";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "NEXUS AI — Aprende sobre nubes" },
      { name: "description", content: "Tutor con IA sobre tipos de nubes, formación, clima y observación del cielo." },
      { property: "og:title", content: "NEXUS AI — Tutor de nubes meteorológicas" },
      { property: "og:description", content: "Aprende a leer el cielo con un asistente educativo de IA." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

type Msg = {
  id: string;
  role: "user" | "bot";
  text: string;
  sources?: NexusSource[];
  isError?: boolean;
  retryInput?: NexusChatInput;
  feedback?: "up" | "down";
};
type HistoryItem = { q: string; ts: number };
type ChatVariables = { data: NexusChatInput; question: string };
type SupportForm = { name: string; email: string; category: string; description: string; consent: boolean };

const HISTORY_KEY = "nexus-meteorologia-historial";
const THEME_KEY = "nexus-tema";
const WELCOME: Msg = {
  id: "welcome",
  role: "bot",
  text: "¡Hola! Soy NEXUS AI, tu tutor de nubes meteorológicas. Puedo ayudarte a identificar nubes, entender cómo se forman y aprender qué relación tienen con el clima. ¿Qué te gustaría descubrir hoy?",
};
const SUGGESTIONS = [
  "¿Por qué las nubes son blancas?",
  "¿Cómo se forma un cumulonimbo?",
  "¿Qué nubes anuncian lluvia?",
  "Diferencia entre cirros y estratos",
];
const EMPTY_SUPPORT: SupportForm = { name: "", email: "", category: "Contenido educativo", description: "", consent: false };

function createId() {
  return globalThis.crypto?.randomUUID() ?? `${Date.now()}-${Math.random()}`;
}

function formatTime(ts: number) {
  return new Date(ts).toLocaleString("es-CO", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

function parseHistory(raw: string | null): HistoryItem[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.filter(
      (item): item is HistoryItem =>
        typeof item === "object" && item !== null && "q" in item && "ts" in item &&
        typeof item.q === "string" && typeof item.ts === "number",
    ).slice(0, 50);
  } catch {
    return [];
  }
}

function Index() {
  const [msgs, setMsgs] = useState<Msg[]>([WELCOME]);
  const [input, setInput] = useState("");
  const [consent, setConsent] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [dark, setDark] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [supportOpen, setSupportOpen] = useState(false);
  const [support, setSupport] = useState<SupportForm>(EMPTY_SUPPORT);
  const [supportStatus, setSupportStatus] = useState<"idle" | "copied" | "error">("idle");
  const endRef = useRef<HTMLDivElement>(null);
  const hydrated = useHydrated();
  const askNexus = useServerFn(askNexusQuestion);

  const chatMutation = useMutation<NexusChatResult, Error, ChatVariables>({
    mutationFn: (variables) => askNexus({ data: variables.data }),
    onSuccess: (result, variables) => {
      if (result.ok) {
        setMsgs((current) => [
          ...current,
          { id: createId(), role: "bot", text: result.answer, sources: result.sources },
        ]);
      } else {
        setMsgs((current) => [
          ...current,
          { id: createId(), role: "bot", text: result.error, isError: true, retryInput: variables.data },
        ]);
      }
    },
    onError: (_error, variables) => {
      setMsgs((current) => [
        ...current,
        {
          id: createId(),
          role: "bot",
          text: "No pude completar la solicitud. Tu pregunta no se perdió: usa Reintentar para volver a intentarlo.",
          isError: true,
          retryInput: variables.data,
        },
      ]);
    },
  });
  const thinking = chatMutation.isPending;

  useEffect(() => {
    try {
      setHistory(parseHistory(window.localStorage.getItem(HISTORY_KEY)));
      setDark(window.localStorage.getItem(THEME_KEY) === "dark");
    } catch {
      // El chat funciona aunque el navegador bloquee el almacenamiento local.
    }
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    try { window.localStorage.setItem(THEME_KEY, dark ? "dark" : "light"); } catch { /* sin persistencia */ }
  }, [dark]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs, thinking]);

  const saveHistory = (items: HistoryItem[]) => {
    setHistory(items);
    try { window.localStorage.setItem(HISTORY_KEY, JSON.stringify(items)); } catch { /* sin persistencia */ }
  };

  const send = (text: string) => {
    const question = text.trim();
    if (!question || thinking || !consent) return;
    const context = msgs
      .filter((message) => !message.isError && message.id !== WELCOME.id)
      .slice(-(MAX_CHAT_MESSAGES - 1))
      .map((message) => ({ role: message.role === "user" ? "user" as const : "assistant" as const, content: message.text }));
    const data: NexusChatInput = { consent: true, messages: [...context, { role: "user", content: question }] };
    setMsgs((current) => [...current, { id: createId(), role: "user", text: question }]);
    saveHistory([{ q: question, ts: Date.now() }, ...history].slice(0, 50));
    setInput("");
    setShowHistory(false);
    chatMutation.mutate({ data, question } satisfies ChatVariables);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      send(input);
    }
  };

  const copyAnswer = async (message: Msg) => {
    try {
      await navigator.clipboard.writeText(message.text);
      setCopiedId(message.id);
      window.setTimeout(() => setCopiedId(null), 1_600);
    } catch {
      setCopiedId(null);
    }
  };

  const resetConversation = () => {
    setMsgs([WELCOME]);
    setInput("");
    chatMutation.reset();
  };

  const submitSupport = async (event: FormEvent) => {
    event.preventDefault();
    const conversation = msgs.slice(-6).map((message) => `${message.role === "user" ? "Usuario" : "NEXUS AI"}: ${message.text}`).join("\n");
    const request = [
      "Solicitud de revisión humana — NEXUS AI",
      `Nombre: ${support.name}`,
      `Correo: ${support.email}`,
      `Categoría: ${support.category}`,
      `Descripción: ${support.description}`,
      "Resumen de la conversación:",
      conversation,
    ].join("\n\n");
    try {
      await navigator.clipboard.writeText(request);
      setSupportStatus("copied");
    } catch {
      setSupportStatus("error");
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center p-2 sm:p-4">
      <div className="relative flex h-[98dvh] w-full max-w-3xl flex-col overflow-hidden rounded-[var(--radius)] border bg-card shadow-xl sm:h-[94dvh]">
        <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 bg-primary px-3 py-3 text-primary-foreground sm:flex sm:gap-3 sm:px-5 sm:py-4">
          <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-2.5">
            <div className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
              <CloudSun className="size-6" aria-hidden />
            </div>
            <div className="min-w-0">
              <h1 className="truncate font-display text-lg leading-tight sm:text-xl">NEXUS AI</h1>
              <p className="truncate text-[11px] opacity-85 sm:text-xs">Tutor de nubes y meteorología · NVIDIA Nemotron</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setDark((value) => !value)}
              aria-label={dark ? "Activar modo claro" : "Activar modo oscuro"}
              title={dark ? "Modo claro" : "Modo oscuro"}
              className="grid size-9 place-items-center rounded-full transition hover:bg-primary-foreground/15 focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>
            <button
              type="button"
              onClick={() => setShowHistory((value) => !value)}
              aria-expanded={showHistory}
              className="flex h-9 items-center gap-1.5 rounded-full px-2.5 text-xs transition hover:bg-primary-foreground/15 focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <History className="size-4" /> <span className="hidden sm:inline">Historial</span>
            </button>
            <Dialog open={supportOpen} onOpenChange={setSupportOpen}>
              <DialogTrigger asChild>
                <button
                  type="button"
                  className="flex h-9 items-center gap-1.5 rounded-full bg-primary-foreground/15 px-2.5 text-xs transition hover:bg-primary-foreground/25 focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  <LifeBuoy className="size-4" /> <span className="hidden md:inline">Ayuda humana</span>
                </button>
              </DialogTrigger>
              <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
                <DialogHeader>
                  <DialogTitle className="font-display">Solicitar revisión humana</DialogTitle>
                  <DialogDescription>
                    Prepara una solicitud para compartirla con una persona responsable. Esta demostración no envía mensajes a agentes reales.
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={submitSupport} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="support-name">Nombre</Label>
                      <Input id="support-name" required value={support.name} onChange={(event) => setSupport({ ...support, name: event.target.value })} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="support-email">Correo</Label>
                      <Input id="support-email" required type="email" value={support.email} onChange={(event) => setSupport({ ...support, email: event.target.value })} />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="support-category">Categoría</Label>
                    <select id="support-category" value={support.category} onChange={(event) => setSupport({ ...support, category: event.target.value })} className="h-9 w-full rounded-md border bg-background px-3 text-sm">
                      <option>Contenido educativo</option>
                      <option>Observación del cielo</option>
                      <option>Error técnico</option>
                      <option>Privacidad</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="support-description">Descripción</Label>
                    <Textarea id="support-description" required value={support.description} onChange={(event) => setSupport({ ...support, description: event.target.value })} placeholder="Explica qué necesitas que revise una persona…" />
                  </div>
                  <label className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                    <input type="checkbox" required checked={support.consent} onChange={(event) => setSupport({ ...support, consent: event.target.checked })} className="mt-0.5" />
                    <span>Acepto incluir mi información y un resumen de las últimas intervenciones en el texto que voy a copiar.</span>
                  </label>
                  <div className="rounded-lg bg-warn p-3 text-xs leading-relaxed">
                    Esta es una demostración. Tu solicitud todavía no se ha enviado a un agente real.
                  </div>
                  {supportStatus === "copied" && <p role="status" className="text-xs font-medium text-primary">Solicitud copiada. Ya puedes entregarla al canal humano de tu institución; no se envió desde esta aplicación.</p>}
                  {supportStatus === "error" && <p role="alert" className="text-xs font-medium text-destructive">El navegador no permitió copiarla. Revisa el permiso del portapapeles e inténtalo de nuevo.</p>}
                  <button type="submit" className="flex w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition hover:opacity-90">
                    <Copy className="size-4" /> Copiar solicitud
                  </button>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </header>

        <div className="flex items-start gap-2 border-b bg-warn px-4 py-2 text-[11px] leading-relaxed sm:px-5 sm:text-xs">
          <Bot className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p><strong>Estás conversando con una inteligencia artificial.</strong> Puede equivocarse. No compartas datos personales; tus preguntas se procesan mediante OpenRouter y NVIDIA.</p>
        </div>

        {showHistory && (
          <aside className="absolute inset-y-0 right-0 z-20 flex w-72 max-w-[88%] flex-col border-l bg-card shadow-lg animate-in slide-in-from-right">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <h2 className="font-display text-base">Historial de preguntas</h2>
              <button type="button" onClick={() => setShowHistory(false)} aria-label="Cerrar historial" className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"><X className="size-4" /></button>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto p-3">
              {history.length === 0 ? (
                <p className="px-1 py-2 text-xs text-muted-foreground">Aún no has hecho preguntas. Se guardarán solo en este navegador.</p>
              ) : history.map((item, index) => (
                <button
                  type="button"
                  key={`${item.ts}-${index}`}
                  disabled={thinking || !consent}
                  onClick={() => send(item.q)}
                  className="w-full rounded-lg border bg-muted px-3 py-2 text-left transition hover:bg-secondary disabled:opacity-50"
                >
                  <span className="block text-sm">{item.q}</span>
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">{formatTime(item.ts)}</span>
                </button>
              ))}
            </div>
            {history.length > 0 && (
              <div className="border-t p-3">
                <button type="button" onClick={() => saveHistory([])} className="w-full rounded-full border px-3 py-2 text-xs transition hover:bg-muted">Borrar historial</button>
              </div>
            )}
          </aside>
        )}

        <div className="chat-scroll flex-1 space-y-5 overflow-y-auto bg-background px-3 py-5 sm:px-5 sm:py-6" aria-live="polite">
          {msgs.map((message) => (
            <div key={message.id} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"} animate-in fade-in slide-in-from-bottom-2`}>
              <div className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[82%] ${message.role === "user" ? "rounded-br-sm bg-primary text-primary-foreground" : "rounded-bl-sm border bg-card"} ${message.isError ? "border-destructive/50" : ""}`}>
                {message.role === "bot" && <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">NEXUS AI · Respuesta generada por IA</p>}
                <p className="whitespace-pre-wrap">{message.text}</p>

                {message.sources && message.sources.length > 0 && (
                  <div className="mt-3 space-y-2 border-t pt-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">📚 Fuentes y referencias oficiales</p>
                    <p className="text-[11px] text-muted-foreground">La explicación proviene del conocimiento general de la IA; contrasta la información en estas fuentes.</p>
                    {message.sources.map((source) => (
                      <a key={source.url} href={source.url} target="_blank" rel="noreferrer" className="block rounded-lg bg-secondary px-3 py-2 text-xs text-secondary-foreground underline decoration-primary/30 underline-offset-2 transition hover:bg-secondary/70">
                        <span className="font-semibold">{source.title}</span><br /><span className="no-underline opacity-80">{source.publisher}</span>
                      </a>
                    ))}
                  </div>
                )}
                {message.role === "bot" && !message.isError && message.id !== WELCOME.id && message.sources?.length === 0 && (
                  <p className="mt-3 border-t pt-3 text-[11px] text-muted-foreground">No se encontraron referencias verificables para esta respuesta. La información se basa en el conocimiento general de la IA.</p>
                )}
                {message.role === "bot" && !message.isError && message.id !== WELCOME.id && (
                  <p className="mt-2 text-[11px] text-muted-foreground">⚙️ Criterios: tu pregunta, el contexto reciente y una explicación divulgativa. No se tomó ninguna decisión automatizada.</p>
                )}

                {message.role === "bot" && (
                  <div className="mt-3 flex items-center gap-1 border-t pt-2">
                    <button type="button" onClick={() => copyAnswer(message)} aria-label="Copiar respuesta" className="flex items-center gap-1 rounded-full px-2 py-1 text-[11px] text-muted-foreground transition hover:bg-muted hover:text-foreground">
                      {copiedId === message.id ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {copiedId === message.id ? "Copiada" : "Copiar"}
                    </button>
                    {message.id !== WELCOME.id && !message.isError && (
                      <>
                        <button type="button" aria-label="Valorar respuesta positivamente" aria-pressed={message.feedback === "up"} onClick={() => setMsgs((current) => current.map((item) => item.id === message.id ? { ...item, feedback: "up" } : item))} className={`rounded-full p-1.5 transition hover:bg-muted ${message.feedback === "up" ? "text-primary" : "text-muted-foreground"}`}><ThumbsUp className="size-3.5" /></button>
                        <button type="button" aria-label="Valorar respuesta negativamente" aria-pressed={message.feedback === "down"} onClick={() => setMsgs((current) => current.map((item) => item.id === message.id ? { ...item, feedback: "down" } : item))} className={`rounded-full p-1.5 transition hover:bg-muted ${message.feedback === "down" ? "text-primary" : "text-muted-foreground"}`}><ThumbsDown className="size-3.5" /></button>
                        {message.feedback && <span className="ml-1 text-[11px] text-muted-foreground">Gracias por tu valoración</span>}
                      </>
                    )}
                    {message.isError && message.retryInput && (
                      <button type="button" disabled={thinking} onClick={() => chatMutation.mutate({ data: message.retryInput!, question: message.retryInput!.messages.at(-1)?.content ?? "" })} className="ml-auto flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition hover:bg-muted disabled:opacity-50">
                        <RotateCcw className="size-3.5" /> Reintentar
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
          {thinking && (
            <div className="flex justify-start" role="status">
              <div className="flex items-center gap-2 rounded-2xl rounded-bl-sm border bg-card px-4 py-3 text-sm text-muted-foreground">
                NEXUS AI está pensando...
                <span className="flex gap-1" aria-hidden>{[0, 1, 2].map((item) => <span key={item} className="thinking-dot size-1.5 rounded-full bg-primary" />)}</span>
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        <div className="border-t bg-card px-3 pt-3 sm:px-5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-muted-foreground">Explora el cielo</p>
            <button type="button" onClick={resetConversation} disabled={thinking} className="flex items-center gap-1 text-[11px] text-muted-foreground transition hover:text-foreground disabled:opacity-50"><RotateCcw className="size-3" /> Reiniciar conversación</button>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {SUGGESTIONS.map((suggestion) => (
              <button type="button" key={suggestion} onClick={() => send(suggestion)} disabled={thinking || !consent} className="shrink-0 rounded-full border bg-muted px-3 py-1.5 text-xs transition hover:bg-secondary disabled:opacity-50">{suggestion}</button>
            ))}
          </div>
        </div>

        <form onSubmit={(event) => { event.preventDefault(); send(input); }} className="bg-card px-3 pb-3 pt-2 sm:px-5 sm:pb-4">
          <div className="flex items-end gap-2">
            <Textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              aria-label="Pregunta sobre nubes"
              maxLength={MAX_MESSAGE_CHARS}
              rows={1}
              placeholder={consent ? "Pregunta sobre una nube o el clima…" : "Acepta el procesamiento para escribir…"}
              disabled={!consent || thinking}
              style={{ resize: "none" }}
              className="max-h-28 min-h-11 flex-1 resize-none rounded-2xl bg-background px-4 py-3 text-sm shadow-none focus-visible:ring-2"
            />
            <button type="submit" disabled={thinking || !input.trim() || !consent} aria-label="Enviar pregunta" className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition hover:opacity-90 disabled:opacity-40">
              <Send className="size-4" />
            </button>
          </div>
          <label className="mt-2 flex items-start gap-2 text-[11px] leading-relaxed text-muted-foreground">
            <input type="checkbox" checked={consent} disabled={!hydrated} onChange={(event) => setConsent(event.target.checked)} style={{ accentColor: "var(--primary)" }} className="mt-0.5 shrink-0" />
            <span>Acepto que mis preguntas y el contexto reciente se procesen mediante OpenRouter y NVIDIA para recibir una respuesta. El historial de preguntas se guarda solo en este navegador. Enter para enviar; Shift + Enter para una nueva línea.</span>
          </label>
        </form>
      </div>
    </main>
  );
}
