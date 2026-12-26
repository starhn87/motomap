import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Script } from 'node:vm';
import { transformSync } from 'esbuild';

type Element = { type: unknown; props: Record<string, any> };
function fixture(options: { needsLegal?: boolean; showProvidersInline?: boolean; guest?: boolean; historyAllowed?: boolean; platform?: 'android' | 'ios'; scheme?: 'light' | 'dark'; savedProviders?: string[]; status?: 'unknown' | 'active' | 'paused' | 'withdrawn'; version?: string; ready?: boolean; consent?:()=>Promise<void>; legal?:()=>Promise<void> } = {}) {
  const states: any[]=[]; let cursor=0; let actor: string | null=options.guest?null:'A'; const calls: string[]=[];
  let consentArgs: unknown[]=[];
  const currentVersion='2026-10-11-location-v2';
  const state={actor,status:options.status??'unknown',version:options.version??(options.savedProviders?currentVersion:null),
    providers:options.savedProviders??[],historyAllowed:options.historyAllowed??false,ready:options.ready??true,
    consent:async(...args:unknown[])=>{
      calls.push('location'); consentArgs=args; await options.consent?.();
      state.status='active'; state.version=currentVersion;
    },
    browse:()=>calls.push('browse'),load:async()=>{}};
  const source=readFileSync(new URL('../components/auth/LegalConsentScreen.tsx',import.meta.url),'utf8');
  const {code}=transformSync(source,{loader:'tsx',format:'cjs',jsx:'automatic'});
  const documents=Object.fromEntries(['terms','privacy','location'].map(type=>[type,{title:type,content:`current-${type}-body`}]));
  const module={exports:{} as {default:(props: Record<string,unknown>)=>Element}};
  const dependencies: Record<string,unknown>={
    '@/components/ui/CloseIcon': { __esModule: true, default: 'CloseIcon' },
    '@/components/ui/GlassButton': { __esModule: true, default: 'GlassButton' },
    '@/components/useColorScheme': { useColorScheme: () => options.scheme ?? 'light' },
    '@/constants/Colors': { __esModule: true, default: { light: { text: '#18181B' }, dark: { text: '#F5F5F2' } } },
    react:{useState(initial:any){const i=cursor++; if(!(i in states)) states[i]=typeof initial==='function'?initial():initial;
      return [states[i],(v:any)=>{states[i]=typeof v==='function'?v(states[i]):v;}];},
      useRef(initial:any){const i=cursor++; if(!(i in states)) states[i]={current:initial}; return states[i];}},
    'react/jsx-runtime':{jsx:(type:unknown,props:unknown)=>({type,props}),jsxs:(type:unknown,props:unknown)=>({type,props})},
    'react-native':{ActivityIndicator:'ActivityIndicator',Modal:'Modal',Platform:{OS:options.platform??'ios'},Pressable:'Pressable',SafeAreaView:'SafeAreaView',ScrollView:'ScrollView',Text:'Text',View:'View',StyleSheet:{create:(v:unknown)=>v}},
    'react-native-safe-area-context':{SafeAreaView:'InsetView'},
    '@/constants/legal':{LEGAL_DOCS:documents},
    '@/lib/legalConsent':{acceptCurrentLegalDocuments:async()=>{calls.push('legal'); await options.legal?.();}},
    '@/lib/locationPrivacy':{LOCATION_CONSENT_VERSION:'2026-10-11-location-v2',LOCATION_PROVIDERS:['kakao','kma','airkorea','opinet','anthropic','tmap'],
      LOCATION_PROVIDER_DETAILS:{kakao:'routes',kma:'weather',airkorea:'air',opinet:'gas',anthropic:'AI',tmap:'주변 장소 검색: 약2km 격자'},
      RECIPIENT_LABELS:{kakao:'카카오',kma:'기상청',airkorea:'한국환경공단',opinet:'한국석유공사',anthropic:'Anthropic',tmap:'TMAP'}},
    '@/stores/useLocationPrivacyStore':{useLocationPrivacyStore:Object.assign(()=>state,{getState:()=>state})},
    '@/stores/useAuthStore':{useAuthStore:{getState:()=>({session:actor?{access_token:`test-token-${actor}`,user:{id:actor}}:null,refreshOnboardingStatus:async()=>{calls.push('refresh');},signOut:async()=>{}})}},
  };
  new Script(code).runInNewContext({module,exports:module.exports,require:(name:string)=>{
    if (name === '@/components/ui/AppText') return dependencies['react-native'];
    if(!(name in dependencies)) throw new Error(`미지정 약관 UI 의존성: ${name}`); return dependencies[name];
  }});
  return {render:()=>{cursor=0;return module.exports.default({needsLegal:options.needsLegal ?? true,showProvidersInline:options.showProvidersInline ?? false});},
    remount:()=>{states.length=0;},calls,consentArgs:()=>JSON.parse(JSON.stringify(consentArgs)),actor:(next:string)=>{actor=next;}};
}
function elements(node:any):Element[]{
  if(Array.isArray(node)) return node.flatMap(elements);
  if(!node || typeof node!=='object' || !node.props) return [];
  return [node,...elements(node.props.children)];
}
function checkAll(f:ReturnType<typeof fixture>){
  elements(f.render()).filter(n=>n.props.accessibilityRole==='checkbox' && n.props.accessibilityLabel !== '방문과 주행 기록 저장 (선택)').forEach(n=>n.props.onPress());
}
function submit(f:ReturnType<typeof fixture>){
  return elements(f.render()).find(n=>n.type==='Pressable' && ['동의하고 시작하기','동의하고 저장'].includes(n.props.accessibilityLabel))!;
}
test('처음에는 미선택 기본 동의만 보이고 공급자 선택은 자세히 보기에 담는다',()=>{
  const f=fixture(); const nodes=elements(f.render());
  assert.equal(nodes.filter(n=>n.props.accessibilityRole==='checkbox').length,4);
  assert.ok(nodes.filter(n=>n.props.accessibilityRole==='checkbox').every(n=>!n.props.accessibilityState.checked));
  assert.equal(submit(f).props.disabled,true);
  const locationOnly=fixture({needsLegal:false});
  assert.equal(elements(locationOnly.render()).filter(n=>n.props.accessibilityRole==='checkbox').length,2);
});
test('설정에서 동의를 저장한 뒤 다시 열면 필수 동의가 체크되어 있다', async () => {
  for (const guest of [false,true]) {
    const f=fixture({needsLegal:false,showProvidersInline:true,guest});
    const agreement=()=>elements(f.render()).find(n=>n.props.accessibilityRole==='checkbox'
      && elements(n).some(c=>c.props.children==='만 14세 이상, 위치 이용과 전달 동의'))!;
    assert.equal(agreement().props.accessibilityState.checked,false);
    agreement().props.onPress();
    submit(f).props.onPress();
    await new Promise(done=>setTimeout(done,0));
    assert.deepEqual(f.calls,['location']);

    f.remount();
    assert.equal(agreement().props.accessibilityState.checked,true);
    assert.equal(submit(f).props.disabled,false);
    agreement().props.onPress();
    assert.equal(agreement().props.accessibilityState.checked,false);
    assert.equal(submit(f).props.disabled,true);
    assert.deepEqual(f.calls,['location']);

    f.remount();
    assert.equal(agreement().props.accessibilityState.checked,true);
  }
});

