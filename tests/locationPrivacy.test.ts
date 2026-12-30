import assert from 'node:assert/strict';
import test from 'node:test';
import { createStore } from 'zustand/vanilla';
import { readFileSync } from 'node:fs';
import { loadModule } from './helpers/loadModule';
import type * as Privacy from '../stores/useLocationPrivacyStore';
import type * as Contract from '../lib/locationPrivacy';

const version = '2026-10-11-location-v2';
const active = { status: 'active', version, historyAllowed: true, historyCount: 3, providers: ['naver','kakao'] };
const noticePolicy = loadModule<typeof Contract>('lib/locationPrivacy.ts', {
  'expo-crypto': {}, '@/lib/authStorage': {authStorage:{}}, '@/lib/supabase': {supabase:{}},
});
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve=done; });
  return { promise, resolve };
}
function fixture(options: { stop?: () => Promise<void>; rpc?: (action: string) => Promise<unknown>; record?: () => Promise<unknown>; storageFailure?: 'read' | 'write'; guiding?: boolean; notice?: () => Promise<void> } = {}) {
  let actor: string | null = 'A';
  let authStatus: string | undefined;
  const calls: { action: string; expectedActor: string | null; payload: unknown }[]=[];
  const positions: unknown[]=[];
  const toasts: {title: string; message: string}[]=[];
  const guideNotices: string[]=[];
  let stopped=0;
  let intent: 'pause' | 'withdraw' | 'withdraw_history' | null=null;
  const module=loadModule<typeof Privacy>('stores/useLocationPrivacyStore.ts', {
    zustand: { create: createStore },
    'expo-crypto': { randomUUID: () => 'event-id' },
    '@/lib/locationPrivacy': {
      LOCATION_CONSENT_VERSION: version, deviceLocationSecret: async () => 'a'.repeat(64),
      loadLocationStopIntent: async () => { if(options.storageFailure==='read') throw new Error('locked'); return intent; },
      saveLocationStopIntent: async (_actor: string | null,value: typeof intent) => {
        if(options.storageFailure==='write') throw new Error('locked');
        if (value===null) intent=null;
        else if (intent!=='withdraw' && !(intent==='withdraw_history' && value==='pause')) intent=value;
      },
      parseLocationPrivacy: (value: unknown) => value,
      setLocationHistoryEnabled: async (enabled: boolean,expectedActor: string) => {
        assert.equal(expectedActor,actor);
        calls.push({action:'history_setting',expectedActor,payload:{enabled}});
        return options.rpc ? options.rpc('history_setting') : {...active,historyAllowed:enabled};
      },
      privacyObject: (value: unknown) => value,
      PURPOSE_LABELS: noticePolicy.PURPOSE_LABELS, RECIPIENT_LABELS: noticePolicy.RECIPIENT_LABELS,
      requiresLocationProvisionNotice: noticePolicy.requiresLocationProvisionNotice,
      locationPrivacyRpc: async (action: string, _secret: string, payload: unknown, expectedActor: string | null) => {
        assert.equal(expectedActor,actor);
        calls.push({ action,expectedActor,payload });
        if(action==='record') return options.record ? options.record() : {id:'event-id',createdAt:'2026-10-11T00:00:00Z'};
        return options.rpc ? options.rpc(action) : (action==='pause' || action==='withdraw' ? { ...active,status:'paused' } : active);
      },
    },
    '@/stores/useMapStore': { useMapStore: { setState: (value: unknown) => positions.push(value) } },
    '@/lib/guideSession': { useGuideSession: { getState: () => ({ goal: options.guiding ? {} : null,clear() {} }) } },
    '@/modules/kakao-navi': { __esModule: true, supportsKakaoNaviFeature: () => true,
      default: { stopLocationUse: async () => { stopped++; await options.stop?.(); },
        showGuideNotice: async (message: string) => { guideNotices.push(message); await options.notice?.(); } } },
    '@/lib/toast': { toast: { info(title: string,message: string) { toasts.push({title,message}); } } },
    '@/lib/queryClient': {queryClient:{clear() {}}},
    '@/stores/useAuthStore': { useAuthStore: { getState: () => ({ status: authStatus ?? (actor ? 'signed_in' : 'signed_out'),session: actor ? {user:{id:actor}} : null }) } },
  });
  const store=module.useLocationPrivacyStore;
  store.setState({ ...active,actor:'A',secret:'a'.repeat(64),ready:true,browsing:true } as never);
  return { ...module,store,calls,positions,toasts,guideNotices,stopped: () => stopped,actor: (next: string | null) => { actor=next; },
    authStatus: (next: string) => { authStatus=next; }, intent: (next: typeof intent) => { intent=next; } };
}

