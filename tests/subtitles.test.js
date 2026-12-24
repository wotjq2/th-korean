// 영상 자막: 중국어 자막 바꿀 말(1.35.1)과 유튜브 '말 언어' 가늠(1.31.1 — 내 언어 영상에 번역 자막이 뜨면 안 된다).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, same } = require("./lib/load");

test('중국어 자막: 대만 욕·속어를 뜻이 통하는 말로', () => {
  const sub = load().peek('subPrep');
  assert.equal(sub('幹你娘', 'zh-TW'), '他媽的');
  assert.equal(sub('你娘啦', 'zh-TW'), '他媽的啦');
  assert.equal(sub('三小', 'zh-TW'), '什麼鬼');
  assert.equal(sub('母湯', 'zh-TW'), '不行');
});

test('중국어 자막: 뜻이 다른 같은 글자는 그대로', () => {
  const sub = load().peek('subPrep');
  assert.equal(sub('我要睡懶覺', 'zh-TW'), '我要睡懶覺'); // 늦잠
  assert.equal(sub('你娘在家嗎', 'zh-TW'), '你娘在家嗎'); // 너희 엄마 집에 계셔?
  assert.equal(sub('1666', 'zh-CN'), '1666'); // 숫자 속 666
});

test('중국어 자막: 메뉴 이름·글자 인식 실수', () => {
  const sub = load().peek('subPrep');
  assert.equal(sub('大麥克', 'zh-TW'), '巨無霸');
  assert.equal(sub('膺香魚', 'zh-TW'), '麥香魚漢堡'); // 膺→麥 고친 뒤 메뉴 이름
  assert.equal(sub('666', 'zh-CN'), '太厉害了');
});

test('중국어 표는 간체·번체·광둥어가 함께 쓰고, 다른 언어는 안 건드린다', () => {
  const sub = load().peek('subPrep');
  assert.equal(sub('三小', 'yue'), '什麼鬼');
  assert.equal(sub('三小', 'zh'), '什麼鬼');
  assert.equal(sub('yyds', 'en'), 'yyds');
  assert.equal(sub('', 'zh'), '');
});

test('자막 덩이는 문장마다 옮겨 잇는다 — 구글이 물음표 뒤 문장을 빼먹지 않게(1.37.5)', async () => {
  const s = load();
  const pieces = s.peek('subPieces');
  same(pieces('え?持ったな。'), ['え?', '持ったな。']);
  same(pieces('関係あるかい?昔のことだろうが責任取るや。'), ['関係あるかい?', '昔のことだろうが責任取るや。']);
  same(pieces('「本当?」って言った。'), ['「本当?」って言った。']); // 닫는 괄호 앞에서는 안 나눈다
  same(pieces('え?!本当?'), ['え?!', '本当?']);
  same(pieces('Mr. Kim is here. Really? Yes!'), ['Mr. Kim is here. Really?', 'Yes!']); // 마침표로는 안 나눈다
  same(pieces('元気です'), ['元気です']);
  const batch = s.peek('dubTranslateBatch');
  const sents = [{ src: 'え?持ったな。' }, { src: '元気です。' }];
  await batch({ lang: 'ja', from: 'ja' }, sents);
  assert.equal(sents[0].ko, 'え??API 持ったな。?API'); // 두 문장을 따로 물어 이었다
  assert.equal(sents[1].ko, '元気です。?API');
});

test('config 의 subPrep 은 뒤에 붙고, 틀린 정규식은 버린다', () => {
  const sub = load({ config: { subPrep: { zh: [['(', 'x'], ['好棒棒', '真厉害']] } } }).peek('subPrep');
  assert.equal(sub('好棒棒', 'zh-CN'), '真厉害');
  assert.equal(sub('幹你娘', 'zh-TW'), '他媽的'); // 기본 표도 그대로
});

test('config.json: 광둥어 화면 자막 글자 인식 실수를 고치고, 표준 중국어는 그대로(2026-11-22)', () => {
  const cfg = require('../config.json');
  const sub = load({ config: cfg }).peek('subPrep');
  // 엔진이 실제로 읽은 꼴(잘라 낸 자막 yue-0·1·2, 흰·노랑·호박) → 고친 꼴
  assert.equal(sub('我唔知佢去咕邊', 'yue'), '我唔知佢去咗邊');
  assert.equal(sub('等障 喇好走住', 'yue'), '等陣 唔好走住');
  assert.equal(sub('我号要即刻离开呢度', 'yue'), '我哋要即刻离开呢度');
  // 표준 중국어에 나오는 꼴은 안 건드린다
  for (const s of ['我们去吃饭吧', '喇叭坏了', '他有語言障礙', '一障碍物', '我号码是多少', '你去咕噜', '我咕哝了一声']) {
    assert.equal(sub(s, 'zh-CN'), s, s);
  }
});