test('최초 동의와 동의를 다시 확인해야 하는 상태에는 저장된 체크를 적용하지 않는다', () => {
  const options={needsLegal:false,showProvidersInline:true,version:'2026-10-11-location-v2',status:'active' as const};
  for (const overrides of [{showProvidersInline:false}, {status:'unknown'}, {status:'paused'}, {status:'withdrawn'},
    {version:'old'}, {ready:false}] as const) {
    const f=fixture({...options,...overrides});
    assert.equal(elements(f.render()).find(n=>n.props.accessibilityRole==='checkbox')!.props.accessibilityState.checked,false);
    assert.equal(submit(f).props.disabled,true);
    assert.deepEqual(f.calls,[]);
  }
});
test('문서 보기는 동의 버전의 내장 본문이며 닫아도 체크 상태를 유지한다',()=>{
  const f=fixture(); elements(f.render()).find(n=>n.props.accessibilityRole==='checkbox')!.props.onPress();
  for(const type of ['terms','privacy','location']){
    elements(f.render()).find(n=>n.props.accessibilityLabel===`${type} 보기`)!.props.onPress();
    const nodes=elements(f.render()); const modal=nodes.find(n=>n.type==='Modal')!;
    assert.equal(modal.props.visible,true); assert.ok(elements(modal).some(n=>n.props.children===`current-${type}-body`));
    const close = nodes.find(n=>n.props.accessibilityLabel==='약관 문서 닫기')!;
    assert.equal(close.props.accessibilityRole, 'button');
    assert.equal(close.props.children.type, 'CloseIcon');
    assert.equal(close.props.style.width, 44);
    assert.equal(close.props.style.height, 44);
    close.props.onPress();
    assert.equal(elements(f.render()).find(n=>n.type==='Modal')!.props.visible,false);
    assert.equal(elements(f.render()).find(n=>n.props.accessibilityRole==='checkbox')!.props.accessibilityState.checked,true);
  }
});
test('통합 동의는 위치 동의 다음 약관 저장·인증 갱신 순서이며 기록 저장을 임의로 켜지 않는다',async()=>{
  const f=fixture(); checkAll(f); await submit(f).props.onPress();
  await new Promise(done=>setTimeout(done,0));
  assert.deepEqual(f.calls,['location','legal','refresh']);
  assert.deepEqual(f.consentArgs().slice(0,3),[true,true,false]);
});
test('미선택 공급자는 통합 동의에도 전달하지 않는다',async()=>{
  const f=fixture();
  elements(f.render()).find(n=>n.props.accessibilityLabel==='location 보기')!.props.onPress();
  const modal=elements(f.render()).find(n=>n.type==='Modal')!;
  const kakao=elements(modal).find(n=>n.props.accessibilityRole==='checkbox' && elements(n).some(c=>c.props.children==='카카오'))!;
  kakao.props.onPress(); elements(f.render()).find(n=>n.props.accessibilityLabel==='약관 문서 닫기')!.props.onPress();
  checkAll(f); submit(f).props.onPress(); await new Promise(done=>setTimeout(done,0));
  assert.ok(!f.consentArgs()[3].includes('kakao'));
});
test('연속 탭은 한 번만 제출하고 실패 시 체크를 유지해 같은 화면에서 재시도한다',async()=>{
  let resolve!:()=>void; const pending=new Promise<void>(done=>{resolve=done;});
  const f=fixture({consent:()=>pending,legal:async()=>{throw new Error('legal offline');}}); checkAll(f);
  const button=submit(f); button.props.onPress(); button.props.onPress(); assert.deepEqual(f.calls,['location']);
  resolve(); await new Promise(done=>setTimeout(done,0));
  assert.deepEqual(f.calls,['location','legal']); assert.equal(submit(f).props.disabled,false);
  assert.ok(elements(f.render()).some(n=>n.props.accessibilityRole==='alert'));
});
test('동의 도중 계정이 바뀌면 새 계정에 약관을 수락시키지 않는다',async()=>{
  let resolve!:()=>void; const pending=new Promise<void>(done=>{resolve=done;});
  const f=fixture({consent:()=>pending}); checkAll(f); submit(f).props.onPress(); f.actor('B'); resolve();
  await new Promise(done=>setTimeout(done,0)); assert.deepEqual(f.calls,['location']);
});
test('이미 약관을 확인한 이용자는 위치 동의만 저장하고 두 번째 동의 화면을 만들지 않는다',async()=>{
  const f=fixture({needsLegal:false}); checkAll(f); submit(f).props.onPress(); await new Promise(done=>setTimeout(done,0));
  assert.deepEqual(f.calls,['location']);
});

