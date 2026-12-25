import assert from 'node:assert/strict';
import test from 'node:test';
import type * as Weather from '../lib/api/weather';
import { loadModule } from './helpers/loadModule';

const api = loadModule<typeof Weather>('lib/api/weather.ts', {
  '@/lib/supabase': {}, '@/lib/api/kakaoLocal': {}, '@/lib/sun': {}, '@/constants/weather': {},
  '@/lib/providerErrors': {}, '@/stores/useLocationPrivacyStore': {},
});
const clear = (feels: number) => api.scoreWeather(feels, 0, 0, 2, 0);
type Hour = Partial<Weather.KmaHour>;
const hours = (changes: Record<number, Hour> = {}, base: Hour = {}): Weather.KmaHour[] =>
  Array.from({ length: 12 }, (_, i) => ({ date: '20261225', time: `${String(9 + i).padStart(2, '0')}00`, tmp: 20,
    pop: 0, pty: 0, sky: 1, wsd: 2, reh: 50, ...base, ...changes[i] }));
const comment = (feels: number, list = hours(), wind = 2, score = 100) => api.weatherComment(list, feels, wind, score);

test('맑은 날 점수는 체감온도로 정해지고 심한 추위는 비추천이다', () => {
  const expected = [[26, 100], [13, 100], [12, 96], [5, 68], [0, 48], [-5, 28], [-11, 5], [-30, 5], [27, 96], [35, 64], [41, 40], [50, 40]];
  for (const [feels, score] of expected) assert.equal(clear(feels), score, `체감 ${feels}도`);
  assert.equal(api.gradeOf(clear(-11)).grade, '비추천');
  assert.equal(api.gradeOf(clear(-5)).grade, '비추천');
  assert.equal(api.gradeOf(clear(0)).grade, '주의');
  assert.equal(api.gradeOf(clear(5)).grade, '보통');
});

test('강수·낙뢰·강풍 감점은 그대로다', () => {
  assert.equal(api.scoreWeather(20, 30, 0, 0, 0), 80);
  assert.equal(api.scoreWeather(20, 60, 1, 0, 0), 10);
  assert.equal(api.scoreWeather(20, 0, 0, 0, 1), 40);
  assert.equal(api.scoreWeather(20, 0, 0, 7, 0), 85);
  assert.equal(api.scoreWeather(20, 0, 0, 10, 0), 70);
});

test('문구는 지금의 위험, 심한 추위·더위, 곧 올 비, 바람, 일반 순서로 하나만 고른다', () => {
  const cases: [string, string][] = [
    [comment(-20, hours({ 0: { lgt: 1, pty: 1 } })), '천둥·번개 위험, 지금은 쉬세요'],
    [comment(-20, hours({ 0: { pty: 3 } })), '눈이 와요. 오늘은 쉬세요'],
    [comment(20, hours({}, { pty: 1, pop: 80 })), '비가 계속 와요. 오늘은 쉬세요'],
    [comment(20, hours({}, { pop: 70 })), '곧 비가 와요. 오늘은 쉬세요'],
    [comment(20, hours({ 0: { pty: 1 }, 1: { pop: 80 } })), '11시부터 비가 그쳐요'],
    [comment(20, hours({ 0: { pty: 1 }, 5: { lgt: 1 } })), '14시쯤 천둥·번개 예보가 있어요'],
    [comment(-5, hours({ 3: { pty: 1 } })), '매우 추워요. 오늘은 쉬세요'],
    [comment(35), '매우 더워요. 자주 쉬세요'],
    [comment(20, hours({ 3: { lgt: 1, pty: 1 } })), '12시쯤 천둥·번개 예보가 있어요'],
    [comment(20, hours({ 3: { pty: 1 } }), 9), '12시쯤 비가 와요'],
    [comment(1, hours({ 3: { pty: 3 } })), '12시쯤 눈이 와요'],
    [comment(3, hours(), 7), '바람이 강해요. 옆바람 조심하세요'],
    [comment(-4), '많이 추워요. 방한 장비를 챙기세요'], [comment(5), '많이 추워요. 방한 장비를 챙기세요'],
    [comment(6), '쌀쌀해요. 겉옷을 챙기세요'], [comment(12), '쌀쌀해요. 겉옷을 챙기세요'],
    [comment(13), '달리기 좋은 날씨예요'], [comment(28), '달리기 좋은 날씨예요'],
    [comment(29), '더워요. 물을 챙기세요'],
  ];
  for (const [actual, expected] of cases) assert.equal(actual, expected);
});

test('모든 조합에서 문구는 줄바꿈 없이 짧고, 보통 이하 등급에는 좋은 날씨라고 하지 않는다', () => {
  for (let feels = -20; feels <= 45; feels++) for (const wind of [0, 5, 7, 10]) for (const pop of [0, 10, 30, 59, 60, 90]) {
    for (const pty of [0, 1, 3]) for (const at of [0, 2, 8]) {
      const list = hours({ [at]: { pop, pty } });
      const score = api.scoreWeather(feels, at < 6 ? pop : 0, list[0].pty, wind, 0);
      const text = comment(feels, list, wind, score);
      assert.ok(!text.includes('\n') && text.length <= 20, text);
      if (score < 70) assert.notEqual(text, '달리기 좋은 날씨예요', `체감 ${feels} 바람 ${wind} 확률 ${pop}`);
      if (score >= 70) assert.doesNotMatch(text, /쉬세요/, `체감 ${feels} 점수 ${score}`);
    }
  }
});