test('기존 서비스 요청은 반복 통지 없이 동의 검사와 확인자료 기록을 유지한다',async()=>{
  const pairs: [Contract.LocationPurpose,Contract.LocationRecipient][] = [
    ['map','naver'],['search','kakao'],['address','kakao'],['weather','kakao'],
    ['weather','kma'],['weather','airkorea'],['gas','opinet'],['route','kakao'],
    ['navigation','kakao'],['ai','anthropic'],['map','device'],['arrival','motomap'],
  ];
  for(const guiding of [false,true]) {
    const f=fixture({guiding});
    f.store.setState({providers:['naver','kakao','kma','airkorea','opinet','anthropic']});
    for(const [purpose,recipient] of pairs) {
      assert.equal(await f.withLocationUse(purpose,recipient,async()=>7),7);
      assert.equal(noticePolicy.requiresLocationProvisionNotice(purpose,recipient),false);
    }
    assert.equal(f.toasts.length,0); assert.equal(f.guideNotices.length,0);
    assert.equal(f.calls.filter(c=>c.action==='record').length,pairs.length);
    assert.equal(f.calls.filter(c=>c.action==='complete').length,pairs.length);
  }
});
test('미분류 외부 전달은 자동 통지 생략하지 않고 공급자·목적·서버 시각을 알린다',async()=>{
  for(const guiding of [false,true]) {
    const f=fixture({guiding});
    assert.equal(await f.withLocationUse('ai','kakao',async()=>1),1);
    assert.equal(noticePolicy.requiresLocationProvisionNotice('ai','kakao'),true);
    const message=guiding ? f.guideNotices[0] : f.toasts[0].message;
    assert.match(message,/카카오 \| AI 추천/);
    assert.ok(message.includes(new Date('2026-10-11T00:00:00Z').toLocaleString('ko-KR')));
    assert.equal(f.toasts.length,guiding ? 0 : 1);
    assert.equal(f.guideNotices.length,guiding ? 1 : 0);
    assert.deepEqual(f.calls.map(c=>c.action),['record','complete']);
  }
  assert.equal(noticePolicy.requiresLocationProvisionNotice('new-purpose' as Contract.LocationPurpose,'kakao'),true);
});
test('통지 생략은 동의 거절·기록 실패·API 실패를 우회하지 않는다',async()=>{
  for(const setup of ['provider','paused','record'] as const) {
    const f=fixture({record:async()=>{throw new Error('offline');}}); let worked=0;
    f.store.setState({providers:['kma']});
    if(setup==='provider') f.store.setState({providers:[]});
    if(setup==='paused') f.store.setState({status:'paused'});
    await assert.rejects(f.withLocationUse('weather','kma',async()=>{worked++;}));
    assert.equal(worked,0); assert.equal(f.toasts.length,0);
    assert.equal(f.calls.length,setup==='record' ? 1 : 0);
  }
  const f=fixture();
  await assert.rejects(f.withLocationUse('search','kakao',async()=>{throw new Error('network');}));
  assert.equal(f.toasts.length,0);
  assert.deepEqual(JSON.parse(JSON.stringify(f.calls[1].payload)),{id:'event-id',outcome:'failed'});
});
test('미분류 안내 중 위치 이용이 중지되면 외부 작업을 실행하지 않는다',async()=>{
  const pending=deferred<void>(); const f=fixture({guiding:true,notice:()=>pending.promise}); let worked=0;
  const request=f.withLocationUse('ai','kakao',async()=>{worked++;});
  await new Promise(done=>setImmediate(done));
  f.store.setState({status:'paused',revision:f.store.getState().revision+1});
  pending.resolve(); await assert.rejects(request);
  assert.equal(worked,0);
  assert.deepEqual(JSON.parse(JSON.stringify(f.calls[1].payload)),{id:'event-id',outcome:'failed'});
});

