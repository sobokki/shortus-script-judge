# 쇼츠 대본 품질 판정기

쇼더스가 생성한 대본을 영상 렌더링 전에 검토하는 로컬 웹 앱입니다.

원문 충실도·핵심 전달·대본의 명료성을 판정하고, 근거에 쓴 인용은 실제 입력과 대조합니다.

장면을 나누어 입력하면 첫 장면의 훅과 불필요한 반복을 진단하며, 분량은 표시 시간을 합산하거나 대본으로 추정합니다.

## 설치 및 실행

Node.js와 npm이 필요합니다. Node.js v23.10.0에서 확인했으며 외부 런타임 패키지는 기사 HTML을 분석하는 `parse5` 하나입니다.

터미널에서 저장소를 복제하고 의존성을 설치합니다. 테스트는 모의 모델을 사용하므로 모델 로그인이나 API 키 없이 실행됩니다.

```sh
git clone https://github.com/sobokki/shortus-script-judge.git
cd shortus-script-judge
npm ci
node --test tests/web.test.mjs public/result-view.test.mjs
```

실제 판정에는 **Codex CLI, Claude Code CLI, 호환 HTTP API 중 하나**가 필요합니다. 아래에서 본인이 사용할 수 있는 방식 하나를 선택한 뒤, 터미널에 출력된 주소를 브라우저에서 엽니다. CLI는 실행하는 사람의 컴퓨터에 설치하며 본인 계정의 모델 이용 권한이 필요합니다.

### Codex CLI로 실행

Codex를 처음 쓰면 공식 안내에 따라 설치하고 로그인합니다. 이미 로그인했다면 첫 줄은 건너뜁니다. [Codex 설치 안내](https://developers.openai.com/codex/cli/)

```sh
codex login
codex login status
node server.mjs codex
```

### Claude Code CLI로 실행

Claude Code를 처음 쓰면 공식 안내에 따라 설치하고 로그인합니다. 이미 로그인했다면 첫 줄은 건너뜁니다. Codex 설치나 OpenAI API 키는 필요하지 않습니다. [Claude Code 설치 안내](https://code.claude.com/docs/en/overview) · [로그인 명령](https://code.claude.com/docs/en/cli-reference)

```sh
claude auth login
claude auth status
node server.mjs claude
```

두 CLI는 같은 판정 기준을 사용합니다. 기존 제출 문서의 정확도 수치는 Codex로 측정했습니다. 모델에 따라 같은 대본의 판정이 달라질 수 있습니다.

### 대체 실행 · OpenAI 호환 HTTP API

CLI 설치 없이 Chat Completions 호환 API를 사용할 수 있습니다. 아래 환경변수 예시는 macOS·Linux 셸 기준입니다. 전체 엔드포인트 주소를 `LLM_CHAT_URL`에, JSON 모드(`response_format: {"type":"json_object"}`)를 지원하는 모델 ID를 `LLM_MODEL`에 설정합니다. 인증이 필요한 API에는 발급받은 키를 `LLM_API_KEY`로 전달합니다.

```sh
export LLM_CHAT_URL='https://api.openai.com/v1/chat/completions'
export LLM_MODEL='사용할-모델-ID'
export LLM_API_KEY='발급받은-API-키'
node server.mjs
```

`EADDRINUSE`가 나오면 `PORT=0 node server.mjs`로 실행하고 터미널에 출력된 주소를 여세요. Claude를 선택한 경우에는 `PORT=0 node server.mjs claude`를 사용합니다.

### 판정하기

브라우저에서 `http://127.0.0.1:3000`을 열고 원문과 대본을 넣은 뒤 **판정하기**를 누릅니다. 기사 링크를 넣으면 본문을 자동으로 가져옵니다. 본문을 가져오지 못하면 기사 글을 직접 붙여넣습니다.

대본은 한 칸에 빈 줄로 장면을 나누어 붙여넣거나 장면별 칸에 입력합니다. 장면 시간이 있으면 각 장면 앞에 `[4.4초]`처럼 붙입니다. 현재 핵심 전달의 자동 판정은 원문의 **첫 번째 대표 핵심 한 개**를 대본이 전하는지 확인합니다. 비중이 같은 두 번째 소식과 의미를 바꾸는 조건은 화면의 **편집자 확인 목록**에 따로 표시하며 자동 통과·불통과에는 반영하지 않습니다. 원문 유형이나 대표 핵심을 확인하기 어려우면 검토 필요 사유를 표시합니다. 입력 내용은 선택한 모델 처리 경로에 전달됩니다. [이 선택의 장단점과 검증](docs/validation/coverage-primary.md)

판정 중에는 예상 시간에 따른 진행 막대가 90%에서 응답을 기다립니다. 결과 맨 위에 통과/불통과를 표시합니다. 원문 충실도·핵심 전달·명료성이 모두 충족이면 통과하며, 분량·훅·반복은 경고로 표시합니다. **통과해도 편집자 확인 목록의 누락 여부를 확인하세요.**
모델 응답이 느리면 판정 불가가 표시될 수 있어요. 다시 시도해 주세요.

### 바로 시험할 예시

원문 칸에 `https://www.yna.co.kr/view/AKR20261210145600065`를 넣습니다. **한 번에 붙여넣기**를 선택하고 아래 네 장면을 빈 줄까지 복사한 뒤 **판정하기**를 누릅니다. [장면별 대사와 시간 기록](cases/length-calibration/shortus-003-referral.json)

```text
[6.4초] 아버지가 숨진 뒤 20여 일 동안 아들은 지인들에게 아버지인 척 답장을 보냈어요.

[9.4초] 인천 서부경찰서는 수면제가 든 음료를 마시게 해 아버지를 살해하고 시신을 유기한 30대 남성 A씨를 구속 송치했습니다.

[9.3초] A씨는 사망 확인 후 시신을 침낭에 넣어 베란다에 방치하고 아버지 계좌에서 1천100만원을 이체해 생활비로 썼습니다.

[7.1초] 경찰은 A씨에게 거액의 채무가 있는 점을 고려해 재산을 노린 강도살인 혐의를 적용했습니다.
```

6개 항목과 분량 32.2초(측정)이 표시됩니다.

## 제출 자료

| 자료 | 내용 |
|---|---|
| [현재 웹 판정기 설계](docs/versions/v0.2.0.md) | 좋은 대본의 기준, 항목별 판정 방식, 검증 방법과 한계 |
| [검증 보고서](docs/validation/) | 내용 판정 기준의 변경 전후 비교, 모의·실모델 검증, 보류 사례 |
| [검증 사례와 실행 결과](cases/) | 원문·대본, 기대 판정, 회차별 출력 |
| [시간순 결정 기록](docs/decisions/README.md) | 결정의 근거와 변경 이력, 작업 시간 |
| [이전 초안 v0.1.0](docs/versions/v0.1.0.md) | 초기 Python CLI의 설계와 검증 |
