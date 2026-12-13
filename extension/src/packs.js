// ---------------------------------------------------------------------------
// 멀티 번역기 — 사용자가 [내려받기] 를 눌렀을 때만 받는 큰 자료(무료 공개 모델, 2026-12-11). 실행 코드가 아니라 숫자 자료다:
// 엔진(코드)은 모두 확장 안에 들어 있고(local/), 여기 적힌 파일은 허깅페이스의 정해진 판(커밋)에서 받아 크기와 sha256 을 맞춰
// 본 뒤 이 브라우저의 확장 저장소(OPFS, packs/<이름>/)에만 둔다. background.js·local/*.js 가 함께 쓴다.
//   voice = 더빙 목소리 ZONOS3-Mini (Zyphra, Apache-2.0) — 남의 목소리를 흉내 내는 부분(spk)은 받지 않는다
//   ear   = 듣기 Qwen3-ASR 0.6B (Alibaba, Apache-2.0; GGUF 는 ggml-org)
// ---------------------------------------------------------------------------

/* exported LZK_PACKS, packFile, packInfo, packDelete */
'use strict';

const LZK_PACKS = {
  voice: {
    v: 'ab25a556',
    base: 'https://huggingface.co/Zyphra/ZONOS3-Mini/resolve/ab25a556ef61a9ce6a4ea8d102e649b4dc06e507/web/',
    files: [
      ['backbone/manifest.json', 31563, 'f9ab86ffebc380f7caf63fdeb6c2dbb91d5f96c32a0a0411aac203aafb471452'],
      ['backbone/shard-000.bin', 100714496, '52f63dc2954f6c01bbdad7596c2e49251547bbc68c4b4ca3ddab8c15b5393c6f'],
      ['backbone/shard-001.bin', 65155584, 'c0516d4e20f421ee92b4ec87449f48d89ad266f39408e36ba1aca572e64a8c69'],
      ['backbone/shard-002.bin', 54345984, '9eed55b5cf23af6b88c73cd485b6bbf1fdffbbb51212511149717a858bfd35cc'],
      ['backbone/shard-003.bin', 64696832, '36847259c95af1398459616cb27ce51978e1e9993eccb675d253d91124fb98ee'],
      ['backbone/shard-004.bin', 67090688, 'cd3c788c83f4c07e38c6df3958ac743c3be6a38dea50e5109446385fcfe692ff'],
      ['backbone/shard-005.bin', 67090688, '29390aeb6bc52ea192b7d259115922cfe7599d4ca6632f8fcf29e36f6c6adfae'],
      ['backbone/shard-006.bin', 53144320, '49518efa5d4e382b9da5e4c2537589288acff9e191cbf2deabecc31694523423'],
      ['backbone/shard-007.bin', 67090688, 'e26b316ddcdde1a200529502c60359a0016888df91b7a84b5d633b354c263a68'],
      ['backbone/shard-008.bin', 67090688, '193fa3416c553b939282c30bfb0468a882a3b3f20c1177baed6155b3545a7b1a'],
      ['backbone/shard-009.bin', 67090688, 'f98db299230cebb19c3022e13c00565d1f598db00774893b1a6f2674c8b045c7'],
      ['backbone/shard-010.bin', 1184000, '75b3d78bb498e829e4a79255cf21fdf6ec59c1159869557dd887b484d13ba4e0'],
      ['zac/manifest.json', 36774, '67e7fcb7a89a216f1866cc96c5a308ef474fc6168862ca856ef51ea59fcab0ff'],
      ['zac/shard-000.bin', 6291456, '10bd894273348c1591287cf452d247d1378a41dade7d343b3daa760d9ed20aae'],
      ['zac/shard-001.bin', 75497472, '0fc3557b110124dc8d9f71900b85c39e758a000b6405134b33a7cc17ac8a03fc'],
      ['zac/shard-002.bin', 66758656, '5c54ccdde348b10fcf36029d55d54d021344b81abbcfcdc5197cba19f97013e4'],
      ['zac/shard-003.bin', 67106816, '234f64c8b089ff2b69a7fb4f2a0b3bc6167b657ea9b54298513c5fb5666c45cf'],
      ['zac/shard-004.bin', 29884152, 'c15a760b8a8164e9922fb59fd798c4295e2a31d308e3853db3d3b63ac6f1fe2e'],
      ['companions/steer.gguf', 204960, '6e8e3f86e89a09801ce083b9286f43263ec696acfaff72e25aca537aa9efa90c'],
      ['laci/index.json', 921, 'd3739d98bf8af17b7c383b39580cd0aaf753dd954059f2814d5a42cf4c4735c4'],
      ['laci/zonos3_mini_mect60k_heads.json', 7534, '5b3145a43681f69b498fa60feb2a4af74081c9e9c49ab4fc11dee7f7f6ea73da'],
      ['laci/zonos3_mini_mect60k_heads_zh.json', 7611, '1e220257fb35ce7275d34b3de2e0a140e876346d0e5ebaa7047a4eba63798347'],
      ['voices/English/Savannah_en-American_F_1.mp3', 183527, 'f8d5eaf8f6c18a0a3b452652da62d821f819d4e95f6347aa29986a503e219d14'],
      ['voices/English/Savannah_en-American_F_1.codes.npy', 6968, 'f6e450fea8fa521c6be32b64fc61f48d6f9fd8301fe5759abd2315ce6ac946fb'],
      ['voices/English/Savannah_en-American_F_1.embedding.npy', 896, 'dd81587e66f96fb62da47ef13d5d867de464ca386a83f01b4403cdd19629ca6c'],
      ['voices/English/Wyatt_en-American_M_1.ogg', 147400, '92c17f6eff4c9612ece96f0efae6f74f8e6b381f8c851ce739cdf0854a5a5831'],
      ['voices/English/Wyatt_en-American_M_1.codes.npy', 10248, '7a854f9b66eefa9203a9f752c2a1ec808345b4d72ac34f8547ee776c58e4b72f'],
      ['voices/English/Wyatt_en-American_M_1.embedding.npy', 896, 'b39d377b653ebaca6bbd4ecd13c382fe16d81f0cfae27217d9b626e5589a0511'],
      ['voices/French/Gaspard_fr_M_1.mp3', 303899, 'b353c4f7cccb9ffd335dde8428cae212373db2cf9c7018afc22cbb8f3d6c949a'],
      ['voices/French/Gaspard_fr_M_1.codes.npy', 11488, '34293ea302d3a47c17ab2f8514fb3a3354dc4ad695581d9b2f93fb37476ee1f7'],
      ['voices/French/Gaspard_fr_M_1.embedding.npy', 896, '6e19a9a545af6a263c00b997368d8396ff8abc761b53dce2a6d4df735f0766e9'],
      ['voices/German/Liesel_de_F_1.mp3', 182273, '1a8909ca74065967d74534f438fcd15b770fc2ec55d2cbe217836a720cfff091'],
      ['voices/German/Liesel_de_F_1.codes.npy', 6928, '6952aa3383e1181610b3b88115ff2fa20a2a2da0686c9b19f2cf0f57f96ab92e'],
      ['voices/German/Liesel_de_F_1.embedding.npy', 896, '2d44e40f8c1f43fcabaabf301e14bfc48325bf4596cb04e076d662d8b2724c5d'],
      ['voices/German/Wolfgang_de_M_1.mp3', 196483, '5ca32af842970e58c2769f1a191438f44b36e721071e058ed51a8c2febb2f261'],
      ['voices/German/Wolfgang_de_M_1.codes.npy', 7488, '553a4dd74cc650ea333c49033f5b459e1faa7244cfa4185862cce1a223fe41e1'],
      ['voices/German/Wolfgang_de_M_1.embedding.npy', 896, '3a0e305b2789f79b843d96628b275b5d8f3f877f89c80e87fe57bf6078901467'],
      ['voices/Hindi/Ananya_hi_F_1.wav', 1123124, '4c0417c4f1a76d3290281c932a35b5b25b8e4cfe9acb328e24abf68b7f232840'],
      ['voices/Hindi/Ananya_hi_F_1.codes.npy', 7768, '85288fd646bb836b2424faad617d13f311c4ce129a48d7f9577bbfe29df9aa5b'],
      ['voices/Hindi/Ananya_hi_F_1.embedding.npy', 896, 'f7acf756273d86131de701d51b25a7e0b3323d724b7e98a0c890fcf176f85a14'],
      ['voices/Hindi/Arjun_hi_M_1.wav', 1029044, '760b13421993d4d453cf9c3ce789da2425922c54a483a1e1d2daff3a226a6043'],
      ['voices/Hindi/Arjun_hi_M_1.codes.npy', 7128, 'dec52799002595008cf710381b5eb5f2acf0edd82fb28636c1bbef4aba9df618'],
      ['voices/Hindi/Arjun_hi_M_1.embedding.npy', 896, '9cb0eb4cc81b79acadedb173e1fbbc0203bf71ea9ae66e56bd76393386f25815'],
      ['voices/Italian/Ginevra_it_F_1.mp3', 179347, '8dc9a8ebaa97b6c9a32aab707f1384a37d275e9a001029fedbfe7897a92514d9'],
      ['voices/Italian/Ginevra_it_F_1.codes.npy', 6808, '91e5f1a6ccc71d55840e4277a4f00c900e01e446e956949a5651c2e5657f2d4f'],
      ['voices/Italian/Ginevra_it_F_1.embedding.npy', 896, '950ecf44f57fd053effd83c65f7f35059df0dcd1bb99dbc197b6649507171621'],
      ['voices/Italian/Lorenzo_it_M_1.mp3', 196483, 'be0f69f123a15d1c7c1100abf94c6f1c649034f16239f2926a87f20550d2ebcb'],
      ['voices/Italian/Lorenzo_it_M_1.codes.npy', 7488, 'e25cc35719d796ba7ace4a0ec563d159cfe31e978f78098b126b2a8c7f3fbc02'],
      ['voices/Italian/Lorenzo_it_M_1.embedding.npy', 896, 'a355bb33b907130985b74eae3fa05e4aa19d7fe7233f26c0416afad0726c2367'],
      ['voices/Korean/Minjun_ko_M_1.wav', 1052564, 'c1c1e59241314afe001d565ab4e0c92224f598f6bbc1e4aaaac2ce5b036d16aa'],
      ['voices/Korean/Minjun_ko_M_1.codes.npy', 7288, '2b40a0d108b5188be2fb8695eb0f28b5a6f16c4dd485fba4ab82876b46e79522'],
      ['voices/Korean/Minjun_ko_M_1.embedding.npy', 896, 'ab3d9c60c3f36080fd7e9eebd20c8ece42059236dd83f19980e5e4dbca94fc4e'],
      ['voices/Korean/Seoyeon_ko_F_1.wav', 1017284, '558801500e68ee38fabca81c12fe2f7ec763e989e94430b3573be3df2e0ebf30'],
      ['voices/Korean/Seoyeon_ko_F_1.codes.npy', 7048, 'd6ca0cb788e610d56b02824108aa7c54e115bdab1eaeca81330b1475f6de9d15'],
      ['voices/Korean/Seoyeon_ko_F_1.embedding.npy', 896, 'dddb6aa68c3febe83ca656c959f4d78246c72e011cde72c3745d1a46a37d8345'],
      ['voices/Mandarin Chinese/Haoran_zh-energetic_M_1.mp3', 173914, 'ddd027b458401d46f893d51e42cbd0c7d9634592a7401a43127c1a639215d6be'],
      ['voices/Mandarin Chinese/Haoran_zh-energetic_M_1.codes.npy', 6608, '033e6e1acb03cacf2dc9278f752c43774224747e3aa91882113422ab35dbfbb6'],
      ['voices/Mandarin Chinese/Haoran_zh-energetic_M_1.embedding.npy', 896, 'b056f91bcbf4ffda432459f8c6a80b37cdc98cd82fd296e29cf2584325809c6c'],
      ['voices/Mandarin Chinese/Meilin_zh-energetic_F_1.wav', 993764, '4200f7e397be1ff2a5dac9169daba8338af911e12cf47e925999016d65969612'],
      ['voices/Mandarin Chinese/Meilin_zh-energetic_F_1.codes.npy', 6888, '8a3b3aef695ca75788eea98d94d8580d2147c783f427e08cf4ed2d66ecf5c4c6'],
      ['voices/Mandarin Chinese/Meilin_zh-energetic_F_1.embedding.npy', 896, '8430a2852291d874f327666d05bd15ee854a009cc54b9d3cdba9005d6bc7f59b'],
      ['voices/Portuguese/Leonor_pt_F_1.wav', 1076084, '4cb21b761a7c808b2552451485ca14b32529b68294ef4b478c96665cabc8fcd1'],
      ['voices/Portuguese/Leonor_pt_F_1.codes.npy', 7448, '56f4c8d2d6f856305e250966710fa7669244ef1d86ffd82659ade969755c7f88'],
      ['voices/Portuguese/Leonor_pt_F_1.embedding.npy', 896, 'c4074805d713ac20444253f1b98f814b7f27c43b6ab29bb2f0feeaaae8f7e4b2'],
      ['voices/Portuguese/Thiago_pt_M_1.wav', 1281884, 'c2c02110a5f10765a9bf9c533a6cbf25bb39fca3bf23023f58b70a3a67fe89d2'],
      ['voices/Portuguese/Thiago_pt_M_1.codes.npy', 8848, 'b63efbc88127b88ad89740eed377a0f1600c4e2ae0deb030e574f8b7b9c6c667'],
      ['voices/Portuguese/Thiago_pt_M_1.embedding.npy', 896, 'fd1eee487091ef60636fe08cbafc15133c34a3f697629e1057e749c5b9893dc0'],
      ['voices/Spanish/Rodrigo_es_M_1.wav', 923204, '2559c50978b50ad660b82528558047a684b1ff6d3c91dd59691a3c0c13c4eaf5'],
      ['voices/Spanish/Rodrigo_es_M_1.codes.npy', 6408, '1d6ff61ab49a2f3cfeb116afa80adcc33290cd5c7d7cb4c50181f4359c52b1c0'],
      ['voices/Spanish/Rodrigo_es_M_1.embedding.npy', 896, '0305b7ab40d5d4a1df07ed7aa1c164f64ede1ac4b6250fa56383b4c3ae03e1e1'],
      ['voices/Spanish/Ximena_es_F_1.wav', 1152524, '6b029ff5ef03907d401d92d9fe037d14ea6eb363c0d4e78512fc13c7b6eedfc0'],
      ['voices/Spanish/Ximena_es_F_1.codes.npy', 7968, 'b571c52d7543867bb2299e0626cea9d6f6c6c9a3bffabc85570baf08897dafb9'],
      ['voices/Spanish/Ximena_es_F_1.embedding.npy', 896, 'b9cc1284c52003705619b37f2c25c59e170d2c70650af39e5692b2fe91782bd6'],
      ['voices/Telugu/Chaitanya_te_M_1.wav', 917324, '327c73a145533f1cb874736e9194048a22a43a10e74c7b9b8c354306068c54b0'],
      ['voices/Telugu/Chaitanya_te_M_1.codes.npy', 6368, '7003a4812a759171470f3187955e1b5c27f37bd449eb4bc012d7ac8620d0e9f7'],
      ['voices/Telugu/Chaitanya_te_M_1.embedding.npy', 896, 'ca818012cf5656d12eb3bccdfad4086831a6a892f8e7bf2277ca11bf921e5eb7'],
      ['voices/Telugu/Sravya_te_F_1.wav', 999644, '931ba97b7fd35bd808d32e4bf082c07da1fe7a813e469336d6eeeac83e7a42a8'],
      ['voices/Telugu/Sravya_te_F_1.codes.npy', 6928, 'e938016bb413c48bb5deb0bf80515f646bd5b7374f5bfb4d616a8ba3e254f373'],
      ['voices/Telugu/Sravya_te_F_1.embedding.npy', 896, 'a62e330ccfe900dbc4caac3e57d661adf284da8c967072dbe91bab154df79c0f'],
    ],
  },
  ear: {
    v: 'b98bf438',
    base: 'https://huggingface.co/ggml-org/Qwen3-ASR-0.6B-GGUF/resolve/b98bf4381df3b400b929dcaff0dc83b6dafe221b/',
    files: [
      ['Qwen3-ASR-0.6B-Q8_0.gguf', 804749536, '05c9e10cecb37f6fc0cac0e786195dba82f12c15021f0b8a09473dbf3b6f090d'],
      ['mmproj-Qwen3-ASR-0.6B-Q8_0.gguf', 214392544, '3b5e371a03e7d14bc1b5a66f38ff3c5eec3a99b3f96deb72b3814da9adafb16d'],
    ],
  },
};
const PACK_OK = '.ok'; // 다 받아 맞춰 본 표시 — 안에 그 자료의 판(v)

