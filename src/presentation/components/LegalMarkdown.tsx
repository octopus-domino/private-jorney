import { Fragment, type ReactNode } from 'react';

const inlineTokens = /(\*\*[^*]+\*\*|\[[^\]\n]+\]\([^)\s]+\)|https:\/\/[^\s<>]+)/gu;

function inline(text: string): ReactNode[] {
  return text.split(inlineTokens).map((token, index) => {
    if (token.startsWith('**') && token.endsWith('**'))
      return <strong key={index}>{token.slice(2, -2)}</strong>;
    const link = /^\[([^\]]+)\]\((https:\/\/[^)]+)\)$/u.exec(token);
    const url = token.startsWith('https://') ? token.replace(/[.,;]+$/u, '') : link?.[2];
    if (url) {
      return <Fragment key={index}>
        <a href={url}>{link?.[1] ?? url}</a>{link ? '' : token.slice(url.length)}
      </Fragment>;
    }
    return token;
  });
}

function cells(line: string) {
  return line.trim().slice(1, -1).split('|').map(cell => cell.trim());
}

export function LegalMarkdown({ text, title = false }: { text: string; title?: boolean }) {
  return <>{text.trim().split(/\n\s*\n/u).map((block, index) => {
    if (!title && index === 0 && block.startsWith('# ')) return null;
    if (block.startsWith('# ')) return <h3 key={index}>{inline(block.slice(2))}</h3>;
    if (block.startsWith('### ')) return <h3 key={index}>{inline(block.slice(4))}</h3>;
    if (block.startsWith('## ')) return <h3 key={index}>{inline(block.slice(3))}</h3>;
    if (block.startsWith('|') && block.split('\n')[1]?.startsWith('|---')) {
      const [header = '', , ...rows] = block.split('\n');
      return <div key={index} className="journey-legal-table" tabIndex={0}>
        <table>
          <thead><tr>{cells(header).map((cell, i) => <th key={i} scope="col">{inline(cell)}</th>)}</tr></thead>
          <tbody>{rows.map((row, i) => <tr key={i}>{cells(row).map((cell, j) => <td key={j}>{inline(cell)}</td>)}</tr>)}</tbody>
        </table>
      </div>;
    }
    if (block.startsWith('- ')) return <ul key={index}>{block.split('\n- ').map((line, i) =>
      <li key={i}>{inline(i === 0 ? line.slice(2) : line)}</li>)}</ul>;
    if (block.startsWith('> ')) return <blockquote key={index}>{inline(block.replace(/^> /gmu, ''))}</blockquote>;
    return <p key={index}>{inline(block)}</p>;
  })}</>;
}