test('config.json: 일본어 자막의 히로시마·간사이 사투리와 もしもし 를 표준어로, 표준 일본어는 그대로(2026-11-29)', () => {
  const cfg = require('../config.json');
  const sub = load({ config: cfg }).peek('subPrep');
  // 유튜브 sjPFFTHY2Jo(びったれ!!! — 히로시마 말 드라마, 일본어 자동 자막만 있음)에서 구글이 틀리던 줄
  assert.equal(sub('はい。もしもし。流れです。', 'ja'), 'はい。もしもし。流れです。'); // 한국어로만 '만약' 이 됐다 — 모든 언어에 듣는 이 표가 아니라 ja→ko 배운 말 표에서 고친다(2026-12-23)
  assert.equal(sub('すぐ離婚じゃけんね。', 'ja'), 'すぐ離婚だからね。'); // 이혼이 아닙니다 → 이혼이니까
  assert.equal(sub('ちょっと送り返してくるだけでいいけん。', 'ja'), 'ちょっと送り返してくるだけでいいから。');
  assert.equal(sub('3時頼んだけんの。', 'ja'), '3時頼んだからね。');
  assert.equal(sub('仕事が入ってしもうて、', 'ja'), '仕事が入ってしまって、'); // 들어가자 → 들어가서
  assert.equal(sub('ああ、入っとらんかったか。', 'ja'), 'ああ、入っていなかったか。');
  assert.equal(sub('まだ正式には逮捕しとらんけ。', 'ja'), 'まだ正式には逮捕していないから。');
  assert.equal(sub('来年新しい店舗出そうと思っとるんよ。', 'ja'), '来年新しい店舗出そうと思っているんよ。');
  assert.equal(sub('触るんじゃねえ！', 'ja'), '触るんじゃねえ！'); // んじゃ → んだ 는 '만지지 마' 를 뒤집어 뺐다(2026-12-23) — 구글이 んじゃ 를 안다
  assert.equal(sub('食べていけんからじゃろうが。', 'ja'), '食べていけないからだろうが。'); // 食べていけん = 먹고 살 수 없다
  assert.equal(sub('あんな親ならおらん方が良かった。', 'ja'), 'あんな親ならいない方が良かった。');
  assert.equal(sub('わしはもうだめじゃ。', 'ja'), '俺はもうだめじゃ。');
  assert.equal(sub('勉強せにゃいけん。', 'ja'), '勉強しなければいけない。'); // 공부할 수 없어 → 공부해야 한다
  assert.equal(sub('行かんといけん。', 'ja'), '行かないといけない。');
  assert.equal(sub('それはいけんよ。', 'ja'), 'それはいけないよ。');
  assert.equal(sub('いいけん、早う来て。', 'ja'), 'いいから、早う来て。');
  // 간사이
  assert.equal(sub('そんなん知らへん。', 'ja'), 'そんなん知らない。');
  assert.equal(sub('今日は行かへんで。', 'ja'), '今日は行かないよ。'); // 行かないで(가지 마)가 되면 안 된다
  assert.equal(sub('そんなんでけへん。', 'ja'), 'そんなんできない。');
  assert.equal(sub('おおきに。', 'ja'), 'ありがとう。'); // 대개 → 감사합니다
  assert.equal(sub('これなんぼ?', 'ja'), 'これいくら?');
  assert.equal(sub('そやけど、しゃあないやん。', 'ja'), 'そうだけど、しかたないじゃん。');
  assert.equal(sub('なんでやねん。', 'ja'), 'なんでだよ。');
  assert.equal(sub('めっちゃええやん。', 'ja'), 'めっちゃいいじゃん。');
  // 표준 일본어(같은 글자가 든 다른 말)는 그대로
  for (const s of ['じゃんけんしよう', 'ありったけの力', 'うじゃうじゃいる', 'ねんねんころりよ', 'あかんべえ', 'もう一回やろう', 'それじゃ。', 'このへんで待って', 'たいへんだ', '何か取ってくる', '県の予算', 'いけないことだ', 'くわしは', 'ええ、そうです']) {
    assert.equal(sub(s, 'ja'), s, s);
  }
});

test('config.json: 중국 드라마 관용구·호칭을 구글이 아는 말로, 다른 뜻은 그대로(2026-11-26)', () => {
  const cfg = require('../config.json');
  const sub = load({ config: cfg }).peek('subPrep');
  assert.equal(sub('现在外面风声那么紧', 'zh-CN'), '现在外面形势那么紧张');
  assert.equal(sub('現在外面風聲很緊', 'zh-TW'), '現在外面形势很紧张');
  assert.equal(sub('马光良你个杀千刀的', 'zh-CN'), '马光良你个该死的');
  assert.equal(sub('他这是黄鼠狼给鸡拜年，没安好心', 'zh-CN'), '他这是不怀好意');
  assert.equal(sub('有没有对象啊', 'zh-CN'), '有没有男女朋友啊');
  assert.equal(sub('我对象被接到运输队了', 'zh-CN'), '我对象被接到运输队了'); // 구글이 안다('My partner')
  assert.equal(sub('这是我对象', 'zh-CN'), '这是我恋人'); // 'This is my object'
  assert.equal(sub('是不是告我状了', 'zh-CN'), '是不是举报我了'); // 告状 = 이르다·고자질
  assert.equal(sub('你告诉我我找他算账去', 'zh-CN'), '你告诉我我找他报仇去');
  assert.equal(sub('朱老大的媳妇周英子', 'zh-CN'), '朱老大的媳妇周英子'); // 뒤에 이름이 붙은 것은 구글이 안다
  assert.equal(sub('她小叔子来了', 'zh-CN'), '她丈夫的弟弟来了');
  assert.equal(sub('你是听不懂人话？', 'zh-CN'), '你是听不懂话？');
  // 다른 뜻의 같은 글자는 그대로
  for (const s of ['这是我们的研究对象', '所有对象都要检查', '我对象棋没兴趣', '他对象征意义很敏感', '我媳妇怀孕了', '小姨来了', '你娶媳妇了吗', '我们去吃饭吧']) {
    assert.equal(sub(s, 'zh-CN'), s, s);
  }
});

