# 멀티 번역기 (Multi Translator)

외국어를 **내 언어로 보여 주고**, 내 언어로 쓴 말을 **30개 언어로 바꿔 주는** 무료 크롬 확장입니다. 내 언어는 31개 언어 중에서 고릅니다.

**→ [크롬 웹스토어에서 설치하기](https://chromewebstore.google.com/detail/ohbehckmepbfkpccihmedbnbmmiofcam)** — 이것 하나만 설치하면 됩니다. Tampermonkey(몽키) 같은 다른 확장은 필요 없습니다.

*[English below](#english)*

## 시작하기

1. [크롬 웹스토어](https://chromewebstore.google.com/detail/ohbehckmepbfkpccihmedbnbmmiofcam)에서 **Chrome에 추가**를 누릅니다.
2. 크롬에서 쓰는 언어가 '내 언어'가 됩니다. 바꾸려면 확장 아이콘 🧩 → **멀티 번역기** → **내 언어**에서 고릅니다.
3. 이미 열려 있던 페이지는 새로 고치고, 영상·채팅·쇼핑몰을 그냥 엽니다.

API 키도 회원 가입도 필요 없습니다. 새 판은 크롬이 알아서 받습니다.

## 할 수 있는 것

| 어디서 | 무엇을 |
|---|---|
| **영상** — 유튜브·틱톡·유쿠, 웹 영상 | 외국어 영상에 내 언어 자막이 나옵니다. 자막이 없는 유튜브 영상은 컴퓨터가 소리를 듣고 자막을 만들 수 있고(21개 언어), 번역을 목소리로 읽어 줄 수도 있습니다(24개 언어). 둘 다 무료이고 한 번만 내려받습니다(각각 약 1GB). |
| **채팅** — messenger.com | 받은 글 아래에 내 언어로 뜻이 나옵니다. 내 언어로 쓰고 Enter 를 누르면 상대 언어로 보냅니다. |
| **쇼핑몰** — 쇼피 11개국, 라자다 6개국 | 내 언어로 검색하면 그 나라 말로 바꿔 찾고, 상품 이름과 사진 속 글자를 내 언어로 보여 줍니다. |
| **다른 사이트의 입력칸** | 외국어 페이지에서 내 언어로 쓰고 Enter 를 누르면 그 페이지 언어로 바뀝니다. '번역' 단추에서 언어를 고르면 어느 사이트에서든 그 언어로 바꿉니다. |
| **윈도우 프로그램** — [번역 도우미](#번역-도우미-윈도우-선택) 필요 | LINE PC 대화를 옮기고, 아무 프로그램에서나 Ctrl + Alt + K 를 누르면 화면의 글자를 내 언어로 바꿔 보여 줍니다. |

쇼핑몰이 아닌 사이트의 **페이지 전체 번역은 하지 않습니다.** 그것은 크롬에 들어 있는 자동번역이 더 빠릅니다.

## 쓰는 법

**입력칸과 검색** — 내 언어로 쓰고 Enter 를 누르면 글자가 외국어로 바뀝니다. 확인하고 Enter 를 한 번 더 누르면 검색됩니다. 한 번에 바로 검색하려면 확장 창에서 **검색할 때 바뀐 검색어 확인**을 끄세요.

**단추** — 페이지 오른쪽 아래에 두 개가 있습니다. 끌어서 옮길 수 있습니다.

- **한** — 설정 창
- **번역** — 바꿀 언어 고르기. 고른 언어를 한 번 더 누르면 꺼집니다.

**언어를 고르지 않았는데 '→ EN' 같은 단추가 나올 때** — 외국어 페이지로 보고 그 페이지 언어로 바꿔 주겠다는 표시입니다. 원하지 않으면 설정에서 **외국어 페이지에서는 입력칸에 쓴 내 언어를 그 페이지 언어로 바꾸기**를 끄세요. 한국어 사이트인데 영어 페이지로 잘못 알던 문제는 1.39.5에서 고쳤습니다.

**영상** — 처음 틀면 자막을 준비하는 데 2초쯤 걸립니다. 재생 막대의 작은 단추에서 자막을 끄거나 크기와 목소리를 고릅니다.

**번역이 이상할 때** — 설정 창 맨 아래 **문제 알리기 · 번역이 이상해요**에 적어 주세요. 저절로 보내는 것은 없고, 보낼 글을 먼저 보여 줍니다.

## 번역 도우미 (윈도우, 선택)

크롬 밖의 프로그램까지 옮기는 별도의 무료 프로그램입니다. 없어도 확장의 나머지 기능은 모두 됩니다.

- LINE PC: 받은 말을 내 언어로 보여 주고, 내가 쓴 말을 상대 언어로 바꿔 보냅니다.
- 아무 프로그램: **Ctrl + Alt + K** 를 누르면 화면 글자를 그 자리에 내 언어로 보여 줍니다. 한 번 더 누르면 돌아갑니다.
- 화면에 박힌 영상 자막 읽기, 크롬 실시간 자막 옮기기에도 씁니다.

**설치** — 확장 아이콘 → **번역 도우미 받기 (GitHub)** 로 받은 파일을 실행합니다. 또는 PowerShell 에 아래 한 줄을 붙여 넣습니다. 관리자 권한은 필요 없습니다.

```powershell
irm https://raw.githubusercontent.com/wotjq2/th-korean/main/line-helper/install.ps1 | iex
```

새 판은 6시간마다 확인해 스스로 받습니다. 켜고 끄는 단추는 확장 창에 있습니다.

## 개인정보

개발자는 서버를 두지 않으며 사용자 정보를 모으지 않습니다. 번역할 글은 구글 번역으로 보냅니다. 자세한 내용은 [PRIVACY.md](PRIVACY.md)에 있습니다.

## English

**Multi Translator** is a free Chrome extension that shows foreign languages in your own language and turns what you write into 30 other languages. Choose your language from 31.

**→ [Install from the Chrome Web Store](https://chromewebstore.google.com/detail/ohbehckmepbfkpccihmedbnbmmiofcam)** — nothing else is needed: no Tampermonkey, no API key, no account.

- **Videos** — subtitles in your language on YouTube, TikTok, Youku and other web videos.
- **Chat** — on messenger.com, the meaning appears under each message, and what you write is sent in the other person's language.
- **Shopping** — search Shopee (11 countries) and Lazada (6 countries) in your language and read product names in it.
- **Any other site** — write in your language, press Enter, and the text changes to the language of the page or the one you pick.
- **Windows programs (optional)** — the separate Translation Helper covers LINE for PC, and Ctrl + Alt + K translates the text of any program on screen.

To change your language: extension icon 🧩 → Multi Translator → **My language**. Privacy: [PRIVACY.en.md](PRIVACY.en.md).

## 사용 책임 · 자료 출처 (Disclaimer · Data sources)

번역은 틀릴 수 있습니다. 계약·돈·건강·법률처럼 중요한 일에는 절대 사용하지 마세요. 이 프로그램은 취미 생활에 약간의 도움을 주는 무료 프로그램이며, 있는 그대로 제공합니다. 사용해서 생긴 모든 불이익과 손해는 사용자 본인의 책임이며, 법이 허용하는 범위에서 개발자는 어떤 책임도 지지 않습니다. 이 내용에 동의하는 분만 사용하세요.

Translations can be wrong. Never use this program for anything important, such as contracts, money, health or legal matters. This free program is only meant to give a little help with hobbies, and it is provided “as is”. You use it entirely at your own risk: as far as the law allows, the developer accepts no liability of any kind for any loss or disadvantage that comes from using it. Use it only if you agree to this.

- 번역에 쓴 자료의 출처와 라이선스 (Data sources and licenses): https://github.com/wotjq2/th-korean-glossary/blob/main/SOURCES.md
- 확장에 든 공개 소프트웨어 (Open-source software): [licenses.txt](extension/src/local/licenses.txt)

---

# 개발 메모

여기부터는 프로그램을 고치고 올리는 사람을 위한 내용입니다.

## 구성

번역 코드는 **`th-korean.user.js` 하나**이고, 확장과 번역 도우미가 같은 파일을 씁니다. 이름이 유저스크립트 꼴인 것은 처음에 몽키용으로 만들었기 때문입니다. 확장은 `extension/src/gm.js` 가 몽키의 기능(GM_*)을 대신해서 이 파일을 고치지 않고 그대로 돌립니다.

| 파일 | 하는 일 |
|---|---|
| `th-korean.user.js` | 번역 코드 본체. 판 번호(`@version`)도 여기 |
| `extension/` | 크롬 확장 — [설치_방법.md](extension/설치_방법.md), [웹스토어_올리기.md](extension/웹스토어_올리기.md) |
| `line-helper/` | 번역 도우미(윈도우) |
| `config.json` | 원격 설정 — 칸 설명은 [config-notes.md](config-notes.md) |
| `tests/` | 고정 시험 — [tests/README.md](tests/README.md) |
| [개발_기록.md](개발_기록.md) | 태국 쇼핑몰용 몽키 스크립트 시절의 설계와 겪었던 문제 |

용어집은 이 저장소가 아니라 [`th-korean-glossary`](https://github.com/wotjq2/th-korean-glossary)에 언어마다 파일로 있습니다.

## 고친 것이 나가는 길

| 바꾼 것 | 확장(웹스토어) | 번역 도우미 |
|---|---|---|
| 코드 (`th-korean.user.js`, `extension/`) | 웹스토어 심사 뒤 크롬이 자동 업데이트 | GitHub 에 올리면 번역 코드는 20분, 도우미 프로그램은 6시간 안에 |
| `config.json` | 1시간 안에, 심사 없음 | 1시간 남짓 |
| 용어집 | 태국어 10분, 다른 언어 1시간 안에, 심사 없음 | 같음 |

그래서 자주 바뀌는 **값**은 코드가 아니라 `config.json` 과 용어집에 둡니다. `config.json` 은 칸마다 꼴을 맞춰 보고 틀린 칸만 버리므로(기본값으로) 실수해도 기능이 멈추지 않습니다. 언어 목록, 구글 번역 주소 차례, 유튜브 선택자, 쇼핑몰 더하기(`shops`), 자막 다듬기 규칙 등을 여기서 바꿉니다.

**코드를 올리는 차례**

1. `th-korean.user.js` 의 `@version` 을 올립니다. 올리지 않으면 번역 도우미가 옛 판을 계속 씁니다.
2. 시험과 스토어 zip 을 한 번에 만듭니다. 시험이 하나라도 실패하면 zip 이 나오지 않습니다.

   ```powershell
   node extension/build.js --store
   ```
3. 비공개 사본과 공개 저장소에 **둘 다** 올립니다. 공개 저장소에만 올리면 변조 감시가 울립니다.

   ```powershell
   git push private main
   ```
   ```powershell
   git push origin main
   ```
4. `extension/store/멀티번역기-<판>.zip` 을 웹스토어 대시보드에 올립니다.

## 용어집에 단어 넣기 (저장소 주인)

설정 창의 **용어집** 칸에서 언어를 고르고 `한국어=그 언어` 를 한 줄에 하나씩 적어 **저장**하면 GitHub 용어집에 바로 들어갑니다. 이미 있는 단어는 그 뜻으로 고쳐집니다.

PC마다 처음 한 번 설정 창의 **GitHub 연결**에 토큰을 넣어야 합니다. 토큰은 `th-korean-glossary` **하나에만**, 권한은 **Contents → Read and write** 만 줍니다. 이 저장소에 쓰기 권한이 있는 사람만 저장할 수 있으니, 다른 분은 **문제 알리기**로 알려 주세요.

## 보안 (저장소 구성)

번역 도우미는 이 저장소에서 코드를 자동으로 받습니다. 누가 공개 저장소의 코드를 몰래 바꾸면 그 PC들에서 돌게 되므로 저장소를 셋으로 나눴습니다. 웹스토어 확장의 코드는 스토어 심사를 거친 zip 안의 것만 돌고, GitHub 에서는 값(`config.json`·용어집)만 받습니다.

| 저장소 | 공개 | 내용 | 쓸 수 있는 것 |
|---|---|---|---|
| [`th-korean`](https://github.com/wotjq2/th-korean) | 공개 | 코드와 원격 설정 | 계정 주인만 |
| [`th-korean-glossary`](https://github.com/wotjq2/th-korean-glossary) | 공개 | 용어집 (글자 데이터뿐) | 계정 주인 + 용어집 저장용 토큰 |
| `th-korean-private` | **비공개** | `main` = `th-korean` 과 똑같은 사본, `watch` = 감시 작업 | 계정 주인만 |

- **토큰과 코드를 떼어 놓음** — 브라우저에 두는 토큰은 용어집 저장소에만 쓸 수 있습니다. 새어 나가도 바뀌는 것은 단어뿐이고, 용어집 값은 글자로만 쓰여 코드로 실행되지 않습니다.
- **변조 감시** — `th-korean-private` 가 6시간마다 공개 저장소를 사본과 파일 하나하나 비교합니다. 다르면 작업이 실패로 끝나 메일이 오고 이슈가 열립니다. 바로 확인하려면 비공개 저장소 → Actions → `공개 저장소 변조 감시` → **Run workflow**.
- **알림이 오면** — 직접 올린 것이 아니면 비공개 사본으로 공개 저장소를 되돌리고(`git push --force origin main`, 이 PC의 것이 사본과 같을 때) GitHub 비밀번호와 토큰을 바꾸세요.
- **계정 자체** — 결국 모든 것은 GitHub 계정에 달려 있습니다. 2단계 인증(2FA)을 켜 두세요.

## 예전에 몽키로 쓰던 PC

확장이 나오기 전에는 이 스크립트를 Tampermonkey 에 넣어 썼습니다. 지금은 확장을 쓰면 됩니다.

- 확장과 함께 켜 두면 번역이 두 번 붙습니다. Tampermonkey 에서 **태국 사이트 한국어** 스크립트를 끄거나 지우세요.
- 설정을 옮기려면 확장 창의 **설정 옮기기 (Tampermonkey → 여기)** 를 씁니다. 차례는 [설치_방법.md](extension/설치_방법.md)에 있습니다.
