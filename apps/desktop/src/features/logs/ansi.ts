/** Minimal ANSI escape → HTML span converter. */

const ANSI_COLORS_16: Record<number, string> = {
  30: '#3c3c3c', 31: '#e05c5c', 32: '#4caf7d', 33: '#e8a235',
  34: '#5b8af5', 35: '#c084fc', 36: '#22d3ee', 37: '#e8eaf0',
  90: '#6b7280', 91: '#f87171', 92: '#6ee7b7', 93: '#fcd34d',
  94: '#93c5fd', 95: '#d8b4fe', 96: '#67e8f9', 97: '#f3f4f6',
};

interface Span {
  text: string;
  color: string | null;
  bold: boolean;
}

export function ansiToHtml(raw: string): string {
  const spans = parseAnsi(raw);
  return spans
    .map((s) => {
      if (!s.color && !s.bold) return escHtml(s.text);
      const style: string[] = [];
      if (s.color) style.push(`color:${s.color}`);
      if (s.bold) style.push('font-weight:600');
      return `<span style="${style.join(';')}">${escHtml(s.text)}</span>`;
    })
    .join('');
}

function parseAnsi(input: string): Span[] {
  const result: Span[] = [];
  // matches ESC[ ... m
  const re = /\x1b\[([0-9;]*)m/g;
  let last = 0;
  let color: string | null = null;
  let bold = false;

  let m: RegExpExecArray | null;
  while ((m = re.exec(input)) !== null) {
    if (m.index > last) {
      result.push({ text: input.slice(last, m.index), color, bold });
    }
    const codes = m[1] ? m[1].split(';').map(Number) : [0];
    for (let i = 0; i < codes.length; i++) {
      const c = codes[i];
      if (c === 0) {
        color = null;
        bold = false;
      } else if (c === 1) {
        bold = true;
      } else if (c in ANSI_COLORS_16) {
        color = ANSI_COLORS_16[c] ?? null;
      } else if (c === 38 && codes[i + 1] === 5) {
        // 256-color: 38;5;n — approximate with a dimmed style
        color = `var(--color-text-secondary)`;
        i += 2;
      } else if (c === 38 && codes[i + 1] === 2) {
        // true color: 38;2;r;g;b
        const r = codes[i + 2] ?? 0;
        const g = codes[i + 3] ?? 0;
        const b = codes[i + 4] ?? 0;
        color = `rgb(${r},${g},${b})`;
        i += 4;
      }
    }
    last = m.index + m[0].length;
  }
  if (last < input.length) {
    result.push({ text: input.slice(last), color, bold });
  }
  return result;
}

function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
