# 쇼츠 대본 품질 판정기

쇼더스에서 생성한 대본을 원문과 함께 입력하면 렌더링 전에 **통과 / 보류**와 항목별 근거를 JSON으로 출력합니다. 길이는 코드가 계산하고, 원문 충실도·핵심 내용·흐름은 모델이 판단합니다.

## 실행

Python 3.10 이상이 필요합니다. 별도의 패키지 설치는 필요 없습니다.

```sh
python3 judge.py cases/v0.1.0/shortus-001.json --rules-only
python3 -m unittest discover -s tests -v
```

실제 쇼더스 대본 예시에서 21.1초가 계산되고, 목표 30~45초를 벗어나 `보류`가 나옵니다. `--rules-only`에서는 의미 항목이 `unknown`입니다.

전체 평가를 실행하려면 환경에 `OPENAI_API_KEY`와 JSON 모드를 지원하는 `SHORTUS_JUDGE_MODEL`을 설정합니다. 모델을 재현할 때는 스냅샷 ID를 설정하세요. 이 모드는 원문과 대본 문장을 OpenAI API에 전송합니다. 아래 예시는 가상 도서관 공지입니다.

```sh
python3 judge.py cases/v0.1.0/demo-pass.json
```

입력은 `case_id`, 선택 필드 `source_text`, 순서대로 배열한 `sections`입니다. 각 섹션에는 `text`와 가능한 경우 `duration_seconds`를 넣습니다. 읽는 법이 자막과 다르면 이 버전의 `text`에는 평가하려는 실제 내레이션 문장을 넣습니다. `role`은 기록용입니다. 출력의 `policy_version`, `model`, `input_sha256`으로 평가에 사용한 기준과 입력을 식별할 수 있습니다. 입력 오류의 종료 코드는 2이며, 평가 결과가 보류여도 출력에 성공하면 종료 코드는 0입니다.

## 제출 자료

| 자료 | 내용 |
|---|---|
| [평가 설계와 검증](docs/versions/v0.1.0.md) | 좋은 대본의 기준 → 자동 판정 → 검증 결과 및 한계 |
| [결정 기록](docs/decisions/README.md) | 판단을 내린 순서, 근거, 변경 이력, 작업 시간 |
| [검증 입력과 결과](cases/v0.1.0/) | 실제 쇼더스 대본, 기대값, 규칙 실행 결과, 가상 입력 |