test('config.json: 중국 영화 자막의 한두 글자 줄·군대 말·관용구를 구글이 아는 말로, 긴 줄은 그대로(2026-12-07)', () => {
  const cfg = require('../config.json');
  const sub = load({ config: cfg }).peek('subPrep');
  // 유튜브 6WH6pVFQy44(중국 영화, 번체 자막) — 구글이 한 글자 줄을 사전 낱말로 옮겼다(30개 언어 모두 같은 실수)
  assert.equal(sub('走', 'zh-TW'), '走吧'); // 걷다 · Walk → 가자 · Let's go
  assert.equal(sub('走了', 'zh-TW'), '走吧'); // 다 쓴 · Gone
  assert.equal(sub('走走走走', 'zh-TW'), '走，走！'); // 도보 도보 도보
  assert.equal(sub('好', 'zh-TW'), '好的'); // 좋은 · good → 좋아요 · OK
  assert.equal(sub('對', 'zh-TW'), '對啊'); // 오른쪽 · right
  assert.equal(sub('对', 'zh-CN'), '对啊');
  assert.equal(sub('快', 'zh-TW'), '快點'); // 빠른 → 서둘러요
  assert.equal(sub('給', 'zh-TW'), '拿去吧'); // 주다 → 가져가
  assert.equal(sub('衝', 'zh-TW'), '冲上去！'); // 서두르다 → 앞으로! (衝啊 는 여러 언어에서 '¡Ir!·Gehen!' 이 됐다)
  assert.equal(sub('上', 'zh-TW'), '冲上去！'); // 우수한 · superior
  assert.equal(sub('注意', 'zh-TW'), '大家注意！'); // 알아채다 · Notice → 조심하세요
  assert.equal(sub('臥倒', 'zh-TW'), '趴到地上'); // 누워서 · Lying down → 땅바닥에 엎드려
  assert.equal(sub('明確', 'zh-TW'), '明白了'); // 분명한 · clear → 이해했다 · Understood
  assert.equal(sub('等等', 'zh-TW'), '等一下'); // 등. · etc.
  assert.equal(sub('請講', 'zh-TW'), '請說'); // 말하기 · Speaking
  assert.equal(sub('到，到', 'zh-TW'), '我在'); // 점호 '여기 있습니다'(오세요, 오세요 · Come, come)
  assert.equal(sub('來了，來了', 'zh-TW'), '我來了'); // 온다, 온다
  assert.equal(sub('怎麼辦', 'zh-TW'), '那怎麼辦'); // 무엇을 해야할지 → 어떻게 해야 하나요?
  // 관용구
  assert.equal(sub('不用客氣，一點心意', 'zh-TW'), '不用客氣，一點小禮物'); // 몇 가지 생각 → 작은 선물
  assert.equal(sub('一看就是練家子', 'zh-TW'), '一看就是練武的人'); // 리안지아지(Lian Jiazi)
  assert.equal(sub('這些人素質太差了', 'zh-TW'), '這些人太沒禮貌了'); // 품질이 너무 낮습니다 → 너무 무례해요
  assert.equal(sub('我今天非收拾你不可', 'zh-TW'), '我今天非教訓你不可'); // 상대해야 해요 → 한 수 가르쳐야 해
  assert.equal(sub('那些女的到底什麼路子', 'zh-TW'), '那些女的到底什麼來頭');
  assert.equal(sub('進行地毯式地搜查', 'zh-TW'), '進行全面搜查'); // 카펫 검색
  assert.equal(sub('應該是自製的', 'zh-TW'), '應該是自製的'); // '~해야 한다' 까지 '아마' 로 바뀌어 뺐다(2026-12-23)
  // 그 말이 든 긴 줄·다른 뜻은 그대로
  for (const s of ['走路去', '好的', '好久不見', '快樂', '對不起', '來了', '算了吧', '等等我', '注意安全', '收拾你的東西', '他身體素質很差', '上班', '給我', '明白了嗎']) {
    assert.equal(sub(s, 'zh-TW'), s, s);
  }
});

test('config.json: 유쿠 무협 드라마 자막의 입말·욕·관용구를 구글이 아는 말로(2026-12-07)', () => {
  const cfg = require('../config.json');
  const sub = load({ config: cfg }).peek('subPrep');
  // 유쿠 Beyond Time's Gaze 1~12화 — 사람 자막(en·ja·th·id) 네 언어 모두와 어긋난 줄, OPUS 사람 한국어로 뜻 확인
  assert.equal(sub('别来无恙啊', 'zh-CN'), '好久不見啊'); // 오셔서 안전하세요 → 오랜만이에요
  assert.equal(sub('別來無恙', 'zh-TW'), '好久不見');
  assert.equal(sub('抄家伙', 'zh-CN'), '快拿武器'); // 복사하는 사람 → 빨리 무기를 챙겨라
  assert.equal(sub('看招！', 'zh-CN'), '看我的厉害'); // 움직임을 봐 → 내 힘을 봐
  assert.equal(sub('废物', 'zh-CN'), '没用的家伙'); // 쓰레기 · waste → 쓸모없는 놈
  assert.equal(sub('一群废物', 'zh-CN'), '一群没用的家伙');
  assert.equal(sub('小崽子', 'zh-CN'), '臭小子'); // 견습생 · cub
  assert.equal(sub('鳖孙儿', 'zh-CN'), '王八蛋'); // 거북이 손자
  assert.equal(sub('先走一步', 'zh-CN'), '我先走了'); // 첫발을 내딛다
  assert.equal(sub('拿来吧你', 'zh-CN'), '给我拿来'); // 당신을 가져와
  assert.equal(sub('我给你个痛快啊', 'zh-CN'), '我让你死得痛快一点'); // 즐거움을 선사하겠습니다 → 빨리 죽게 해줄게
  assert.equal(sub('我和蛮鬼断后', 'zh-CN'), '我和蛮鬼留下来掩护撤退'); // 야만인 유령과 헤어졌다
  assert.equal(sub('你們先走，我來斷後', 'zh-TW'), '你們先走，我來留下来掩护撤退');
  assert.equal(sub('结下了梁子', 'zh-CN'), '结下了仇怨'); // 격차를 만들어냈다 → 원한을 품었다
  assert.equal(sub('少开涮', 'zh-CN'), '少拿我開涮'); // 덜 냄비 → 그만 놀리세요
  assert.equal(sub('还可以嘛', 'zh-CN'), '还不错嘛'); // 괜찮나요? → 나쁘지 않아요
  assert.equal(sub('记下了', 'zh-CN'), '我记下来了'); // 메모해 두세요 → 적어 두었다
  // 그 말이 든 다른 뜻·이미 잘 옮기는 줄은 그대로
  for (const s of ['你少拿我开涮', '这件事我先走一步再说', '他是个废物', '我已经记下了你的号码', '你还可以嘛再试一次', '今天的火锅开涮了',
    '经过判断后我们决定出发', '医生诊断后说没事', '經過判斷後再說', '抓了一只鳖。', '网络中断后请重启', '他断后路了', '你这个兔崽子']) {
    assert.equal(sub(s, /[們這經過]/.test(s) ? 'zh-TW' : 'zh-CN'), s, s);
  }
});