test('동의 문구는 연령·이용·전달 의미를 유지하면서 짧게 표시한다',()=>{
  const f=fixture({needsLegal:false});
  const checkbox=elements(f.render()).find(n=>n.props.accessibilityRole==='checkbox')!;
  assert.ok(elements(checkbox).some(n=>n.props.children==='만 14세 이상, 위치 이용과 전달 동의'));
  const terms=elements(fixture().render()).filter(n=>n.props.accessibilityRole==='checkbox');
  assert.ok(elements(terms[0]).some(n=>n.props.children==='만 14세 이상, 이용약관 동의'));
});

test('저장 중 버튼에는 문구 대신 스피너만 표시하고 크기·접근성·중복 탭 차단을 유지한다',async()=>{
  let resolve!:()=>void; const pending=new Promise<void>(done=>{resolve=done;});
  const f=fixture({consent:()=>pending}); checkAll(f);
  const before=submit(f); const beforeStyle=before.props.style({pressed:false})[0];
  before.props.onPress();
  const during=submit(f);
  assert.equal(during.props.disabled,true);
  assert.equal(during.props.accessibilityState.busy,true);
  assert.deepEqual(during.props.style({pressed:false})[0],beforeStyle);
  assert.equal(elements(during).filter(n=>n.type==='ActivityIndicator').length,1);
  assert.equal(elements(during).filter(n=>n.type==='Text').length,0);
  during.props.onPress(); assert.deepEqual(f.calls,['location']);
  resolve(); await new Promise(done=>setTimeout(done,0));
  assert.equal(submit(f).props.accessibilityState.busy,false);
  assert.ok(elements(submit(f)).some(n=>n.props.children==='동의하고 시작하기'));
});

