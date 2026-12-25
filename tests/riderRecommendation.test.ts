import assert from 'node:assert/strict';
import test from 'node:test';
import { canRecommendToRiders } from '../lib/riderRecommendation';

const byName = (name: string, address?: string) => canRecommendToRiders({ name, address });

test('분류가 없을 때 실제로 잘못 추천된 이름은 막고 들를 만한 곳은 남긴다', () => {
  for (const name of ['조안초등학교', '메트로디오빌오피스텔', '고산수자인디에스티지아트포레아파트', '부천역 1호선', '시청역',
    '서울아산병원', '제주도', '썸드라이브 인호텔', '검단산 (658.3m)', '검단산(658.3m)', '구진봉 (335.3m)', '양지헤어']) {
    assert.equal(byName(name), false, name);
  }
  for (const name of ['핏제리아루카네', '금학칼국수', '부전시장', '게으른악어', '홍천은행나무숲', '소금산그랜드밸리 케이블카',
    '엽돈재', '카페이마', '다원', '모두의바이크']) {
    assert.equal(byName(name), true, name);
  }
});

test('붙여 쓴 이름·지점·동 표기도 막고, 비슷한 글자가 들어간 가게는 막지 않는다', () => {
  for (const name of ['썸드라이브인호텔', '신라호텔 서울', '래미안위브 101동', '동대구역', '서울역 1번 출구', '분당서울대학교병원 신관',
    '성남시청', '리안헤어 강남점', '(주)모토', '강원특별자치도']) {
    assert.equal(byName(name), false, name);
  }
  for (const name of ['그랜드호텔 카페', '서울대학교 앞 분식', '역전할머니맥주', '병원앞식당', '정령치 (1172m)', '한계령(1004m)', '우도', '수제비면']) {
    assert.equal(byName(name), true, name);
  }
});

test('주소에 그대로 있는 행정구역 이름은 장소로 보지 않는다', () => {
  assert.equal(byName('성수동1가', '서울 성동구 성수동1가'), false);
  assert.equal(byName('강원 춘천시', '강원 춘천시 남산면'), false);
  assert.equal(byName('카페리', '서울 성동구 성수동1가'), true);
});

test('공급자 분류가 있으면 이름보다 우선한다', () => {
  const place = (name: string, categoryName?: string, categoryGroupCode?: string) =>
    canRecommendToRiders({ name, categoryName, categoryGroupCode });
  assert.equal(place('더휴', '여행 > 숙박 > 호텔', 'AD5'), false);
  assert.equal(place('검단산', '여행 > 관광,명소 > 산', 'AT4'), false);
  assert.equal(place('살롱드모토', '가정,생활 > 미용 > 미용실', ''), false);
  assert.equal(place('트리마제', '부동산 > 주거시설 > 아파트', ''), false);
  assert.equal(place('더휴', undefined, 'AD5'), false);
  assert.equal(place('호텔', '음식점 > 술집', 'FD6'), true);
  assert.equal(place('화본역', '여행 > 관광,명소 > 테마파크', 'AT4'), true);
  assert.equal(place('유명산', '여행 > 숙박 > 캠핑장', 'AD5'), true);
  assert.equal(place('엽돈재', '여행 > 관광,명소 > 고개', 'AT4'), true);
  assert.equal(place('가평휴게소', '교통,수송 > 교통시설 > 고속도로휴게소', ''), true);
  assert.equal(place('부전시장', '가정,생활 > 시장 > 전통시장', ''), true);
  assert.equal(place('검단산 (658.3m)', '여행 > 관광,명소', 'AT4'), false, '높이가 붙은 봉우리는 분류가 넓어도 막는다');
});