test('미동의·중지·철회 상태에서는 위치 기능과 API 작업을 시작하지 않는다', async () => {
  const f=fixture(); let worked=0;
  for (const status of ['unknown','paused','withdrawn'] as const) {
    f.store.setState({ status });
    await assert.rejects(f.withLocationUse('search','kakao',async () => { worked++; }));
  }
  assert.equal(worked,0); assert.equal(f.calls.length,0);
});
test('공급자 미선택·계정 불일치도 요청 전에 차단한다', async () => {
  const f=fixture();
  f.store.setState({providers:['naver']});
  await assert.rejects(f.withLocationUse('search','kakao',async () => 1));
  f.actor('B'); assert.equal(f.locationUseAllowed(),false); assert.equal(f.calls.length,0);
});
test('확인자료는 좌표 대신 목적·공급자·결과만 전달한다', async () => {
  const f=fixture();
  assert.equal(await f.withCoordinateUse({latitude:37,longitude:127},'search','kakao',async () => 7),7);
  assert.deepEqual(f.calls.map(c=>c.action),['record','complete']);
  assert.deepEqual(JSON.parse(JSON.stringify(f.calls[0].payload)),{ id:'event-id',purpose:'search',recipient:'kakao' });
  assert.deepEqual(JSON.parse(JSON.stringify(f.calls[1].payload)),{ id:'event-id',outcome:'completed' });
});
test('철회·중지는 서버 대기 전 닫고 늦은 위치 응답은 반환하지 않는다', async () => {
  const work=deferred<number>(); const f=fixture();
  const request=f.withLocationUse('search','kakao',() => work.promise);
  await new Promise(done=>setImmediate(done));
  const paused=f.store.getState().change('pause');
  assert.equal(f.locationUseAllowed(),false);
  work.resolve(1);
  await assert.rejects(request); await paused;
  assert.ok(f.positions.length); assert.equal(f.stopped(),1);
});
test('결과 확인자료 저장 대기 중 중지해도 늦은 GPS를 호출자에게 반환하지 않는다', async () => {
  const complete=deferred<typeof active>();
  const f=fixture({rpc:async action=>action==='complete' ? complete.promise : active});
  const request=f.withLocationUse('search','kakao',async()=>1);
  await new Promise(done=>setImmediate(done));
  f.store.setState({status:'paused',revision:f.store.getState().revision+1});
  complete.resolve(active); await assert.rejects(request);
});
test('네이티브 중지 대기 중 계정이 바뀌면 새 계정 삭제 RPC를 호출하지 않는다', async () => {
  const stop=deferred<void>(); const f=fixture({stop:()=>stop.promise});
  const request=f.store.getState().change('withdraw');
  await new Promise(done=>setImmediate(done));
  f.actor('B'); f.store.setState({actor:'B'});
  stop.resolve(); await assert.rejects(request);
  assert.equal(f.calls.length,0);
});
test('늦은 재시작 응답은 이후 중지 상태를 active로 덮지 않는다', async () => {
  const resume=deferred<typeof active>();
  const f=fixture({rpc:async action=>action==='resume' ? resume.promise : {...active,status:'paused'}});
  const first=f.store.getState().change('resume');
  await new Promise(done=>setImmediate(done));
  const second=f.store.getState().change('pause');
  assert.equal(f.locationUseAllowed(),false);
  resume.resolve(active); await first; await second;
  assert.equal(f.store.getState().status,'paused');
  assert.deepEqual(f.calls.map(c=>c.action),['resume','pause']);
});
test('설정 조회·네이티브 중지 실패는 동의 완료로 간주하지 않는다', async () => {
  const f=fixture({stop:async()=>{throw new Error('native');}});
  await f.store.getState().load('A');
  assert.equal(f.locationUseAllowed(),false); assert.ok(f.store.getState().error);
});
test('중지 서버 요청 실패 후 cold-load도 명시적 재시작 전에는 닫힌다', async () => {
  const f=fixture({rpc:async action=>{if(action==='pause') throw new Error('offline'); return active;}});
  await assert.rejects(f.store.getState().change('pause'));
  await f.store.getState().load('A');
  assert.equal(f.locationUseAllowed(),false);
  await f.store.getState().change('resume');
  assert.equal(f.locationUseAllowed(),true);
});
test('방문 보유만 철회할 때 지도·길안내의 native 중지는 호출하지 않는다', async () => {
  const f=fixture({rpc:async()=>({...active,historyAllowed:false,historyCount:0})});
  await f.store.getState().change('withdraw_history');
  assert.equal(f.stopped(),0); assert.equal(f.locationUseAllowed(),true);
  assert.equal(f.store.getState().historyAllowed,false);
});

