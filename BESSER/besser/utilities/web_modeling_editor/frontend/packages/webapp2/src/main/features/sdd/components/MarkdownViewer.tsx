/**
 * MarkdownViewer — Renders markdown content with full styling
 */
import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface MarkdownViewerProps {
  content: string;
  className?: string;
}

export const MarkdownViewer: React.FC<MarkdownViewerProps> = ({ content, className = '' }) => {
  return (
    <div className={`sdd-markdown prose prose-sm dark:prose-invert max-w-none ${className}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
      <style>{`
        .sdd-markdown {
          font-size: 13px;
          line-height: 1.7;
          color: hsl(var(--foreground));
        }
        .sdd-markdown h1 {
          font-size: 1.5em;
          font-weight: 700;
          border-bottom: 1px solid hsl(var(--border));
          padding-bottom: 0.4em;
          margin-top: 1.2em;
          margin-bottom: 0.6em;
        }
        .sdd-markdown h2 {
          font-size: 1.25em;
          font-weight: 700;
          border-bottom: 1px solid hsl(var(--border) / 0.5);
          padding-bottom: 0.3em;
          margin-top: 1.1em;
          margin-bottom: 0.5em;
        }
        .sdd-markdown h3 {
          font-size: 1.1em;
          font-weight: 600;
          margin-top: 1em;
          margin-bottom: 0.4em;
        }
        .sdd-markdown h4, .sdd-markdown h5, .sdd-markdown h6 {
          font-size: 1em;
          font-weight: 600;
          margin-top: 0.8em;
          margin-bottom: 0.3em;
        }
        .sdd-markdown p {
          margin: 0.5em 0;
        }
        .sdd-markdown ul, .sdd-markdown ol {
          padding-left: 1.5em;
          margin: 0.4em 0;
        }
        .sdd-markdown li {
          margin: 0.15em 0;
        }
        .sdd-markdown code {
          background: hsl(var(--muted));
          border-radius: 4px;
          padding: 0.15em 0.4em;
          font-size: 0.88em;
          font-family: 'JetBrains Mono', 'Fira Code', monospace;
        }
        .sdd-markdown pre {
          background: hsl(var(--muted));
          border: 1px solid hsl(var(--border));
          border-radius: 8px;
          padding: 0.8em 1em;
          overflow-x: auto;
          margin: 0.6em 0;
        }
        .sdd-markdown pre code {
          background: none;
          padding: 0;
          font-size: 0.85em;
        }
        .sdd-markdown table {
          width: 100%;
          border-collapse: collapse;
          margin: 0.6em 0;
          font-size: 0.92em;
        }
        .sdd-markdown th, .sdd-markdown td {
          border: 1px solid hsl(var(--border));
          padding: 0.4em 0.7em;
          text-align: left;
        }
        .sdd-markdown th {
          background: hsl(var(--muted));
          font-weight: 600;
        }
        .sdd-markdown blockquote {
          border-left: 3px solid hsl(var(--brand) / 0.4);
          padding-left: 1em;
          margin: 0.5em 0;
          color: hsl(var(--muted-foreground));
        }
        .sdd-markdown strong {
          font-weight: 700;
        }
        .sdd-markdown hr {
          border: none;
          border-top: 1px solid hsl(var(--border));
          margin: 1em 0;
        }
        .sdd-markdown a {
          color: hsl(var(--brand));
          text-decoration: underline;
        }
      `}</style>
    </div>
  );
};
