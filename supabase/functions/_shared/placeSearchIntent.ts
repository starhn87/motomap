export const PLACE_SEARCH_RADIUS_M = 20_000;
export const PLACE_SEARCH_LIMIT = 50;

export const placeSearchSynonyms: Readonly<Record<string, string[]>> = {
  바이크샵: ['바이크샵', '바이크사', '오토바이샵', '정비'],
  오토바이샵: ['오토바이샵', '바이크샵', '바이크사', '정비'],
  오토바이센터: ['오토바이센터', '바이크사', '정비'],
  정비소: ['정비소', '바이크사', '정비'],
  세차장: ['세차장', '세차'],
  바이크주차: ['바이크주차', '오토바이주차', '주차'],
  오토바이주차: ['오토바이주차', '바이크주차', '주차'],
  헬멧보관: ['헬멧보관', '헬멧보관함', '보관함'],
  고급유: ['고급유', '고급휘발유'],
  야간: ['야간', '밤', '심야', '24시간'],
};

const categoryByWord: Readonly<Record<string, string>> = {
  카페: 'cafe', 커피숍: 'cafe', 카페숍: 'cafe',
  맛집: 'restaurant', 음식점: 'restaurant', 식당: 'restaurant',
  주차장: 'parking_lot', 편의점: 'convenience', 약국: 'pharmacy',
  주유소: 'gas_station', 세차장: 'car_wash', 정비소: 'repair_shop',
  캠핑장: 'camping', 용품점: 'gear_shop', 휴게소: 'rest_stop',
};

const areaAliases: Readonly<Record<string, string>> = {
  서울특별시: '서울', 부산광역시: '부산', 대구광역시: '대구', 인천광역시: '인천',
  대전광역시: '대전', 광주광역시: '광주', 울산광역시: '울산', 세종특별자치시: '세종',
  경기도: '경기', 강원도: '강원', 강원특별자치도: '강원', 충청북도: '충북',
  충청남도: '충남', 전라북도: '전북', 전북특별자치도: '전북', 전라남도: '전남',
  경상북도: '경북', 경상남도: '경남', 제주도: '제주', 제주특별자치도: '제주',
};
const standardRegions = new Set(Object.values(areaAliases));

export function compactPlaceSearch(value: string): string {
  return value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

function regionName(word: string): string {
  return areaAliases[word] ?? word;
}

export function placeSearchRegions(address: string): string[] {
  const regions = new Set<string>();
  for (const word of address.trim().split(/\s+/)) {
    if (!/^[가-힣]+(?:\d+가)?$/.test(word) || /[길로]$/.test(word)) break;
    regions.add(regionName(word));
    if (word === '전남광주통합특별시') {
      regions.add('전남');
      regions.add('광주');
    }
    const district = word.replace(/(?:\d+가|[일이삼사오륙칠팔구]가)$/, '');
    if (district.length > 2 && /(?:시|군|구|읍|면|동|리)$/.test(district)) regions.add(district.slice(0, -1));
  }
  return [...regions];
}

const nearbyWords = new Set(['근처', '주변', '가까운', '내주변']);

export function readPlaceSearchIntent(query: string, knownRegions?: ReadonlySet<string>) {
  const input = query.trim().normalize('NFC').split(/\s+/).filter(Boolean);
  const words = [...input];
  while (nearbyWords.has(words[0]) || (words[0] === '내' && words[1] === '주변')) words.shift();
  while (nearbyWords.has(words.at(-1) ?? '')) words.pop();
  const nearby = input.length !== words.length;
  const parkingIndex = words.findIndex((word, i) => word === '주차' && words[i + 1] === '가능한');
  const parking = parkingIndex >= 0 || words.includes('주차가능');
  const filtered = words.filter((word, i) => word !== '주차가능' && (parkingIndex < 0 || (i !== parkingIndex && i !== parkingIndex + 1)));
  const categories = [...new Set(filtered.map(word => categoryByWord[word]).filter(Boolean))];
  const category = categories.length === 1 ? categories[0] : undefined;
  const regions = category || filtered.length > 1
    ? filtered.map(regionName).filter(word => standardRegions.has(word) || knownRegions?.has(word)) : [];
  const keywords = filtered.filter(word => !regions.includes(regionName(word)) && (!category || categoryByWord[word] !== category));
  return { nearby, parking, category, regions: [...new Set(regions)], keywords, providerQuery: words.join(' ') || query.trim() };
}

const categoryModifiers = new Set(['브런치', '베이커리', '디저트', '오션뷰', '야간', '심야', '24시간', '바이크', '라이더']);

export function isLocalPlaceSearch(intent: ReturnType<typeof readPlaceSearchIntent>): boolean {
  return intent.nearby || intent.parking || Boolean(intent.category && !intent.regions.length &&
    intent.keywords.every(word => categoryModifiers.has(word)));
}

const initialLetters = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';

export function hangulInitials(name: string): string {
  return [...name].filter(ch => ch >= '가' && ch <= '힣')
    .map(ch => initialLetters[Math.floor((ch.charCodeAt(0) - 0xac00) / 588)]).join('');
}

const letterReadings = '에이 비 씨 디 이 에프 지 에이치 아이 제이 케이 엘 엠 엔 오 피 큐 알 에스 티 유 브이 더블유 엑스 와이 제트'.split(' ');

export function placeNameForms(name: string) {
  const forms = [compactPlaceSearch(name)];
  if (/^[A-Z]{2,5}$/.test(name)) forms.push([...name].map(letter => letterReadings[letter.charCodeAt(0) - 65]).join(''));
  return forms.filter(Boolean);
}

export function canCorrectPlaceTypo(value: string): boolean {
  return /^[가-힣]{3,20}$/.test(value);
}

export function onePlaceNameEdit(left: string, right: string): boolean {
  if (Math.abs(left.length - right.length) > 1) return false;
  const [shorter, longer] = left.length <= right.length ? [left, right] : [right, left];
  let i = 0;
  while (i < shorter.length && shorter[i] === longer[i]) i++;
  if (shorter.length < longer.length) return shorter.slice(i) === longer.slice(i + 1);
  return shorter.slice(i + 1) === longer.slice(i + 1) ||
    (shorter[i] === longer[i + 1] && shorter[i + 1] === longer[i] && shorter.slice(i + 2) === longer.slice(i + 2));
}
