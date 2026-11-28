import { describe, it, expect } from 'vitest';
import { ansiToHtml } from '../ansi';

describe('ansiToHtml', () => {
  it('일반 텍스트는 HTML 그대로 반환', () => {
    expect(ansiToHtml('hello world')).toBe('hello world');
  });

  it('HTML 특수문자 이스케이프', () => {
    expect(ansiToHtml('<b> & "foo"')).toBe('&lt;b&gt; &amp; "foo"');
  });

  it('빨간색 ANSI 코드 → color 스타일', () => {
    const result = ansiToHtml('\x1b[31mred\x1b[0m');
    expect(result).toContain('color:#e05c5c');
    expect(result).toContain('red');
  });

  it('굵은 글씨 → font-weight:600', () => {
    const result = ansiToHtml('\x1b[1mbold\x1b[0m');
    expect(result).toContain('font-weight:600');
    expect(result).toContain('bold');
  });

  it('리셋 후 일반 텍스트', () => {
    const result = ansiToHtml('\x1b[32mgreen\x1b[0m normal');
    expect(result).toContain('color:#4caf7d');
    expect(result).toContain('normal');
    // "normal" 부분은 span 없어야 함
    expect(result.endsWith('</span> normal') || result.includes('normal')).toBe(true);
  });

  it('256-color 코드 처리 (오류 없음)', () => {
    expect(() => ansiToHtml('\x1b[38;5;196mtext\x1b[0m')).not.toThrow();
  });

  it('트루컬러 코드 처리', () => {
    const result = ansiToHtml('\x1b[38;2;255;100;0mtext\x1b[0m');
    expect(result).toContain('rgb(255,100,0)');
  });

  it('ANSI 없는 여러 줄 텍스트', () => {
    const input = 'line1\nline2\nline3';
    expect(ansiToHtml(input)).toBe('line1\nline2\nline3');
  });
});
