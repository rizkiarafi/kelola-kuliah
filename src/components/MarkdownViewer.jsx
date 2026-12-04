import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkBreaks from 'remark-breaks';

const markdownComponents = {
  h1: ({ children }) => (
    <h1 className="text-lg font-bold text-[#102118] mt-4 first:mt-0 mb-2 leading-snug tracking-tight">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="text-base font-bold text-[#102118] mt-4 first:mt-0 mb-1.5 leading-snug">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="text-sm font-bold text-[#102118] mt-3 first:mt-0 mb-1 leading-snug">
      {children}
    </h3>
  ),
  h4: ({ children }) => (
    <h4 className="text-sm font-semibold text-[#102118] mt-3 first:mt-0 mb-1">{children}</h4>
  ),
  h5: ({ children }) => (
    <h5 className="text-sm font-semibold text-[#102118] mt-3 first:mt-0 mb-1">{children}</h5>
  ),
  h6: ({ children }) => (
    <h6 className="text-sm font-semibold text-[#102118] mt-3 first:mt-0 mb-1">{children}</h6>
  ),
  p: ({ children }) => (
    <p className="text-sm text-[#26382E] leading-relaxed my-2 first:mt-0 last:mb-0 break-words">
      {children}
    </p>
  ),
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-[#14532D] underline decoration-[#14532D]/60 underline-offset-2 hover:text-[#0E3B26] font-medium break-all"
    >
      {children}
    </a>
  ),
  ul: ({ children }) => (
    <ul className="list-disc pl-5 my-2 space-y-1 text-sm text-[#26382E] leading-relaxed">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="list-decimal pl-5 my-2 space-y-1 text-sm text-[#26382E] leading-relaxed">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="break-words [&>p]:my-0.5">{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="my-3 pl-3.5 py-1.5 border-l-[3px] border-[#165B3A] bg-[#F2F7F4] rounded-r-lg text-sm text-[#26382E]">
      {children}
    </blockquote>
  ),
  pre: ({ children }) => (
    <pre className="my-3 p-3.5 rounded-xl bg-[#102118] text-[#E6F4EC] text-xs font-mono leading-relaxed overflow-x-auto max-w-full">
      {children}
    </pre>
  ),
  hr: () => <hr className="my-4 border-t border-[#D4DFD8]" />,
  table: ({ children }) => (
    <div className="my-3 overflow-x-auto rounded-lg border border-[#D4DFD8]">
      <table className="min-w-full text-left text-xs border-collapse">{children}</table>
    </div>
  ),
  thead: ({ children }) => (
    <thead className="bg-[#F2F7F4] text-[#102118] font-semibold">{children}</thead>
  ),
  th: ({ children }) => (
    <th className="px-3 py-2 border-b border-[#D4DFD8] whitespace-nowrap">{children}</th>
  ),
  td: ({ children }) => (
    <td className="px-3 py-2 border-b border-[#E6EFEA] text-[#26382E] align-top">{children}</td>
  ),
  img: ({ src, alt }) => (
    <img
      src={src}
      alt={alt || 'Gambar dalam deskripsi tugas'}
      loading="lazy"
      className="max-w-full h-auto rounded-lg border border-[#D4DFD8] my-2"
    />
  ),
  input: ({ type, checked }) => {
    if (type === 'checkbox') {
      return (
        <input
          type="checkbox"
          checked={Boolean(checked)}
          disabled
          readOnly
          aria-label="Item checklist tugas"
          className="mr-2 align-middle accent-[#165B3A] pointer-events-none"
        />
      );
    }
    return null;
  },
  strong: ({ children }) => <strong className="font-semibold text-[#102118]">{children}</strong>,
  del: ({ children }) => <del className="line-through text-[#4E5E55]">{children}</del>,
};

/**
 * Renders task descriptions safely as formatted GitHub-flavored Markdown.
 */
export default function MarkdownViewer({ content }) {
  if (!content) return null;

  return (
    <div className="md-viewer min-w-0">
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]} components={markdownComponents}>
        {content}
      </ReactMarkdown>
    </div>
  );
}