test('보안 저장소 조회·쓰기 실패와 무관하게 native 중지를 먼저 시도한다', async () => {
  for(const storageFailure of ['read','write'] as const) {
    for(const action of ['pause','withdraw','consent'] as const) {
      const f=fixture({storageFailure});
      await assert.rejects(action==='consent' ? f.store.getState().consent(true,true,false,[]) : f.store.getState().change(action));
      assert.equal(f.stopped(),1); assert.equal(f.locationUseAllowed(),false); assert.equal(f.calls.length,0);
    }
  }
});
test('미완료 방문 철회는 중지·재시작·개별 삭제로 소실되지 않는다', async () => {
  let failing=true; let server={...active};
  const f=fixture({rpc:async action=>{
    if(action==='withdraw_history') {
      if(failing) throw new Error('offline');
      server={...server,historyAllowed:false,historyCount:0};
    }
    if(action==='pause') server={...server,status:'paused'};
    if(action==='resume') server={...server,status:'active'};
    return server;
  }});
  await assert.rejects(f.store.getState().change('withdraw_history'));
  await f.store.getState().load('A');
  for (const action of ['pause','resume','delete_ride'] as const) {
    await assert.rejects(f.store.getState().change(action,'record-id'));
    await f.store.getState().load('A');
    assert.equal(f.locationUseAllowed(),false);
    assert.equal(f.store.getState().historyAllowed,false);
  }
  failing=false;
  await f.store.getState().change('resume');
  assert.equal(f.locationUseAllowed(),true);
  assert.equal(f.store.getState().historyAllowed,false);
  assert.equal(f.store.getState().historyCount,0);
});
test('기기 비밀값은 동시 요청에서도 보안 저장소에 한 번 생성한다', async () => {
  let saved: string | null=null; let generated=0;
  const module=loadModule<typeof Contract>('lib/locationPrivacy.ts', {
    'expo-crypto': {getRandomBytesAsync:async()=>{generated++; return new Uint8Array(32).fill(42);}},
    '@/lib/authStorage': {authStorage:{getItem:async()=>saved,setItem:async(_key:string,value:string)=>{saved=value;}}},
    '@/lib/supabase': {supabase:{}},
  });
  const [a,b]=await Promise.all([module.deviceLocationSecret(),module.deviceLocationSecret()]);
  assert.equal(a,b); assert.match(a,/^[a-f0-9]{64}$/); assert.equal(generated,1); assert.equal(a,saved);
});
test('서버 요청은 시작 당시 계정을 CAS 인자로 고정한다', async () => {
  let args: unknown;
  const module=loadModule<typeof Contract>('lib/locationPrivacy.ts', {
    'expo-crypto': {}, '@/lib/authStorage': {authStorage:{}},
    '@/lib/supabase': {supabase:{rpc: (_name: string,value:unknown) => { args=value; return {abortSignal:async()=>({data:{},error:null})};}}},
  },{AbortController});
  await module.locationPrivacyRpc('withdraw','private-token',{},'A');
  assert.deepEqual(JSON.parse(JSON.stringify(args)),{p_action:'withdraw',p_secret:'private-token',p_payload:{expectedActor:'A',clientCapabilities:['tmap']}});
});
test('토큰 갱신을 기다리느라 요청이 나가지 못해도 8초에 끝내고, 늦게라도 보내지 않게 중단 신호를 남긴다', async () => {
  let expire=()=>{}; let delay=0; let signal: AbortSignal | undefined;
  const module=loadModule<typeof Contract>('lib/locationPrivacy.ts', {
    'expo-crypto': {}, '@/lib/authStorage': {authStorage:{}},
    '@/lib/supabase': {supabase:{rpc:()=>({abortSignal:(value:AbortSignal)=>{signal=value; return new Promise(()=>{});}})}},
  },{AbortController,setTimeout:(run:()=>void,ms:number)=>{expire=run; delay=ms; return 1;},clearTimeout:()=>{}});
  const request=module.locationPrivacyRpc('record','private-token',{},'A');
  assert.equal(delay,8000); assert.equal(signal?.aborted,false);
  expire();
  await assert.rejects(request);
  assert.equal(signal?.aborted,true);
});
test('위치 관리 화면 전체를 마스킹한다', () => {
  const panel=readFileSync(new URL('../components/LocationPrivacyPanel.tsx',import.meta.url),'utf8');
  assert.match(panel,/<PostHogMaskView/); assert.match(panel,/<\/PostHogMaskView>/);
  assert.doesNotMatch(panel,/intro/);
});
test('위치정보 관리와 하위 화면의 제목은 스택 헤더에만 두고 뒤로 가기로 돌아온다', () => {
  const root = readFileSync(new URL('../components/ActiveRootLayout.tsx', import.meta.url), 'utf8');
  const panel = readFileSync(new URL('../components/LocationPrivacyPanel.tsx', import.meta.url), 'utf8');
  for (const [path, title] of [['location-privacy', '위치정보 관리'],
    ['location-privacy/consent', '동의 범위 변경'], ['location-privacy/records', '내 기록 열람 및 삭제']]) {
    assert.ok(root.includes(`name="${path}" options={{ title: '${title}' }}`));
  }
  for (const path of ['consent', 'records']) {
    assert.ok(panel.includes(`router.navigate('/location-privacy/${path}'`));
  }
  assert.doesNotMatch(panel, /styles\.title|위치정보 관리로 돌아가기/);
  const records = readFileSync(new URL('../app/location-privacy/records.tsx', import.meta.url), 'utf8');
  assert.match(records, /<LocationPrivacyPanel[^>]*view="records"/);
  const consent = readFileSync(new URL('../app/location-privacy/consent.tsx', import.meta.url), 'utf8');
  assert.match(consent, /navigation\.isFocused\(\) && navigation\.canGoBack\(\)\) navigation\.goBack\(\)/);
});
test('기록 저장 스위치는 기존 자료·공급자·길안내를 건드리지 않는다', async()=>{
  const f=fixture();
  await f.store.getState().setHistoryAllowed(false);
  assert.equal(f.store.getState().historyAllowed,false);
  assert.equal(f.store.getState().historyCount,3);
  assert.deepEqual(f.store.getState().providers,active.providers);
  await f.store.getState().setHistoryAllowed(true);
  assert.equal(f.store.getState().historyAllowed,true);
  assert.equal(f.stopped(),0); assert.equal(f.positions.length,0);
  assert.deepEqual(f.calls.map(c=>c.action),['history_setting','history_setting']);
});
test('기록 설정 실패는 기록 저장을 닫고 재실행에서도 자동 재개하지 않는다', async()=>{
  const f=fixture({rpc:async action=>{if(action==='history_setting') throw new Error('offline'); return active;}});
  await assert.rejects(f.store.getState().setHistoryAllowed(false));
  assert.equal(f.store.getState().status,'paused'); assert.equal(f.stopped(),1);
  await f.store.getState().load('A');
  assert.equal(f.store.getState().status,'paused'); assert.equal(f.store.getState().historyAllowed,false);
});
test('늦은 기록 설정 응답은 이후 위치 중지를 active로 되돌리지 않는다', async()=>{
  const pending=deferred<unknown>();
  const f=fixture({rpc:async action=>action==='history_setting' ? pending.promise : {...active,status:'paused'}});
  const setting=f.store.getState().setHistoryAllowed(false);
  await new Promise(done=>setTimeout(done,0));
  const pause=f.store.getState().change('pause');
  pending.resolve({...active,historyAllowed:false});
  await Promise.all([setting,pause]);
  assert.equal(f.store.getState().status,'paused'); assert.equal(f.locationUseAllowed(),false);
});
test('같은 계정의 토큰 갱신·약관 완료는 위치 상태를 재초기화하지 않는다',()=>{
  const root=readFileSync(new URL('../components/ActiveRootLayout.tsx',import.meta.url),'utf8');
  const body=root.match(/useEffect\(\(\) => \{([\s\S]*?)\},\[actor,authStatus\]\)/)?.[1];
  assert.ok(body);
  const execute=new Function('authStatus','actor','privacyScope','useLocationPrivacyStore',body);
  const scope={current:undefined as string | null | undefined}; const calls: unknown[]=[];
  const store={getState:()=>({load:(actor:unknown)=>{calls.push(actor); return Promise.resolve();},
    restore:(actor:unknown)=>{calls.push(actor); return Promise.resolve();}})};
  execute('restoring',null,scope,store); assert.equal(calls.length,0);
  execute('needs_consent','A',scope,store);
  execute('restoring','A',scope,store); execute('signed_in','A',scope,store);
  assert.deepEqual(calls,['A']);
  execute('signed_out',null,scope,store); assert.deepEqual(calls,['A',null]);
});
test('현재 동의의 일시 중지는 설정 화면을 유지하되 미동의·철회·구버전·조회 실패는 우회하지 않는다',()=>{
  const root=readFileSync(new URL('../components/ActiveRootLayout.tsx',import.meta.url),'utf8');
  const expression=root.match(/const privacyConfirmed = ([\s\S]*?);/)?.[1];
  assert.ok(expression);
  const confirmed=new Function('privacyReady','privacyVersion','privacyStatus','LOCATION_CONSENT_VERSION',`return ${expression};`);
  const version='2026-10-11-location-v2';
  assert.equal(confirmed(true,version,'active',version),true);
  assert.equal(confirmed(true,version,'paused',version),true);
  for(const status of ['unknown','withdrawn']) assert.equal(confirmed(true,version,status,version),false);
  for(const value of [null,'old']) assert.equal(confirmed(true,value,'paused',version),false);
  assert.equal(confirmed(false,version,'paused',version),false);
  assert.match(root,/authStatus === 'needs_consent' \|\| \(!privacyBrowsing && !privacyConfirmed\)/);
});
test('기록 삭제 후 재조회는 렌더 시점이 아닌 조회 시작 상태를 기준으로 갱신한다', async () => {
  const panel=readFileSync(new URL('../components/LocationPrivacyPanel.tsx',import.meta.url),'utf8');
  const AsyncFunction=Object.getPrototypeOf(async function() {}).constructor;
  for (const name of ['loadEvents','loadRides']) {
    const body=panel.match(new RegExp(`async function ${name}\\(more = false\\) \\{([\\s\\S]*?)\\n  \\}`))?.[1];
    assert.ok(body);
    const request=new AsyncFunction('more','state','useLocationPrivacyStore','locationPrivacyRpc',
      'events','rides','listFrom','setEvents','setRides','setLoadedEvents','setLoadedRides','useAuthStore',
      body.replace(/listFrom<[^>]+>/g,'listFrom'));
    const rendered={actor:'A',secret:'private',revision:1};
    let current={...rendered,revision:3}; let applied=0; let requested=0;
    let onRequest=() => {};
    const invoke=()=>request(false,rendered,{getState:()=>({...current})},async()=>{requested++; onRequest(); return {};},
      [],[],()=>[],()=>{applied++;},()=>{applied++;},()=>{},()=>{}, {getState:()=>({session:{user:{id:'A'}}})});
    await invoke();
    assert.equal(applied,1,'삭제로 revision이 증가해도 현재 조회 결과는 반영한다');
    onRequest=()=>{current={...current,revision:current.revision+1};};
    await invoke();
    assert.equal(applied,1,'조회 도중 동의 상태가 바뀌면 이전 응답은 버린다');
    current={...current,actor:'B'};
    await invoke();
    assert.equal(requested,2,'이전 계정 렌더에서는 새 계정 자료를 요청하지 않는다');
  }
});
test('native 시작·경로·중지는 main 큐에서 직렬화하고 늦은 콜백도 동의 확인한다', () => {
  const swift=readFileSync(new URL('../modules/kakao-navi/ios/KakaoNaviModule.swift',import.meta.url),'utf8');
  for (const name of ['initialize','setLocationUseAllowed','stopLocationUse','requestBikeRoute','startGuide']) {
    const body=swift.split(`AsyncFunction("${name}")`)[1].split('AsyncFunction(')[0];
    assert.match(body,/\.runOnQueue\(\.main\)/);
  }
  const native=readFileSync(new URL('../modules/kakao-navi/ios/KNNaviPresenter.m',import.meta.url),'utf8');
  assert.match(native,/generation == gLocationGeneration && \[KNSDKBridge isLocationUseAllowed\]/);
  assert.match(native,/navi != gActiveNavi \|\| navi.finished/);
});