// ytSpokenFrom(자막 목록, 영상 정보, 변형 목록) → 말 언어. 내 언어면 YT_MY 를 돌려준다(그러면 번역 자막을 안 띄운다).
const spoken = (myLang) => load({ myLang }).peek('ytSpokenFrom');

test('유튜브: 말과 상관없는 자동 자막(timing-optimized)은 말 언어로 안 친다', () => {
  const f = spoken('ko');
  // 영어 영상에 한국어 timing-optimized 가 붙은 경우 — 한국어 영상으로 보면 자막이 안 나온다
  assert.equal(f(['ko:asr', 'en:asr'], null, ['timing-optimized', '']), 'en');
  // 한국어 쇼츠 AdgTEqVRQ54 = [en:asr(timing-optimized), ko:asr] — 한국어 영상
  assert.equal(f(['en:asr', 'ko:asr'], null, ['timing-optimized', '']), 'ko');
});

test('유튜브: 자동 자막 언어로 말 언어를 가늠', () => {
  const f = spoken('ko');
  assert.equal(f(['en:asr'], null, ['']), 'en');
  assert.equal(f(['th:asr', 'ko'], null, ['', '']), 'th');
  assert.equal(f(['ko'], null, ['']), 'ko'); // 손으로 단 자막이 다 내 언어
});

// 1.39.0: 자동 자막 없이 사람이 만든 내 언어 자막만 있는 영상은 '한국어일 수도' — 화면 자막 읽기는 계속 돌려, 박힌 외국어
// 자막을 거듭 읽으면 외국 영상으로 바꿔 그 한국어 자막을 그대로 띄운다(쇼츠 d4nefXmRDyg: 한국 채널이 올린 중국 영상).
test('유튜브: 사람이 만든 내 언어 자막만 있는 영상을 가려 둔다(자동 자막·다른 언어가 있으면 아님)', () => {
  const f = load({ myLang: 'ko' }).peek('ytOnlyMyHuman');
  assert.equal(f(['ko'], ['']), true);
  assert.equal(f(['ko', 'ko-KR'], ['', '']), true);
  assert.equal(f(['ko', 'en:asr'], ['', 'timing-optimized']), true); // 말과 상관없는 자동 자막은 빼고 본다
  assert.equal(f(['ko:asr'], ['']), false); // 한국어 말 받아쓰기 — 진짜 한국어 영상
  assert.equal(f(['ko', 'en'], ['', '']), false); // 다른 언어 자막도 있으면 말 언어는 따로 가늠한다
  assert.equal(f([], []), false);
  assert.equal(load({ myLang: 'th' }).peek('ytOnlyMyHuman')(['th'], ['']), true);
});

test('유튜브: 자막이 없으면 제목·채널 글자로(한글이 많으면 한국어 영상)', () => {
  const f = spoken('ko');
  assert.equal(f([], { title: 'MBC 뉴스 LIVE 오늘의 소식', author: 'MBCNEWS', keywords: [] }, []), 'ko');
  assert.equal(f([], { title: 'Daily vlog in Bangkok', author: 'someone', keywords: [] }, []), '');
});

test('유튜브: 내 언어가 다른 언어여도 같은 규칙', () => {
  assert.equal(spoken('th')(['th:asr'], null, ['']), 'th');
  assert.equal(spoken('ms')(['id:asr'], null, ['']), 'ms'); // 말레이어 사용자는 인도네시아어 말도 알아듣는다
  assert.equal(spoken('he')(['iw:asr'], null, ['']), 'iw'); // 유튜브는 히브리어를 iw 로 쓴다
});

// 1.37.3 사람이 만든 내 언어 자막이 있으면 그것을 그대로(사용자 2026-11-26: 유튜브 중국 영화의 한국어 자막과 우리 자막이
// 너무 달랐다 — 우리는 영상에 박힌 중국어를 읽어 기계 번역했다). 틱톡도 만든 사람이 올린 내 언어 자막을 먼저.
test('틱톡: 만든 사람이 올린 한국어 자막 > 원래 말 자막(자동) > 틱톡이 옮긴 한국어, 한국어 영상은 띄우지 않음', () => {
  const s = require('./lib/load').load({ myLang: 'ko' });
  const pick = s.peek('ttPick');
  const zhAuto = { lang: 'zh-Hans', raw: 'cmn-Hans-CN', urls: ['a'], auto: true, orig: true, tr: '0' };
  const koHuman = { lang: 'ko', raw: 'kor-KR', urls: ['b'], auto: false, orig: false, tr: '0' };
  const koMt = { lang: 'ko', raw: 'kor-KR', urls: ['c'], auto: false, orig: false, tr: '1' };
  assert.equal(pick({ caps: [zhAuto, koMt, koHuman] }).urls[0], 'b'); // 사람이 올린 한국어
  assert.equal(pick({ caps: [zhAuto, koMt] }).urls[0], 'a'); // 틱톡 기계 번역 한국어보다 원래 말을 우리가 옮긴다(예전 그대로)
  assert.equal(pick({ caps: [{ ...zhAuto, lang: 'ko', raw: 'kor-KR' }, koHuman] }), null); // 한국어로 말하는 영상
  assert.equal(pick({ caps: [koMt] }).urls[0], 'c'); // 틱톡이 옮긴 것만 있으면 내 언어 것을 그대로(예전 그대로)
});

