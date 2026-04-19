/**
 * SDDPipelineDialog — Visual pipeline progress with streaming output.
 * Shows a node-based graph of the 3 agents and real-time output.
 */
import React from 'react';
import { X, Loader2, CheckCircle2, XCircle, Circle } from 'lucide-react';

export type StepStatus = 'idle' | 'active' | 'done' | 'error';

export interface PipelineState {
  analyst: StepStatus;
  architect: StepStatus;
  traceability: StepStatus;
  log: string[];
}

interface Props {
  open: boolean;
  state: PipelineState;
  onClose: () => void;
}

const StepIcon: React.FC<{ status: StepStatus }> = ({ status }) => {
  switch (status) {
    case 'active': return <Loader2 className="size-5 animate-spin text-blue-400" />;
    case 'done': return <CheckCircle2 className="size-5 text-emerald-400" />;
    case 'error': return <XCircle className="size-5 text-red-400" />;
    default: return <Circle className="size-5 text-muted-foreground/40" />;
  }
};

const stepBg: Record<StepStatus, string> = {
  idle: 'border-border/40 bg-muted/30',
  active: 'border-blue-500/40 bg-blue-500/10 shadow-[0_0_20px_rgba(59,130,246,0.15)]',
  done: 'border-emerald-500/30 bg-emerald-500/10',
  error: 'border-red-500/30 bg-red-500/10',
};

const STEPS = [
  { key: 'analyst', label: 'Analista de Negocio', desc: 'Analiza la idea y genera requisitos + reglas de negocio' },
  { key: 'architect', label: 'Arquitecto de Software', desc: 'Genera diseño conceptual + diagrama BUML' },
  { key: 'traceability', label: 'Agente de Trazabilidad', desc: 'Vincula requisitos ↔ diseño' },
] as const;

export const SDDPipelineDialog: React.FC<Props> = ({ open, state, onClose }) => {
  const logRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [state.log]);

  const allDone = state.analyst === 'done' && state.architect === 'done' && state.traceability === 'done';
  const hasError = state.analyst === 'error' || state.architect === 'error' || state.traceability === 'error';

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in-0">
      <div className="relative w-[680px] max-w-[95vw] overflow-hidden rounded-2xl border border-border bg-background shadow-2xl animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border bg-gradient-to-r from-indigo-600 to-purple-600 px-5 py-3">
          <div className="flex items-center gap-2 text-white">
            <span className="text-lg">⚡</span>
            <span className="text-sm font-bold">
              {allDone ? '¡Pipeline Completado!' : hasError ? 'Pipeline — Error' : 'Generando Especificación...'}
            </span>
          </div>
          {(allDone || hasError) && (
            <button onClick={onClose} className="flex size-7 items-center justify-center rounded-full bg-white/20 text-white hover:bg-white/30">
              <X className="size-4" />
            </button>
          )}
        </div>

        {/* Pipeline nodes */}
        <div className="flex items-center justify-center gap-0 px-6 py-5">
          {STEPS.map((step, i) => (
            <React.Fragment key={step.key}>
              {i > 0 && (
                <div className={`h-0.5 w-10 transition-colors duration-500 ${
                  state[step.key] !== 'idle' ? 'bg-gradient-to-r from-emerald-400 to-blue-400' : 'bg-border/40'
                }`} />
              )}
              <div className={`flex min-w-[160px] flex-col items-center gap-2 rounded-xl border px-4 py-3 transition-all duration-500 ${stepBg[state[step.key]]}`}>
                <StepIcon status={state[step.key]} />
                <span className="text-xs font-bold">{step.label}</span>
                <span className="text-center text-[10px] leading-tight text-muted-foreground">{step.desc}</span>
              </div>
            </React.Fragment>
          ))}
        </div>

        {/* Live log */}
        <div className="border-t border-border">
          <div className="px-5 py-2">
            <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
              📋 Salida del Agente
            </span>
          </div>
          <div
            ref={logRef}
            className="h-40 overflow-y-auto bg-muted/20 px-5 pb-4 font-mono text-xs leading-relaxed text-muted-foreground"
          >
            {state.log.length === 0 ? (
              <span className="italic">Esperando inicio del pipeline...</span>
            ) : (
              state.log.map((line, i) => (
                <div key={i} className={line.startsWith('✅') ? 'text-emerald-400 font-semibold' : line.startsWith('❌') ? 'text-red-400 font-semibold' : line.startsWith('🔄') ? 'text-blue-400' : ''}>
                  {line}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Close on done */}
        {(allDone || hasError) && (
          <div className="border-t border-border px-5 py-3">
            <button
              onClick={onClose}
              className="w-full rounded-lg bg-gradient-to-r from-indigo-600 to-purple-600 py-2 text-sm font-semibold text-white transition-all hover:shadow-lg"
            >
              {allDone ? '✅ Ver Resultados' : '❌ Cerrar'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
