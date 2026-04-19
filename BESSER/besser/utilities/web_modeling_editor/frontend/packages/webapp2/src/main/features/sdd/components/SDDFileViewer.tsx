/**
 * SDDFileViewer — Content viewer displayed as a tab in the editor area.
 * Renders .md files with proper markdown styling and BUML with code highlighting.
 */

import React from 'react';
import { FileText, Code, Link2, Pencil, Download, Copy, Check } from 'lucide-react';
import { MarkdownViewer } from './MarkdownViewer';

export type SDDViewerFileId = 'requirements' | 'design' | 'buml' | 'traceability';

interface SDDFileViewerProps {
  fileId: SDDViewerFileId;
  title: string;
  content: string;
}

const fileIcons: Record<SDDViewerFileId, React.ReactNode> = {
  requirements: <FileText className="size-4 text-blue-400" />,
  design: <Pencil className="size-4 text-purple-400" />,
  buml: <Code className="size-4 text-emerald-400" />,
  traceability: <Link2 className="size-4 text-amber-400" />,
};

const fileTitles: Record<SDDViewerFileId, string> = {
  requirements: 'Especificación de Requisitos',
  design: 'Diseño Conceptual',
  buml: 'Diagrama de Clases (B-UML)',
  traceability: 'Matriz de Trazabilidad',
};

export const SDDFileViewer: React.FC<SDDFileViewerProps> = ({ fileId, title, content }) => {
  const [copied, setCopied] = React.useState(false);
  const isMarkdown = fileId !== 'buml';

  const handleCopy = () => {
    navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const ext = isMarkdown ? '.md' : '.py';
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title}${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex h-full flex-col bg-background">
      {/* File header */}
      <div className="flex items-center justify-between border-b border-border bg-muted/30 px-4 py-2">
        <div className="flex items-center gap-2">
          {fileIcons[fileId]}
          <span className="text-sm font-semibold">{fileTitles[fileId]}</span>
          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground">
            {isMarkdown ? 'MD' : 'BUML'}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={handleCopy}
            className="flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-[10px] font-semibold text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            {copied ? <Check className="size-3 text-emerald-400" /> : <Copy className="size-3" />}
            {copied ? 'Copiado' : 'Copiar'}
          </button>
          <button
            onClick={handleDownload}
            className="flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-[10px] font-semibold text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <Download className="size-3" /> Descargar
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6">
        {isMarkdown ? (
          <MarkdownViewer content={content} />
        ) : (
          <div className="rounded-lg border border-border bg-muted/30 p-4">
            <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-foreground">
              <code>{content}</code>
            </pre>
          </div>
        )}
      </div>
    </div>
  );
};
