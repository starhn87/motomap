-- 운영자가 종료한 캠핑 카테고리를 공개 카탈로그와 새 제보에서 제외한다.
begin;

lock table public.places in share row exclusive mode;

create temporary table retired_camping_places on commit drop as
select p.id, p.relevance_status, p.operational_status, p.deleted_at, p.next_verification_at
from public.places p
where p.category = 'camping' and p.deleted_at is null
for update;

do $$
begin
  if exists (
    select 1 from retired_camping_places p
    where exists (select 1 from public.favorites f where f.place_id = p.id)
      or exists (select 1 from public.reviews r where r.place_id = p.id)
      or exists (select 1 from public.place_rides r where r.place_id = p.id)
      or exists (select 1 from public.place_rider_fact_votes v where v.place_id = p.id)
      or exists (select 1 from public.place_change_reports r where r.place_id = p.id and r.status = 'pending')
      or exists (select 1 from public.reports r where r.target_type = 'place' and r.target_id = p.id)
      or exists (select 1 from public.riding_guide_stops s where s.place_id = p.id)
      or exists (select 1 from public.riding_guide_submission_stops s where s.place_id = p.id)
      or exists (select 1 from public.general_places g where g.promoted_place_id = p.id)
  ) then
    raise exception '등록 해제할 캠핑장에 연결 기록이 있습니다. 일반 장소 승계 대상을 먼저 확인하세요.';
  end if;
end
$$;

update public.places p
set deleted_at = now(),
    relevance_status = 'excluded',
    next_verification_at = null
from retired_camping_places r
where p.id = r.id;

with evidence as (
  insert into public.place_curation_evidence (
    place_id, source_type, signal, strength, source_name, source_reference, observed_at, recorded_by
  )
  select id, 'manual_review', 'relevance_rejected', 'strong', '등록 캠핑 카테고리 종료',
    'retire-registered-camping-20261220', '2026-12-20T22:00:00+09:00', 'operator-review'
  from retired_camping_places
  returning id, place_id
)
insert into public.place_curation_actions (
  place_id, evidence_id, action_type, reason, previous_state, new_state, acted_by
)
select p.id, e.id, 'soft_hide', '운영자 결정으로 등록 캠핑 카테고리에서 내림',
  to_jsonb(r) - 'id',
  jsonb_build_object(
    'relevance_status', p.relevance_status,
    'operational_status', p.operational_status,
    'deleted_at', p.deleted_at,
    'next_verification_at', p.next_verification_at
  ), 'operator-review'
from evidence e
join retired_camping_places r on r.id = e.place_id
join public.places p on p.id = e.place_id;

-- 구버전 앱의 신규 캠핑 제보와 기존 캠핑 행의 재공개도 차단한다.
alter table public.places
  add constraint places_no_live_camping_check check (category <> 'camping' or deleted_at is not null);

commit;
