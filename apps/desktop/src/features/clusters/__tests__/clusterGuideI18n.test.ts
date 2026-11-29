import { describe, it, expect } from 'vitest';
import ko from '../../../i18n/ko';
import en from '../../../i18n/en';

describe('clusterGuide i18n', () => {
  it('ko와 en의 키가 같다', () => {
    expect(Object.keys(ko.clusterGuide).sort()).toEqual(Object.keys(en.clusterGuide).sort());
  });

  it('문구에 vue-i18n 예약 문자(@, |, $)를 쓰지 않는다', () => {
    for (const messages of [ko.clusterGuide, en.clusterGuide]) {
      for (const value of Object.values(messages)) {
        expect(value).not.toMatch(/[@|$]/);
      }
    }
  });
});
