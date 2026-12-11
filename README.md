# 쇼츠 대본 품질 판정기

쇼더스에서 생성한 대본을 영상 렌더링 전에 검토하는 로컬 웹 앱입니다. 원문 충실도, 핵심 전달, 대본의 명료성을 각각 충족 또는 미충족으로 표시하고 판정 근거를 보여줍니다. 원문이 없으면 대본의 명료성만 평가합니다. 판정 근거에 표시된 인용은 원문·대본의 실제 발췌와 서버에서 대조합니다. 의미가 같은지는 모델이 판단합니다.

## 실행

기본 실행에는 Node.js와 로그인한 Codex CLI가 필요합니다. Node.js v23.10.0에서 확인했으며, 직접 사용하는 외부 패키지는 기사 HTML 분석용 `parse5` 하나입니다.

```sh
npm ci
codex login status
node server.mjs
```

브라우저에서 `http://127.0.0.1:3000`을 엽니다. 원문과 쇼더스의 장면별 대본을 순서대로 붙여넣고 **판정하기**를 누릅니다. 원문 칸에 기사 링크를 넣으면 본문을 자동으로 가져옵니다. 본문을 가져오지 못하면 화면에서 오류를 안내하므로 기사 글을 직접 붙여넣을 수 있습니다. 대본은 텍스트로 입력합니다.

기본 설정은 서버를 실행하는 계정의 Codex CLI 로그인 세션을 사용합니다. 입력 내용은 모델 처리에 전달되며 계정의 사용 한도가 적용됩니다.

### OpenAI 호환 API로 실행

먼저 `npm ci`로 의존성을 설치합니다. Codex CLI 대신 OpenAI의 Chat Completions API나 같은 요청 형식을 지원하는 서버를 사용할 수 있습니다. `LLM_CHAT_URL`은 전체 엔드포인트 주소, `LLM_MODEL`은 JSON 모드(`response_format: {"type":"json_object"}`)를 지원하는 모델 ID입니다. `LLM_API_KEY`는 API가 Bearer 인증을 요구할 때 설정합니다.

```sh
export LLM_CHAT_URL='https://api.openai.com/v1/chat/completions'
export LLM_MODEL='사용할-모델-ID'
export LLM_API_KEY='발급받은-API-키'
node server.mjs
```

## 테스트

```sh
node --test tests/web.test.mjs
```

로컬 모의 모델로 화면 리소스 제공, 판정 API, 평가 항목에 전달하는 입력 분리, 잘못된 입력 처리와 인용의 출처·존재 확인을 검사합니다. 잘못된 인용이 있으면 해당 항목의 판정값을 표시하지 않습니다. 실제 모델 결과는 검증 사례의 기대 판정과 대조합니다. [v0.2.0의 기존 QA 집계](docs/versions/v0.2.0.md)는 인용대조 기능을 추가하기 전에 실행한 결과입니다.

## 제출 자료

| 자료 | 내용 |
|---|---|
| [현재 웹 판정기 설계와 검증](docs/versions/v0.2.0.md) | 좋은 대본의 기준, 자동 판정 방식, 검증 결과 |
| [결정 기록](docs/decisions/README.md) | 평가 기준과 판단 근거, 변경 이력, 작업 시간 |
| [검증 사례](cases/) | 원문과 대본, 기대 판정, 모델 판정 결과 |
| [이전 버전 v0.1.0](docs/versions/v0.1.0.md) | 초기 Python CLI 설계 및 검증 기록 |

## 이전 초안

Python CLI의 실행 결과와 당시의 길이·종합 판정 설계는 [v0.1.0 문서](docs/versions/v0.1.0.md)에 남겼습니다.