// 1.38.1 유쿠(youku.tv·youku.com): 영상마다 언어별 자막(ASS). 사람이 만든 내 언어 자막은 그대로, 유쿠 AI 번역
// (auto_translation)이나 다른 언어뿐이면 원래 말(중국어)을 우리 길로 옮긴다(사용자 2026-12-07).
test('유쿠: ASS 자막을 시각·글로 읽는다(꾸밈 {\\…}·줄바꿈 \\N 빼고, 글 안의 쉼표는 그대로)', () => {
  const parse = load({ host: 'www.youku.tv' }).peek('ykParseAss');
  const ass = [
    '[Script Info]', 'ScriptType: v4.00+', '', '[V4+ Styles]', 'Format: Name, Fontname, Fontsize', 'Style: A,Noto,22', '',
    '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    'Dialogue: 0,0:00:27.86,0:00:33.74,A,,0,0,0,,{\\an8}你好，我是小明\\N很高兴认识你',
    'Dialogue: 0,0:01:02.50,0:01:04.00,A,,0,0,0,,走',
    'Dialogue: 0,0:01:05.00,0:01:05.00,A,,0,0,0,,시간 없는 줄',
    'Comment: 0,0:01:06.00,0:01:07.00,A,,0,0,0,,주석',
  ].join('\r\n');
  same(parse(ass), [
    { start: 27860, end: 33740, text: '你好，我是小明 很高兴认识你' },
    { start: 62500, end: 64000, text: '走' },
  ]);
});

test('유쿠: 사람이 만든 내 언어 자막은 그대로, 유쿠 AI 번역 한국어는 거르고 중국어 원문을 옮긴다', () => {
  const s = load({ host: 'www.youku.tv', myLang: 'ko' });
  const pick = s.peek('ykPick');
  const zh = { code: 'chs', name: '中文', url: 'https://sub.ykimg.com/a.ass', auto: false };
  const en = { code: 'en', name: '英语', url: 'https://sub.ykimg.com/b.ass', auto: false };
  const krAi = { code: 'kr', name: '韩语', url: 'https://sub.ykimg.com/c.ass', auto: true };
  const krHuman = { ...krAi, url: 'https://sub.ykimg.com/d.ass', auto: false };
  same(pick({ caps: [zh, en, krHuman] }), { cap: krHuman, asIs: true });
  same(pick({ caps: [zh, en, krAi] }), { cap: zh, asIs: false }); // AI 한국어 < 원문
  same(pick({ caps: [en, { ...zh, code: 'cht' }] }), { cap: { ...zh, code: 'cht' }, asIs: false });
  assert.equal(pick({ caps: [] }), null);
  assert.equal(load({ host: 'www.youku.tv', myLang: 'zh' }).peek('ykPick')({ caps: [zh, en] }), null); // 중국어 사용자 — 띄우지 않는다
  assert.equal(s.peek('ykLang')('po'), 'pt');
  assert.equal(s.peek('ykLang')('default'), 'zh-CN');
});

test('유쿠: 페이지 쪽(yk-main.js)이 재생 정보 JSONP 답에서 자막 목록만 골라 넘기고, 유쿠 콜백은 그대로 부른다', () => {
  const fs = require('fs');
  const vm = require('vm');
  const events = [];
  const scripts = [];
  const fetch0 = () => Promise.resolve({ ok: false });
  const append0 = function (c) { scripts.push(c); return c; };
  const win = {
    Node: function () {},
    XMLHttpRequest: function () {},
    fetch: fetch0,
  };
  win.Node.prototype.appendChild = append0;
  win.XMLHttpRequest.prototype.open = function () {};
  win.XMLHttpRequest.prototype.send = function () {};
  const doc = { dispatchEvent: (e) => events.push(e), addEventListener: () => {} };
  class CustomEvent { constructor(type, o) { this.type = type; this.detail = o && o.detail; } }
  // 붙는 <script> 는 MutationObserver, 받은 자막 파일은 PerformanceObserver 로 본다(fetch·appendChild 는 감싸지 않는다 — 2026-12-08)
  const obs = {};
  class MutationObserver { constructor(cb) { obs.mo = cb; } observe(target, o) { obs.moOn = [target, o]; } }
  class PerformanceObserver { constructor(cb) { obs.po = cb; } observe(o) { obs.poOn = o; } }
  const ctx = vm.createContext({ window: win, document: doc, CustomEvent, JSON, MutationObserver, PerformanceObserver });
  vm.runInContext(fs.readFileSync(require('path').join(__dirname, '..', 'extension', 'src', 'yk-main.js'), 'utf8'), ctx);
  assert.equal(win.fetch, fetch0, 'fetch 는 그대로(감싸지 않는다)');
  assert.equal(win.Node.prototype.appendChild, append0, 'appendChild 도 그대로');
  assert.equal(obs.moOn[0], doc);
  assert.equal(obs.moOn[1].subtree, true);
  let gotByPlayer = null;
  win.mtopjsonp7 = (d) => { gotByPlayer = d; };
  obs.mo([{ addedNodes: [{ nodeName: 'DIV' }, { nodeName: 'SCRIPT', tagName: 'SCRIPT', src: 'https://acs.youku.tv/h5/mtop.youku.play.ups.appinfo.get/1.1/?type=jsonp&callback=mtopjsonp7&data=x' }] }]);
  const answer = { ret: ['SUCCESS'], data: { data: { video: { encodeid: 'XNjUxNzA5OTA4MA==', title: 'Ep01' }, subtitle: [
    { subtitle_lang: 'default', subtitle_info_code: ['chs'], subtitle_info: ['中文'], url: 'http://sub.ykimg.com/a.ass' },
    { subtitle_lang: 'kr', subtitle_info_code: ['kr'], subtitle_info: ['韩语'], url: 'http://sub.ykimg.com/c.ass', auto_translation: true },
  ] } } };
  win.mtopjsonp7(answer);
  assert.equal(gotByPlayer, answer); // 유쿠 플레이어는 그대로 받는다
  const ev = events.find((e) => e.type === 'lzk-yk-items');
  assert.ok(ev, '자막 목록 이벤트');
  assert.deepEqual(JSON.parse(ev.detail), { 'XNjUxNzA5OTA4MA==': { title: 'Ep01', caps: [
    { code: 'chs', name: '中文', url: 'https://sub.ykimg.com/a.ass', auto: false },
    { code: 'kr', name: '韩语', url: 'https://sub.ykimg.com/c.ass', auto: true },
  ] } });  // 플레이어가 지금 받는 자막 파일 주소도 넘긴다(같은 내 언어 자막을 겹쳐 띄우지 않게)
  assert.equal(obs.poOn.type, 'resource');
  obs.po({ getEntries: () => [{ name: 'https://sub.ykimg.com/0400/b.ass' }, { name: 'https://acs.youku.tv/other.json' }, { name: 'https://sub.ykimg.com/0400/c.ass?x=1' }] });
  assert.deepEqual(events.filter((e) => e.type === 'lzk-yk-sub').map((e) => e.detail), ['https://sub.ykimg.com/0400/b.ass', 'https://sub.ykimg.com/0400/c.ass?x=1']);
});