async function packDir(id, create = false) {
  const root = await navigator.storage.getDirectory();
  return (await root.getDirectoryHandle('packs', { create })).getDirectoryHandle(id, { create });
}

// packs/<id>/<경로> 의 파일 손잡이(create 가 아니고 없으면 null)
async function packHandle(id, rel, create = false) {
  try {
    let d = await packDir(id, create);
    const parts = rel.split('/');
    for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p, { create });
    return await d.getFileHandle(parts[parts.length - 1], { create });
  } catch (e) {
    if (create) throw e;
    return null;
  }
}
async function packFile(id, rel) {
  const h = await packHandle(id, rel);
  return h ? h.getFile() : null;
}

// 얼마나 받아 두었나 → { total, have, ready }
async function packInfo(id) {
  const p = LZK_PACKS[id];
  const total = p.files.reduce((s, f) => s + f[1], 0);
  const ok = await packFile(id, PACK_OK);
  if (ok && (await ok.text()) === p.v) return { total, have: total, ready: true };
  let have = 0;
  for (const [rel, size] of p.files) {
    const f = await packFile(id, rel);
    if (f) have += Math.min(size, f.size);
  }
  return { total, have, ready: false };
}

async function packDelete(id) {
  try {
    const root = await navigator.storage.getDirectory();
    await (await root.getDirectoryHandle('packs')).removeEntry(id, { recursive: true });
  } catch (e) {
    if (e && e.name !== 'NotFoundError') throw e;
  }
}