test('최초 동의에서는 기존 TMAP 선택이 있어도 요약이나 약관 모달에 선택 항목을 보이지 않는다',()=>{
  const f=fixture({savedProviders:['naver','tmap']});
  assert.ok(visibleElements(f.render()).some(n=>Array.isArray(n.props.children)
    && n.props.children.includes('선택한 추가 전달 대상이 없어요.')));
  visibleElements(f.render()).find(n=>n.props.accessibilityLabel==='location 보기')!.props.onPress();
  const modal=visibleElements(f.render()).find(n=>n.type==='Modal')!;
  assert.ok(elements(modal).some(n=>n.props.children==='카카오'));
  assert.ok(!elements(modal).some(n=>n.props.children==='TMAP'));
});

function visibleElements(node:any):Element[]{
  if(Array.isArray(node))return node.flatMap(visibleElements);
  if(!node||typeof node!=='object'||!node.props||(node.type==='Modal'&&!node.props.visible))return [];
  return [node,...visibleElements(node.props.children)];
}
test('Android 최초 위치 동의는 약관 보기 앞까지 누를 수 있고 명시적 선택으로만 시작 버튼을 연다', () => {
  const f=fixture({platform:'android',needsLegal:false,guest:true});
  const label='만 14세 이상, 위치 이용과 전달 동의';
  const getAgreement=()=>visibleElements(f.render()).find(n=>n.props.accessibilityLabel===label)!;
  const agreement=getAgreement();
  const row=visibleElements(f.render()).find(n=>n.type==='View' && Array.isArray(n.props.children)
    && n.props.children.some((child:Element)=>child.props?.accessibilityLabel==='location 보기'))!;
  assert.equal(Object.assign({},...[row.props.style].flat()).gap,0);
  assert.equal(Object.assign({},...[agreement.props.style].flat()).paddingRight,8);
  assert.ok(elements(agreement).slice(1).every(n=>n.props.pointerEvents==='none'));
  assert.equal(submit(f).props.disabled,true);
  agreement.props.onPress();
  assert.equal(getAgreement().props.accessibilityState.checked,true);
  assert.equal(submit(f).props.disabled,false);
  getAgreement().props.onPress();
  assert.equal(getAgreement().props.accessibilityState.checked,false);
  assert.equal(submit(f).props.disabled,true);
  visibleElements(f.render()).find(n=>n.props.accessibilityLabel==='location 보기')!.props.onPress();
  const document=visibleElements(f.render()).find(n=>n.type==='Modal')!;
  assert.equal(document.props.children.type,'InsetView');
  assert.deepEqual(f.calls,[]);
});