test('계정이 확인되면 프로필 복원 중에도 위치 상태를 조회하되 위치 이용은 열지 않는다', async () => {
  const root=readFileSync(new URL('../components/ActiveRootLayout.tsx',import.meta.url),'utf8');
  const body=root.match(/useEffect\(\(\) => \{([\s\S]*?)\},\[actor,authStatus\]\)/)?.[1];
  assert.ok(body);
  const execute=new Function('authStatus','actor','privacyScope','useLocationPrivacyStore',body);
  const f=fixture();
  f.authStatus('restoring');
  const scope={current:undefined as string | null | undefined};
  execute('restoring',null,scope,f.store);
  assert.equal(f.calls.length,0);
  execute('restoring','A',scope,f.store);
  await new Promise<void>(done=>setImmediate(done));
  assert.deepEqual(f.calls.map(c=>c.action),['status']);
  assert.equal(f.store.getState().ready,true);
  assert.equal(f.locationUseAllowed(),false);
  let worked=0;
  await assert.rejects(f.withLocationUse('search','kakao',async()=>{ worked++; }));
  assert.equal(worked,0);
  for (const status of ['needs_consent','needs_onboarding']) {
    f.authStatus(status);
    assert.equal(f.locationUseAllowed(),false);
  }
  f.authStatus('signed_in');
  execute('signed_in','A',scope,f.store);
  assert.equal(f.stopped(),1);
  assert.equal(f.calls.length,1);
  assert.equal(f.locationUseAllowed(),true);
});
// Android가 안내 중 메인 화면만 회수했다 다시 만들면 JS는 그대로이고 화면의 ref만 빈다.
function remount(f: ReturnType<typeof fixture>, actor: string | null, scope: { current: string | null | undefined } = { current: undefined }) {
  const root=readFileSync(new URL('../components/ActiveRootLayout.tsx',import.meta.url),'utf8');
  const body=root.match(/useEffect\(\(\) => \{([\s\S]*?)\},\[actor,authStatus\]\)/)?.[1];
  assert.ok(body);
  new Function('authStatus','actor','privacyScope','useLocationPrivacyStore',body)(actor ? 'signed_in' : 'signed_out',actor,scope,f.store);
  return new Promise<void>(done=>setTimeout(done,5));
}
test('안내 중 화면만 다시 만들어지면 안내를 멈추지 않고 서버 상태만 다시 확인한다', async () => {
  const f=fixture({guiding:true});
  f.store.setState({browsing:false} as never);
  const revision=f.store.getState().revision;
  await remount(f,'A');
  assert.equal(f.stopped(),0);
  assert.deepEqual(f.calls.map(c=>c.action),['status']);
  assert.equal(f.store.getState().ready,true);
  assert.equal(f.store.getState().revision,revision);
  assert.equal(f.locationUseAllowed(),true);
});
test('안내 중 다시 만들어질 때 서버를 확인하지 못해도 이미 확인한 동의로 안내를 잇는다', async () => {
  const f=fixture({guiding:true,rpc:async()=>{ throw new Error('offline'); }});
  await remount(f,'A');
  assert.equal(f.stopped(),0); assert.equal(f.locationUseAllowed(),true);
});
test('화면이 다시 만들어질 때도 계정 변경·로그아웃·중지·철회·저장된 요청이 있으면 안내를 멈춘다', async () => {
  for (const next of ['B',null]) {
    const f=fixture({guiding:true}); f.actor(next);
    await remount(f,next);
    assert.equal(f.stopped(),1,`계정 ${next}`); assert.equal(f.store.getState().actor,next);
  }
  for (const status of ['paused','withdrawn']) {
    const f=fixture({guiding:true}); f.store.setState({status} as never);
    await remount(f,'A');
    assert.equal(f.stopped(),1,`앱 상태 ${status}`);
  }
  for (const change of [{ready:false},{version:'old'},{providers:['naver']},{error:'미확인 요청'}]) {
    const f=fixture({guiding:true}); f.store.setState(change as never);
    await remount(f,'A');
    assert.equal(f.stopped(),1,JSON.stringify(change));
  }
  for (const intent of ['pause','withdraw','withdraw_history'] as const) {
    const f=fixture({guiding:true}); f.intent(intent);
    await remount(f,'A');
    assert.equal(f.stopped(),1,`저장된 요청 ${intent}`); assert.equal(f.locationUseAllowed(),false);
  }
  // 다른 기기에서 철회했거나 카카오 전달 동의를 껐다.
  for (const server of [{...active,status:'withdrawn'},{...active,status:'paused'},{...active,providers:['naver']}]) {
    const f=fixture({guiding:true,rpc:async()=>server});
    await remount(f,'A');
    assert.equal(f.stopped(),1,JSON.stringify(server));
  }
});
test('안내가 없으면 다시 만들어진 화면은 처음처럼 설정을 읽는다', async () => {
  const f=fixture();
  await remount(f,'A');
  assert.equal(f.stopped(),1);
});
test('이어 가던 안내도 그 뒤 계정이 바뀌거나 철회하면 멈춘다', async () => {
  const f=fixture({guiding:true}); const scope={current:undefined as string | null | undefined};
  await remount(f,'A',scope); assert.equal(f.stopped(),0);
  f.actor('B'); await remount(f,'B',scope); assert.equal(f.stopped(),1);
  const g=fixture({guiding:true}); await remount(g,'A');
  await g.store.getState().change('withdraw'); assert.equal(g.stopped(),1); assert.equal(g.locationUseAllowed(),false);
});
test('서버를 확인하는 사이 계정이 바뀌면 이전 계정의 상태를 쓰지 않는다', async () => {
  const pending=deferred<unknown>(); let first=true;
  const f=fixture({guiding:true,rpc:async()=>{ if(first) { first=false; return pending.promise; } return {...active,historyCount:9}; }});
  const scope={current:undefined as string | null | undefined};
  await remount(f,'A',scope);
  f.actor('B'); await remount(f,'B',scope);
  pending.resolve({...active,historyCount:1}); await new Promise<void>(done=>setTimeout(done,5));
  assert.equal(f.stopped(),1); assert.equal(f.store.getState().actor,'B'); assert.equal(f.store.getState().historyCount,9);
});
test('저장된 중지 요청을 읽지 못하면 안내를 이어 가지 않는다', async () => {
  const f=fixture({guiding:true,storageFailure:'read'});
  await remount(f,'A');
  assert.equal(f.stopped(),1); assert.equal(f.locationUseAllowed(),false);
});
test('앱을 새로 켜면 계정과 저장된 요청이 어떻든 전과 같이 멈춘 뒤 한 번 읽는다', async () => {
  // 새로 켠 앱(iOS 포함)은 확인한 상태도 안내도 없다. restore가 load와 같은 호출과 상태를 남겨야 한다.
  for (const actor of ['A',null]) for (const intent of [null,'pause','withdraw'] as const) {
    const run=async (method: 'restore' | 'load') => {
      const f=fixture(); f.actor(actor); f.intent(intent);
      f.store.setState({status:'unknown',version:null,providers:[],historyAllowed:false,historyCount:0,ready:false,browsing:false,secret:'',actor:null,error:null,revision:0} as never);
      if (method==='restore') await remount(f,actor);
      else { await f.store.getState().load(actor); }
      const { status,ready,providers,error,revision,actor:owner }=f.store.getState();
      return { stopped:f.stopped(),calls:f.calls,state:{status,ready,providers,error,revision,owner},allowed:f.locationUseAllowed() };
    };
    const cold=await run('restore');
    // 격리해 불러온 모듈의 객체는 원형이 달라 값으로 비교한다.
    assert.equal(JSON.stringify(cold),JSON.stringify(await run('load')));
    assert.equal(cold.stopped,1); assert.equal(cold.allowed,intent===null);
  }
});
