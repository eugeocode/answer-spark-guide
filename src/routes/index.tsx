import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Aula Asistente — Prototipo de chatbot educativo" },
      { name: "description", content: "Simulación visual de una conversación con un asistente educativo." },
      { property: "og:title", content: "Aula Asistente — Prototipo" },
      { property: "og:description", content: "Simulación visual de un chatbot educativo." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

type Source = { title: string; ref: string };
type Msg = { id: number; role: "user" | "bot"; text: string; sources?: Source[]; unknown?: boolean };
type HistoryItem = { q: string; ts: number };

const HISTORY_KEY = "aula-historial";

const ANSWERS: { keys: string[]; text: string; sources: Source[] }[] = [
  {
    keys: ["matr", "inscrip"],
    text: "El periodo de matrícula ordinaria va del 1 al 15 de febrero. Debes ingresar al portal estudiantil, seleccionar tus asignaturas y descargar el recibo de pago.",
    sources: [{ title: "Calendario académico 2026", ref: "Secretaría académica · pág. 3" }, { title: "Guía de matrícula", ref: "Portal estudiantil" }],
  },
  {
    keys: ["fotos", "fotosíntesis", "fotosintesis", "planta"],
    text: "La fotosíntesis es el proceso por el cual las plantas transforman luz solar, agua y dióxido de carbono en glucosa y oxígeno. Ocurre principalmente en los cloroplastos.",
    sources: [{ title: "Biología General, cap. 8", ref: "Biblioteca digital" }],
  },
  {
    keys: ["horario", "biblioteca"],
    text: "La biblioteca atiende de lunes a viernes de 7:00 a.m. a 8:00 p.m. y los sábados de 8:00 a.m. a 1:00 p.m.",
    sources: [{ title: "Reglamento de biblioteca", ref: "Art. 12" }],
  },
];

const SUGGESTIONS = ["¿Cuándo es la matrícula?", "¿Qué es la fotosíntesis?", "Horario de la biblioteca", "¿Quién ganó el mundial de 1930?"];

function formatTime(ts: number) {
  return new Date(ts).toLocaleString("es-CO", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

function Index() {
  const [msgs, setMsgs] = useState<Msg[]>([
    { id: 0, role: "bot", text: "¡Hola! Soy tu asistente educativo. Pregúntame sobre trámites, horarios o temas de clase." },
  ]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(HISTORY_KEY);
      if (raw) setHistory(JSON.parse(raw));
    } catch { /* historial no disponible */ }
  }, []);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, thinking]);

  const saveHistory = (items: HistoryItem[]) => {
    setHistory(items);
    try { window.localStorage.setItem(HISTORY_KEY, JSON.stringify(items)); } catch { /* sin persistencia */ }
  };

  const send = (text: string) => {
    const t = text.trim();
    if (!t || thinking) return;
    setMsgs((m) => [...m, { id: Date.now(), role: "user", text: t }]);
    saveHistory([{ q: t, ts: Date.now() }, ...history].slice(0, 50));
    setInput("");
    setThinking(true);
    const low = t.toLowerCase();
    const hit = ANSWERS.find((a) => a.keys.some((k) => low.includes(k)));
    setTimeout(() => {
      setThinking(false);
      setMsgs((m) => [
        ...m,
        hit
          ? { id: Date.now(), role: "bot", text: hit.text, sources: hit.sources }
          : { id: Date.now(), role: "bot", text: "Lo siento, no tengo información sobre esa pregunta. Te recomiendo contactar a una persona de nuestro equipo.", unknown: true },
      ]);
    }, 1600);
  };

  return (
    <main className="min-h-screen flex items-center justify-center p-4">
      <div className="relative w-full max-w-2xl h-[90vh] flex flex-col bg-card rounded-[var(--radius)] border shadow-xl overflow-hidden">
        <header className="flex items-center gap-3 px-6 py-4 bg-primary text-primary-foreground">
          <div className="size-10 rounded-full bg-accent text-accent-foreground grid place-items-center font-display text-lg">A</div>
          <div className="flex-1">
            <h1 className="font-display text-xl leading-tight">Aula Asistente</h1>
            <p className="text-xs opacity-80">● En línea · Prototipo de demostración</p>
          </div>
          <button
            onClick={() => setShowHistory((v) => !v)}
            aria-expanded={showHistory}
            className="text-xs px-3 py-1.5 rounded-full bg-primary-foreground/15 hover:bg-primary-foreground/25 transition"
          >
            🕘 Historial
          </button>
        </header>

        <div className="px-5 py-2.5 bg-warn text-xs flex items-start gap-2 border-b">
          <span aria-hidden>⚠️</span>
          <p>
            <span className="font-bold">Recuerda:</span> este asistente es un agente de IA y puede equivocarse.
            Comprueba siempre la información importante con fuentes oficiales o con una persona del equipo.
          </p>
        </div>

        {showHistory && (
          <aside className="absolute inset-y-0 right-0 z-10 w-72 max-w-[85%] bg-card border-l shadow-lg flex flex-col animate-in slide-in-from-right">
            <div className="flex items-center justify-between px-4 py-3 border-b">
              <h2 className="font-display text-base">Historial de preguntas</h2>
              <button onClick={() => setShowHistory(false)} aria-label="Cerrar historial" className="text-muted-foreground hover:text-foreground text-lg leading-none">×</button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {history.length === 0 ? (
                <p className="text-xs text-muted-foreground px-1 py-2">Aún no has hecho preguntas. Tus preguntas aparecerán aquí.</p>
              ) : (
                history.map((h, i) => (
                  <button
                    key={`${h.ts}-${i}`}
                    onClick={() => { setShowHistory(false); send(h.q); }}
                    className="w-full text-left rounded-lg border bg-muted hover:bg-secondary transition px-3 py-2"
                  >
                    <span className="block text-sm">{h.q}</span>
                    <span className="block text-[11px] text-muted-foreground mt-0.5">{formatTime(h.ts)}</span>
                  </button>
                ))
              )}
            </div>
            {history.length > 0 && (
              <div className="p-3 border-t">
                <button
                  onClick={() => saveHistory([])}
                  className="w-full text-xs px-3 py-2 rounded-full border bg-background hover:bg-muted transition"
                >
                  Borrar historial
                </button>
              </div>
            )}
          </aside>
        )}

        <div className="flex-1 overflow-y-auto px-5 py-6 space-y-4 bg-background">
          {msgs.map((m) => (
            <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"} animate-in fade-in slide-in-from-bottom-2`}>
              <div className={`max-w-[80%] px-4 py-3 rounded-2xl text-sm leading-relaxed ${m.role === "user" ? "bg-primary text-primary-foreground rounded-br-sm" : "bg-card border rounded-bl-sm"}`}>
                <p>{m.text}</p>
                {m.sources && (
                  <div className="mt-3 pt-3 border-t space-y-1.5">
                    <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">Fuentes</p>
                    {m.sources.map((s, i) => (
                      <div key={i} className="flex gap-2 items-start text-xs bg-secondary text-secondary-foreground rounded-lg px-2.5 py-1.5">
                        <span className="font-bold">[{i + 1}]</span>
                        <span><span className="font-medium">{s.title}</span> — {s.ref}</span>
                      </div>
                    ))}
                  </div>
                )}
                {m.unknown && (
                  <div className="mt-3 rounded-xl bg-warn p-3 text-xs space-y-1">
                    <p className="font-bold">Contacto con atención humana</p>
                    <p>📧 orientacion@colegio-demo.edu</p>
                    <p>📞 +57 601 555 0123</p>
                    <p>🕘 Lunes a viernes, 8:00 a.m. – 5:00 p.m.</p>
                  </div>
                )}
              </div>
            </div>
          ))}
          {thinking && (
            <div className="flex justify-start">
              <div className="bg-card border rounded-2xl rounded-bl-sm px-4 py-3 flex items-center gap-2 text-sm text-muted-foreground">
                Pensando
                <span className="flex gap-1">
                  {[0, 1, 2].map((i) => <span key={i} className="thinking-dot size-1.5 rounded-full bg-primary" />)}
                </span>
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        <div className="px-5 pt-3 flex gap-2 flex-wrap border-t bg-card">
          {SUGGESTIONS.map((s) => (
            <button key={s} onClick={() => send(s)} disabled={thinking}
              className="text-xs px-3 py-1.5 rounded-full border bg-muted hover:bg-secondary transition disabled:opacity-50">{s}</button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex gap-2 p-4 bg-card">
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Escribe tu pregunta…"
            className="flex-1 rounded-full border bg-background px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring" />
          <button disabled={thinking || !input.trim()} className="rounded-full bg-accent text-accent-foreground px-5 text-sm font-medium hover:opacity-90 disabled:opacity-50">Enviar</button>
        </form>
      </div>
    </main>
  );
}
