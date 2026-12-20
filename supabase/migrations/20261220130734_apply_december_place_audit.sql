-- 운영자가 승인한 주소·좌표 정정과 동절기 통제 공지를 반영한다.
begin;

create temporary table place_audit_decisions (
  place_id uuid primary key,
  expected_address text,
  address text,
  expected_location public.geography(Point,4326),
  location public.geography(Point,4326),
  expected_description text,
  description text,
  source_type text not null,
  signal text not null,
  source_url text,
  action_type text not null,
  reason text not null
) on commit drop;

insert into place_audit_decisions values
  ('d1868188-15f9-459a-9de8-6583b6ccb5cc',
   '경기 평택시 동막길 27', '경기 평택시 동막길 6',
   '0101000020E61000003B44F846D9C55F400DA7E652B0894240',
   'SRID=4326;POINT(127.0904579 37.0740851)', null, null,
   'official_website', 'moved', 'https://m.blog.naver.com/impt_tour/224482927340',
   'update_identity', '12월 5일 이전 개점 공지와 양쪽 지도의 새 주소, 네이버 장소 핀을 대조함'),
  ('6b927911-6a58-4941-949a-84c94a104da2',
   '강원 고성군 토성면 미시령옛길 383', null, null, null,
   '인제 용대리에서 고성, 속초로 넘어가는 미시령 옛길의 정상이에요. 2024년 5월 차량 통행 제한이 해제돼 다시 달릴 수 있고 정상에서 속초 시내와 동해가 내려다보여요.',
   E'동절기 통제 안내\n2026년 12월 8일 오전 10시부터 미시령 옛길의 고성 방면(정상~델피노 삼거리 6.6km)은 차량·보행자 통행이 전면 통제돼요. 인제 방면(도적폭포 입구~정상 2.3km)도 차량 통행이 제한돼요. 별도 해제 공지까지 미시령터널로 우회해 주세요. (고성군·인제군 공고)',
   'official_website', 'unknown',
   'https://www.gwgs.go.kr/prog/saeolGosi/GOSI/kor/sub04_030401/view.do?notAncmtMgtNo=34604',
   'update_details', '고성군 공고 제2026-1370호와 인제군 도로 통제 공고(articleSeq=256573)를 장소 상세 설명에 반영함'),
  ('5f934530-655f-4bf3-a98f-e732851d57ae',
   '강원 홍천군 홍천읍 높은터로 235', '강원 홍천군 홍천읍 높은터로 233', null, null, null, null,
   'map_provider', 'identity_changed', 'https://m.place.naver.com/accommodation/1210269023/home?businessCategory=camping',
   'update_details', '카카오맵·네이버 지도와 방문 후기로 도로명주소를 233으로 정정함');

do $$
begin
  perform 1
  from public.places p
  join place_audit_decisions d on d.place_id = p.id
  for update of p;

  if exists (
    select 1 from public.places p
    join place_audit_decisions d on d.place_id = p.id
    where p.deleted_at is null and (
      (p.address is distinct from d.expected_address
        and (d.address is null or p.address is distinct from d.address))
      or (d.location is not null
        and p.location is distinct from d.expected_location
        and p.location is distinct from d.location)
      or (d.description is not null
        and p.description is distinct from d.expected_description
        and p.description is distinct from d.description)
    )
  ) then
    raise exception '장소 주소·좌표 또는 안내가 검증 이후 바뀌었습니다. 현재 정보를 다시 대조하세요.';
  end if;
end
$$;

create temporary table place_audit_before on commit drop as
select p.id, jsonb_build_object(
  'address', p.address,
  'location', p.location,
  'description', p.description
) as state
from public.places p
join place_audit_decisions d on d.place_id = p.id
where p.deleted_at is null
  and (
    (d.description is not null and p.description is distinct from d.description)
    or (d.address is not null and p.address is distinct from d.address)
    or (d.location is not null and p.location is distinct from d.location)
  );

update public.places p
set address = coalesce(d.address, p.address),
    location = coalesce(d.location, p.location),
    description = coalesce(d.description, p.description)
from place_audit_decisions d
join place_audit_before b on b.id = d.place_id
where p.id = d.place_id;

with evidence as (
  insert into public.place_curation_evidence (
    place_id, source_type, signal, strength, source_name, source_url, source_reference,
    observed_at, details, recorded_by
  )
  select d.place_id, d.source_type, d.signal, 'strong', '2026-12-20 장소 감사와 운영자 결정',
    d.source_url, 'december-2026-place-audit', '2026-12-20T22:00:00+09:00',
    jsonb_build_object('summary', d.reason), 'operator-review'
  from place_audit_decisions d
  join place_audit_before b on b.id = d.place_id
  returning id, place_id
)
insert into public.place_curation_actions (
  place_id, evidence_id, action_type, reason, previous_state, new_state, acted_by
)
select p.id, e.id, d.action_type, d.reason, b.state,
  jsonb_build_object(
    'address', p.address,
    'location', p.location,
    'description', p.description
  ), 'operator-review'
from evidence e
join place_audit_decisions d on d.place_id = e.place_id
join place_audit_before b on b.id = e.place_id
join public.places p on p.id = e.place_id;

commit;