test('유쿠·틱톡 페이지 쪽: 페이지가 버린 요청이 실패해도 우리 파일의 처리 안 된 오류로 남지 않고, 페이지가 받는 답·실패는 그대로(2026-12-08)', async () => {
  const fs = require('fs');
  const vm = require('vm');
  const left = [];
  const on = (e) => left.push(String(e && e.message));
  process.on('unhandledRejection', on);
  try {
    for (const file of ['yk-main.js', 'tt-main.js']) {
      const win = {
        Node: function () {},
        XMLHttpRequest: function () {},
        fetch: (u) => (/ok/.test(u) ? Promise.resolve({ ok: true, tag: u }) : Promise.reject(new TypeError('Failed to fetch'))),
      };
      win.Node.prototype.appendChild = (c) => c;
      win.Node.prototype.insertBefore = (c) => c;
      win.XMLHttpRequest.prototype.open = function () {};
      win.XMLHttpRequest.prototype.send = function () {};
      const doc = { dispatchEvent: () => {}, addEventListener: () => {}, getElementById: () => null };
      class CustomEvent { constructor(type, o) { this.type = type; this.detail = o && o.detail; } }
      const ctx = vm.createContext({ window: win, document: doc, CustomEvent, JSON, MutationObserver: class { observe() {} }, PerformanceObserver: class { observe() {} } });
      const fetch0 = win.fetch;
      vm.runInContext(fs.readFileSync(require('path').join(__dirname, '..', 'extension', 'src', file), 'utf8'), ctx);
      if (file === 'yk-main.js') {
        // 유쿠는 fetch 를 감싸지 않는다 — 페이지의 실패가 우리 파일 줄로 적힐 일이 없다(넘기기 때 끊긴 조각 요청, 2026-12-08)
        assert.equal(win.fetch, fetch0, 'yk-main.js: fetch 그대로');
        continue;
      }
      win.fetch('https://log.example/beacon'); // 페이지가 보내고 버림 — 막혀 실패
      let caught = null;
      await win.fetch('https://log.example/x').catch((e) => { caught = e; });
      assert.match(String(caught), /Failed to fetch/, file + ': 페이지가 받는 실패는 그대로');
      assert.equal((await win.fetch('https://ok.example/y')).tag, 'https://ok.example/y', file + ': 답은 그대로');
    }
    await new Promise((r) => setTimeout(r, 50));
  } finally {
    process.off('unhandledRejection', on);
  }
  assert.deepEqual(left, []);
});

test('자막 파일: 곧 나올 문장은 작게 먼저(첫 자막이 늦지 않게), 나머지는 끝까지 뒤에서 모두 옮긴다(2026-12-07)', async () => {
  const s = load();
  const sizes = [];
  const firsts = [];
  s.peek('(f) => { dubTranslateBatch = f; }')(async (d, batch) => {
    sizes.push(batch.length);
    firsts.push(batch[0].start);
    for (const x of batch) { x.tried = true; x.ko = 'ko:' + x.src; }
  });
  const video = { currentTime: 600 }; // 10분에서 시작(가운데로 넘긴 것과 같다)
  const sentences = Array.from({ length: 400 }, (_, i) => ({ src: 's' + i, start: i * 3000, end: i * 3000 + 2500, next: (i + 1) * 3000 }));
  const d = { video, sentences };
  s.peek('(x) => { dub = x; }')(d);
  await s.peek('dubTranslate')(d);
  assert.ok(sentences.every((x) => x.ko), '모두 옮겼다');
  assert.equal(sizes[0], 6, '처음은 곧 나올 6개만');
  assert.equal(firsts[0], 597000, '지금 보는 곳부터(지금 떠 있는 597초 문장)');
  assert.ok(sizes.slice(2).every((n) => n <= 40), '나머지는 40개 묶음');
  assert.ok(sizes.length < 20, `묶음 수 ${sizes.length}`);
  // 앞으로 나올 것을 다 옮긴 뒤에 지나간 앞부분
  const back = firsts.findIndex((t) => t < 597000);
  assert.ok(back > 0 && firsts.slice(0, back).every((t) => t >= 597000));
});