test('Android 동의 화면과 약관 보기에서 티맵 선택을 숨기고 저장된 동의는 유지한다', async () => {
  const hasTmap=(nodes:Element[])=>nodes.some(n=>[n.props.children].flat()
    .some(child=>typeof child==='string' && /TMAP|약2km 격자/.test(child)));
  for (const showProvidersInline of [false,true]) {
    const f=fixture({platform:'android',needsLegal:false,showProvidersInline,savedProviders:['naver','kakao','tmap']});
    const nodes=()=>visibleElements(f.render());
    const find=(label:string)=>nodes().find(n=>n.props.accessibilityLabel===label)!;
    assert.equal(hasTmap(nodes()),false);
    if (!showProvidersInline) {
      find('기능별 위치 전달 선택').props.onPress();
      assert.equal(hasTmap(nodes()),false);
      find('기능별 위치 전달 선택').props.onPress();
    }
    find('location 보기').props.onPress();
    assert.equal(hasTmap(nodes()),false);
    find('약관 문서 닫기').props.onPress();
    find('만 14세 이상, 위치 이용과 전달 동의').props.onPress();
    submit(f).props.onPress();
    assert.deepEqual(f.consentArgs()[3],['kakao','tmap']);
  }
});

test('동의 범위 변경에 TMAP을 숨기고 다른 범위 저장 시 기존 TMAP 이용 내역을 보호한다',async()=>{
  for (const existingProviders of [['naver','kakao'], ['naver','kakao','tmap']]) {
    const f=fixture({needsLegal:false,showProvidersInline:true,savedProviders:existingProviders});
    const nodes=visibleElements(f.render());
    assert.ok(!nodes.some(n=>n.props.children==='TMAP'));
    assert.ok(!nodes.some(n=>['위치 전달 범위 변경','모토맵 시작하기'].includes(n.props.children)));
    const provider=nodes.find(n=>n.props.accessibilityRole==='checkbox'&&elements(n).some(c=>c.props.children==='기상청'))!;
    provider.props.onPress();
    nodes.find(n=>n.props.accessibilityRole==='checkbox'&&elements(n).some(c=>c.props.children==='만 14세 이상, 위치 이용과 전달 동의'))!.props.onPress();
    assert.equal(submit(f).props.accessibilityLabel,'동의하고 저장');
    submit(f).props.onPress();await new Promise(done=>setTimeout(done,0));
    assert.deepEqual(f.consentArgs()[3],[...existingProviders.filter(p=>p!=='naver'),'kma']);
  }
  const source=readFileSync(new URL('../app/location-privacy/consent.tsx',import.meta.url),'utf8');
  assert.match(source,/<LegalConsentScreen[^>]*needsLegal=\{false\} showProvidersInline/);
});
test('기존 온보딩은 제공자 목록을 본문에 자동 노출하지 않고 설정 모달에는 중복 선택을 만들지 않는다',()=>{
  const onboard=fixture({needsLegal:false});assert.equal(visibleElements(onboard.render()).filter(n=>n.props.accessibilityRole==='checkbox').length,2);
  const f=fixture({needsLegal:false,showProvidersInline:true});
  visibleElements(f.render()).find(n=>n.props.accessibilityLabel==='location 보기')!.props.onPress();
  const modal=visibleElements(f.render()).find(n=>n.type==='Modal')!;
  assert.equal(elements(modal).filter(n=>n.props.accessibilityRole==='checkbox').length,0);
});


