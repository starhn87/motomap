-- 라이더가 들를 만한 곳이 아닌 일반 추천 장소 12곳을 추천한 사람에게 알리고 지도에서 숨긴다(COMMUNITY-014).
-- 추천 행은 지우지 않고 보관 테이블로 옮긴다. 집계 트리거가 share_count를 0으로 만들어 모든 앱 버전에서 사라진다.
-- 되돌리기: 보관 행을 general_place_shares에 다시 넣고 보관 테이블에서 지운다.
begin;

create table private.hidden_general_place_shares (
  general_place_id uuid not null references public.general_places(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null,
  hidden_at timestamptz not null default now(),
  primary key (general_place_id, user_id)
);
alter table private.hidden_general_place_shares enable row level security;
revoke all on table private.hidden_general_place_shares from public, anon, authenticated;
grant all on table private.hidden_general_place_shares to service_role;

do $$
declare
  targets constant uuid[] := array[
    'a3d1a23e-63e6-49aa-a91d-aec7e6b7be8c', -- 검단산
    'af7ee9e1-b34e-4a0b-ac23-9c60d59c6a6f', -- 조안초등학교
    '921738cc-d81d-4824-816a-63520cbd1cd5', -- 부용초등학교
    '16c9a317-2ff6-4a41-a316-cf31e3131f06', -- 썸드라이브 인호텔
    '7888ee5d-1f0d-46b2-8e2b-95cc2c477a5c', -- 양지헤어
    'dc0fafc9-931c-4421-8aeb-9f277a5f1c56', -- 부천역 1호선
    '15b0f516-5719-4611-9381-34af148eeb0d', -- 서울아산병원
    'aabb6b6e-845b-4c0d-92d6-ad46a2041a3e', -- 시청역
    '6eaee2e0-c225-4325-891c-cabc54796990', -- 제주도
    '604b1657-7cb9-4284-8a3a-94ea442c33c5', -- 메트로디오빌오피스텔
    'ca63757a-9816-472b-9016-2f6850e61286', -- 구진봉
    '78bde8db-a14c-498a-b42a-9d7258a50c65'  -- 고산수자인디에스티지아트포레아파트
  ];
  notice_title constant text := '추천하신 장소를 지도에서 숨겼어요';
  recipient record;
  notice_body text;
  messages jsonb;
begin
  -- 그사이 등록 장소로 승격된 곳은 건드리지 않는다.
  insert into private.hidden_general_place_shares (general_place_id, user_id, created_at)
  select s.general_place_id, s.user_id, s.created_at
  from public.general_place_shares s
  join public.general_places gp on gp.id = s.general_place_id
  where s.general_place_id = any(targets) and gp.promoted_place_id is null;

  delete from public.general_place_shares s
  using private.hidden_general_place_shares h
  where s.general_place_id = h.general_place_id and s.user_id = h.user_id;

  -- 한 사람이 여러 곳을 추천했으면 알림 하나로 묶는다.
  for recipient in
    select h.user_id,
      string_agg('''' || p.label || '''', ', ' order by p.label) as places,
      (array_agg(p.label order by p.label desc))[1] as last_label
    from private.hidden_general_place_shares h
    join lateral (
      select regexp_replace(gp.name, '\s*\([0-9.]+m\)$', '') as label
      from public.general_places gp where gp.id = h.general_place_id
    ) p on true
    group by h.user_id
  loop
    notice_body := recipient.places ||
      case when (ascii(right(recipient.last_label, 1)) - 44032) % 28 > 0 then '은' else '는' end ||
      ' 라이더가 들를 만한 곳으로 보기 어려웠어요. 맛집, 카페, 명소를 추천해 주세요!';

    insert into public.notifications (user_id, type, title, body, data)
    values (recipient.user_id, 'notice', notice_title, notice_body, null);

    select jsonb_agg(jsonb_build_object(
      'to', t.token, 'title', notice_title, 'body', notice_body,
      'sound', 'default', 'data', jsonb_build_object('type', 'notice')))
    into messages
    from public.push_tokens t where t.user_id = recipient.user_id;

    if messages is not null then
      perform net.http_post(
        url := 'https://exp.host/--/api/v2/push/send',
        body := messages,
        headers := '{"Content-Type": "application/json"}'::jsonb
      );
    end if;
  end loop;
end $$;

commit;