// 1.38.2 2초 늦춘 화면(박힌 자막): 진짜 영상(유튜브 중국 단막극)에서 자막 상자가 장면마다 흔들려 한 줄이 토막 2~4개로 갈렸다.
// 아직 못 읽은 토막에서 번역이 꺼졌다 켜지고, 한 번 스친 엉뚱한 무늬('同')가 줄을 끊고, 같은 줄을 조금 다르게 읽어 번역이 바뀌었다.
test('늦춘 화면: 토막 난 한 줄은 끊기지 않고, 엉뚱한 무늬는 없던 것으로, 같은 줄을 조금 다르게 읽으면 같은 줄로', () => {
  const s = load();
  s.peek('(f) => { hsShow = f; }')((st, r) => {
    st.showing = true;
    st.shown = r;
  });
  s.peek('(f) => { dubShowSub = f; }')(() => {});
  const render = s.peek('hsRenderDelayed');
  const f = (x, w, ct = 27) => ({ x, w, ct, y: 0, sig: [] });
  const A = { ...f(10, 168), text: '三十六塊錢都拿不出來', ko: '36위안도 못 벌어요.', good: true }; // 읽은 것 = 그 줄 상자 + 글
  const B = { ...f(15, 153), text: '我現在身上確實沒錢', ko: '나 이제 진짜 돈 하나도 없어', good: true };
  const tl = [
    { f: f(10, 168), a: 4274, b: 4651, n: 2, read: A, closed: true },
    { f: f(16, 181), a: 4776, b: 4901, n: 1, read: null, reading: true, closed: true }, // 아직 읽는 중
    { f: f(66, 83, 3), a: 5027, b: 5152, n: 1, read: { text: '同', ko: '', good: false }, closed: true }, // 한 번 스친 엉뚱한 무늬
    { f: f(12, 170), a: 5275, b: 5400, n: 1, read: null, closed: true }, // 방금 읽은 줄과 같아(hsSame) 다시 읽지 않은 토막
    { f: f(15, 153), a: 7400, b: 8300, n: 3, read: B, closed: true },
    // 앞 읽기가 길어(1.9초) 못 읽고 지나간 다른 줄 — B 의 번역을 달면 안 된다
    { f: f(43, 117), a: 8425, b: 9300, n: 4, read: null, closed: true },
  ];
  const st = { tl, on: true, showing: false, shown: null };
  const seen = [];
  for (let tm = 4300; tm <= 9400; tm += 50) {
    render(st, tm);
    const k = st.showing ? st.shown.ko : '';
    if (!seen.length || seen[seen.length - 1][0] !== k) seen.push([k, tm]);
  }
  // A 는 마지막 토막이 사라진(5400) 뒤, 첫 토막(4274)부터 잰 읽을 시간(1.2초 + 글자 수 × 0.06초)이 지나면 내린다 — 마지막 토막부터 재면 7135
  assert.deepEqual(seen.map((x) => x[0]), [A.ko, '', B.ko, '']);
  assert.ok(seen[3][1] <= 8450, `B 를 ${seen[3][1]} 에 내림(다른 줄은 8425)`);
  assert.ok(seen[1][1] > 5400 && seen[1][1] <= 6200, JSON.stringify(seen));
  const close = s.peek('hsTextClose');
  assert.equal(close('賓在沒地方去', '實在沒地方去'), true);
  assert.equal(close('三十六塊錢都拿不出來', '三十六塊錢都拿不出來，一'), true);
  assert.equal(close('我不知道', '我知道了'), false);
  assert.equal(close('好', '走'), false);
});

// 두 사람 대사(2026-12-08 유쿠 冬日之死): 줄머리 '-' 로 말한 사람을 가른 화면 자막을 사람마다 따로 옮겨 두 줄로 —
// 예전에는 한 문장으로 옮겨 '- 날 꺼내줘!- 빌어먹을 손 내밀어!' 처럼 한 줄에 붙었다.
test('화면 자막 두 사람 대사 — 사람마다 따로 옮겨 두 줄로, 낱말 속 "-"·말 끊김은 가르지 않는다', async () => {
  const s = load({ myLang: 'ko' });
  const hsSp = s.peek('hsSpeakers');
  const sp = (x) => JSON.parse(JSON.stringify(hsSp(x))); // 스크립트 칸(vm)의 배열 → 이쪽 배열
  assert.deepEqual(sp('-帮我出去 -把你的手伸出来'), ['帮我出去', '把你的手伸出来']);
  assert.deepEqual(sp('- Get me out!- Give me your hand!'), ['Get me out!', 'Give me your hand!']);
  assert.deepEqual(sp('-我知道了\n-那就走吧'), ['我知道了', '那就走吧']);
  assert.deepEqual(sp('- Hi\n- Hello'), ['Hi', 'Hello']);
  assert.deepEqual(sp('-ช่วยด้วย -ยื่นมือมา'), ['ช่วยด้วย', 'ยื่นมือมา']);
  assert.deepEqual(sp('- Yes. - No.'), ['Yes.', 'No.']);
  // 첫 '-' 를 글자 읽기가 놓친 줄(2026-12-08 같은 영화의 다음 줄 '-啊 我的天 -我会帮你的 来吧')
  assert.deepEqual(sp('啊 我的天 -我会帮你的 来吧'), ['啊 我的天', '我会帮你的 来吧']);
  assert.deepEqual(sp("Aagh! Holy shit!- I'll help you. Come on!"), ['Aagh! Holy shit!', "I'll help you. Come on!"]);
  for (const one of ['- 날 꺼내줘', '- Wait - what?', 'Wait - what?', 'Oh God - help me', 'well-known e-mail', '-5 degrees', '10-20', '第2 -3集', '我—— 我不知道', '我们走吧'])
    assert.equal(hsSp(one), null, one);
  const tr = s.peek('hsTranslate');
  assert.equal(await tr('-帮我出去 -把你的手伸出来', 'auto', 'zh-CN'), '- 帮我出去?API\n- 把你的手伸出来?API');
  assert.equal(await tr('我们走吧', 'auto', 'zh-CN'), '我们走吧?API');
});

