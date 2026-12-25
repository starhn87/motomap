// 일반 장소의 '라이더에게 추천하기'를 보여 줄지 판정한다(COMMUNITY-013).
// 공급자 분류를 먼저 믿고, 분류가 없을 때만 이름으로 보수적으로 막는다. 판단할 수 없으면 보인다.

export interface RecommendationTarget {
  name: string;
  address?: string;
  /** 카카오 카테고리 그룹 코드 (FD6 음식점, AD5 숙박 등) */
  categoryGroupCode?: string;
  /** 카카오 "여행 > 관광,명소 > 산", 네이버 "숙박>호텔" 형식 */
  categoryName?: string;
}

const PROVINCES = new Set([
  '서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기', '강원', '충북', '충남',
  '전북', '전남', '경북', '경남', '제주', '서울특별시', '부산광역시', '대구광역시', '인천광역시',
  '광주광역시', '대전광역시', '울산광역시', '세종특별자치시', '세종시', '경기도', '강원도', '강원특별자치도',
  '충청북도', '충청남도', '전라북도', '전북특별자치도', '전라남도', '경상북도', '경상남도',
  '제주도', '제주특별자치도',
]);

// 학교·보육·학원·역·은행·중개업소·공공기관·숙박·병원·약국
const BLOCKED_GROUPS = new Set(['SC4', 'PS3', 'AC5', 'SW8', 'BK9', 'AG2', 'PO3', 'AD5', 'HP8', 'PM9']);
const STOP_CATEGORY = /음식점|카페|캠핑|야영|휴게소|전망대|휴양림|고개/;
const BLOCKED_CATEGORY = new RegExp([
  '숙박', '호텔', '모텔', '펜션', '학교', '유치원', '어린이집', '학원', '병원', '의원', '의료', '약국',
  '지하철', '전철', '기차역', '버스정류장', '터미널', '부동산', '주거', '아파트', '오피스텔', '빌라',
  '은행', '공공기관', '행정', '관공서', '서비스,산업', '회사', '기업', '미용', '이발', '네일', '세탁', '지명',
].join('|'));

// 이름 끝이 이런 말이면 건물 이름이 앞에 붙어 있어도 들를 곳이다 ("○○호텔 카페").
const STOP_NAME = /(카페|커피|식당|맛집|국수|분식|베이커리|레스토랑|휴게소|전망대|캠핑장|야영장|시장|공원|수목원)(\s+\S+점)?$/;
const BLOCKED_NAMES = [
  /(아파트|오피스텔|빌라|맨션|연립주택|주상복합)(\s*\S*(동|단지|차))?$/,
  /래미안|힐스테이트|푸르지오|편한세상|롯데캐슬/,
  /(호텔|모텔|여관|여인숙|펜션|게스트하우스|호스텔|리조트|콘도|민박)(\s+\S+)?$/,
  /^호텔/,
  /(초등학교|중학교|고등학교|대학교|유치원|어린이집)(\s+\S*캠퍼스)?$/,
  /(병원|의료원)(\s+\S*(관|센터|병동))?$/,
  /(의원|치과|약국|보건소)$/,
  /\S역(\s*(\d+호선|\S+선))*(\s*\d+번\s*출구)?$/,
  /(정류장|정류소|터미널|환승센터)$/,
  /(시청|구청|군청|도청|주민센터|행정복지센터|면사무소|읍사무소|경찰서|파출소|지구대|소방서|우체국|세무서|법원|은행)$/,
  /^(주식회사|\(주\)|㈜)|(주식회사|\(주\)|㈜)$/,
  /(헤어|헤어샵|미용실|네일|네일샵|이발소|바버샵)(\s+\S+점)?$/,
];

// "제주도", "강원 춘천시", 주소에 그대로 들어 있는 "성수동1가"처럼 행정구역만 가리키는 이름
function isRegion(name: string, address = ''): boolean {
  const addressParts = new Set(address.split(/\s+/));
  return name.split(/\s+/).every(part => PROVINCES.has(part) ||
    (/(시|군|구|읍|면|동|리|가)$/.test(part) && addressParts.has(part)));
}

export function canRecommendToRiders({ name: rawName, address, categoryGroupCode, categoryName }: RecommendationTarget): boolean {
  const name = rawName.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (isRegion(name, address)) return false;
  // 네이버 지도는 봉우리와 고개 이름 뒤에 높이를 붙인다. 넘어가는 길인 고개만 남긴다.
  const peak = /^(.*?)\s*\([\d.,]+\s*m\)$/i.exec(name);
  if (peak) return /(고개|재|령|치)$/.test(peak[1]);

  if (categoryGroupCode === 'FD6' || categoryGroupCode === 'CE7') return true;
  if (categoryName) {
    if (STOP_CATEGORY.test(categoryName)) return true;
    if (/^(산|봉우리|산봉우리)$/.test(categoryName.split('>').pop()!.trim())) return false;
    if (BLOCKED_CATEGORY.test(categoryName)) return false;
  }
  if (categoryGroupCode && BLOCKED_GROUPS.has(categoryGroupCode)) return false;
  if (categoryGroupCode || categoryName) return true;
  return STOP_NAME.test(name) || !BLOCKED_NAMES.some(pattern => pattern.test(name));
}
