import { readFileSync } from 'node:fs';
import { greet } from '../src/greet';

describe('greet', () => {
  it('名前を含む挨拶を返す', () => {
    expect(greet('世界')).toBe('こんにちは、世界');
  });

  // @types/node の型が jest のテストから使えることを確かめる
  it('node の API を型つきで呼べる', () => {
    const text: string = readFileSync(__filename, 'utf8');
    expect(text.length).toBeGreaterThan(0);
  });
});