// 2026-12-08 유쿠 疾风劲草 9:19·9:23·9:31: 한 글자 대답 '是' 가 번역되지 않았다. 한두 글자 줄 찾기(weak)가 是 의 위(日 —
// 6줄이라 7줄 아래로 버려짐)를 놓치고 아래 절반만 줄로 잡아, 글자 읽기에 아래 절반만 갔다('xE'). 빈 줄 넷까지 잇는다.
test('한두 글자 줄 찾기: 위아래가 떨어진 한 글자(是)를 통째로 잡는다', () => {
  const s = load({ myLang: 'ko' });
  const find = s.peek('hsFind');
  const w = 855;
  const h = 162;
  const px = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) px.set([30, 32, 34, 255], i * 4);
  const dot = (x, y) => px.set([240, 240, 240, 255], (y * w + x) * 4);
  const vbar = (x, y0, y1) => { for (let y = y0; y < y1; y++) { dot(x, y); dot(x + 1, y); } };
  const hbar = (x0, x1, y) => { for (let x = x0; x < x1; x++) dot(x, y); };
  // 위 日: 110~115(6줄) — 양옆 세로획, 가로획 셋
  vbar(420, 110, 116); vbar(432, 110, 116); hbar(420, 434, 110); hbar(420, 434, 112); hbar(420, 434, 115);
  // 116~118: 가운데 긴 가로획만(획 토막으로 세지 않는다) — 빈 줄 셋
  hbar(418, 436, 117);
  // 아래: 119~126
  vbar(426, 119, 127); vbar(420, 121, 127); hbar(426, 434, 122);
  const f = find(px, w, h, true);
  assert.ok(f, '줄을 찾음');
  assert.equal(f.weak, true);
  assert.ok(f.ct <= 111 && f.cb >= 126, `글자 전체(110~126)를 띠로 — 띠 ${f.ct}~${f.cb}`);
  assert.equal(find(px, w, h, false), null, '늦추지 않을 때(짧은 줄 찾기 끔)는 예전처럼 없음');
});

// 1.39.0: 듣기 모델(Qwen3-ASR)이 모르는 말은 듣지 않는다 — 벵골어 영상 46QMHJmrqO4 를 힌디어로 받아 적어 엉뚱한 한국어가 떴다(2026-12-13)
test('듣기: 제목 글자로 듣기 모델이 모르는 말을 가린다(데바나가리·로마자·한자는 모름)', () => {
  const s = load({ myLang: 'ko' });
  const f = s.peek('earScriptLang'), can = s.peek('EAR_CAN');
  const lang = (title, author = '') => f({ title, author, keywords: [] });
  assert.equal(lang('জানুয়ারীতেই মুক্তি পাবে শাবনূর অভিনীত শেষ চলচ্চিত্র', 'News Cinema'), 'bn');
  // 영어 태그가 많아도 제목으로 본다(46QMHJmrqO4)
  assert.equal(f({ title: 'জানুয়ারীতেই মুক্তি পাবে শাবনূর অভিনীত শেষ চলচ্চিত্র', author: 'News Cinema', keywords: ['shabnur last movie', 'bangla movie news', 'dhallywood actress latest update today'] }), 'bn');
  assert.equal(lang('தமிழ்', 'தமிழ் செய்திகள் சேனல்'), 'ta'); // 제목이 짧으면 채널 이름도
  assert.equal(lang('தமிழ் செய்திகள் இன்று'), 'ta');
  assert.equal(lang('పాకిస్తాన్ మ్యాచ్ హైలైట్స్'), 'te');
  assert.equal(lang('ڈرامہ سیریل قسط نمبر ایک دیکھیں'), 'ur');
  assert.equal(lang('Монгол үндэсний мэдээ өнөөдөр'), 'mn');
  assert.equal(lang('شاهد الحلقة الأولى من المسلسل'), ''); // 아랍어(듣기 모델이 안다)
  assert.equal(lang('Новости России сегодня'), ''); // 러시아어
  assert.equal(lang('आज की बड़ी खबरें'), ''); // 힌디어(마라티어와 같은 글자 — 모른다)
  assert.equal(lang('TED Talk with বাংলা subtitles in English mostly here'), ''); // 다른 글자가 더 많으면 모른다
  assert.equal(can.has('hi') && can.has('ar') && !can.has('bn') && !can.has('ur'), true);
});

// 1.39.0: 올린 사람의 내 언어 자막이 엉터리인 영상 — config.json youtube.skipMine 에 적으면 그 자막을 띄우지 않는다
test('유튜브: skipMine — 영상 id(모든 내 언어) 또는 id:언어, 이상한 값은 버린다', () => {
  const cfg = { youtube: { skipMine: ['Z-gci2Wo-Qs:ko', 'xvoxzvIO910', 'bad id!', 'aaaaaaaaaaa:th', 42] } };
  const ko = load({ myLang: 'ko', config: cfg });
  assert.equal(JSON.stringify(ko.peek('RC').youtube.skipMine), JSON.stringify(['Z-gci2Wo-Qs:ko', 'xvoxzvIO910', 'aaaaaaaaaaa:th']));
  const f = ko.peek('ytSkipMine');
  assert.equal(f('Z-gci2Wo-Qs'), true);
  assert.equal(f('xvoxzvIO910'), true);
  assert.equal(f('aaaaaaaaaaa'), false); // 태국어 자막만 끈 영상
  assert.equal(load({ myLang: 'th', config: cfg }).peek('ytSkipMine')('aaaaaaaaaaa'), true);
  assert.equal(load({ myLang: 'th', config: cfg }).peek('ytSkipMine')('Z-gci2Wo-Qs'), false);
});