test('최초 동의에서 기록 저장은 별도로 선택하며 필수 동의를 대신하지 않는다', async () => {
  const f=fixture();
  const optional=()=>elements(f.render()).find(n=>n.props.accessibilityLabel==='방문과 주행 기록 저장 (선택)')!;
  assert.equal(optional().props.accessibilityState.checked,false);
  optional().props.onPress(); assert.equal(submit(f).props.disabled,true);
  checkAll(f); await submit(f).props.onPress(); await new Promise(done=>setTimeout(done,0));
  assert.equal(f.consentArgs()[2],true);
});

test('최초 화면에서 문서를 열지 않아도 사용 중인 기능의 위치 전달 범위를 선택할 수 있다', () => {
  const f=fixture();
  elements(f.render()).find(n=>n.props.accessibilityLabel==='기능별 위치 전달 선택')!.props.onPress();
  const nodes=visibleElements(f.render());
  assert.ok(!nodes.some(n=>n.props.children==='TMAP'));
  const kakao=()=>visibleElements(f.render()).find(n=>n.props.accessibilityRole==='checkbox'
    && elements(n).some(c=>c.props.children==='카카오'))!;
  assert.equal(kakao().props.accessibilityState.checked,true);
  kakao().props.onPress();
  assert.equal(kakao().props.accessibilityState.checked,false);
  assert.deepEqual(f.calls,[], '선택만으로 서버에 저장하지 않는다');
});


test('비회원의 최초 동의 화면에는 기록 저장 행이 없고 위치 동의만 저장한다', async () => {
  const f=fixture({needsLegal:false,guest:true});
  const nodes=visibleElements(f.render());
  assert.ok(!nodes.some(n=>n.props.accessibilityLabel==='방문과 주행 기록 저장 (선택)'));
  assert.ok(!nodes.some(n=>n.props.children==='기록 저장은 로그인 후 선택할 수 있어요.'));
  assert.ok(nodes.some(n=>n.props.accessibilityLabel==='기능별 위치 전달 선택'));
  checkAll(f); await submit(f).props.onPress(); await new Promise(done=>setTimeout(done,0));
  assert.equal(f.consentArgs()[2],false);
});

test('위치 전달 범위만 바꿀 때 기존 기록 저장 동의는 유지한다', async () => {
  const f=fixture({needsLegal:false,showProvidersInline:true,historyAllowed:true});
  checkAll(f); await submit(f).props.onPress(); await new Promise(done=>setTimeout(done,0));
  assert.equal(f.consentArgs()[2],true);
});


test('추가 전달 대상을 비워도 기본 지도 이용까지 전달이 없다고 안내하지 않는다', () => {
  const f=fixture();
  elements(f.render()).find(n=>n.props.accessibilityLabel==='기능별 위치 전달 선택')!.props.onPress();
  visibleElements(f.render()).filter(n=>n.props.accessibilityRole==='checkbox' && n.props.accessibilityState.checked).forEach(n=>n.props.onPress());
  assert.ok(visibleElements(f.render()).some(n=>typeof n.props.children==='object' && Array.isArray(n.props.children) && n.props.children.includes('선택한 추가 전달 대상이 없어요.')));
});

test('약관 닫기 버튼은 휴대폰 테마와 상관없이 바탕과 구분되는 색을 쓴다',()=>{
  for (const [platform, scheme, expected] of [
    ['ios','light','dark'],['ios','dark','dark'],['android','light','light'],['android','dark','dark'],
  ] as const) {
    const f=fixture({platform,scheme});
    const close=elements(f.render()).find(n=>n.props.accessibilityLabel==='약관 문서 닫기')!;
    assert.equal(close.props.colorScheme,expected);
    assert.equal(elements(close).find(n=>n.type==='CloseIcon')!.props.color,expected==='dark'?'#F5F5F2':'#18181B');
  }
});
