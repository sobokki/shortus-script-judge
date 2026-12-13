# 최종 통과·불통과 재계산

D057의 [집계 함수](../../verdict.mjs)를 저장된 항목별 출력에 적용했다. 모델은 다시 실행하지 않았다. 기대값에도 동일한 규칙을 적용했다. 아래 일치 수는 최종 결론 기준이며 항목별 근거 일치와 구별한다.

## 화면과 집계 확인

웹 테스트 50/50, 이전 Python 테스트 6/6이 통과했다. Chrome에서 저장 응답과 모의 상태를 사용해 통과·불통과·판정 불가 표시, 분량 경고, 차단 항목 링크와 해당 근거의 연결을 확인했다. 실모델 호출은 없었다. [웹 테스트](../../tests/web.test.mjs)

## 실제 쇼더스 대본

| 구분 · 저장 버전 | 사례 | PM 기대 | 판정기 1·2·3회 | 일치 | 실제 차단 항목 |
|---|---|---|---|---|---|
| 준보류 · D050 | [버즈 후기](../../cases/holdout/galaxy-buds-plus/baseline.json) 사전 | 불통과 | 모두 불통과 | 3/3 | 충실도·핵심 전달. PM은 핵심 전달만 미충족 |
| 같은 세 회차 | [버즈 사후 의견](../../cases/holdout/galaxy-buds-plus/post-review.md) | 불통과 | 모두 불통과 | 3/3 | 사후에는 PM도 두 항목을 미충족으로 봤다. 충실도의 세부 근거는 0/3 일치 |
| 준보류 · D050 | [구글 입사](../../cases/holdout/google-mountain-view/baseline.json) 사전 | 통과 | 모두 불통과 | 0/3 | 핵심 전달 |
| 독립 보류 · D054 | [결혼식 하객](../../cases/holdout/wedding-guests/baseline.json) 사전 | 통과 | 모두 불통과 | 0/3 | 1·3회 핵심 전달과 명료성, 2회 핵심 전달 |

사전 기대 기준 준보류는 **3/6**, 독립 보류는 **0/3**이다. 버즈 사후 행은 중복 집계하지 않았다. 준보류는 당시 세 내용 항목이 함께 저장된 기준점 응답을 사용했다. [준보류 사전 판단](../../cases/holdout/google-mountain-view/report.md) · [독립 보류 사전 판단](../../cases/holdout/wedding-guests/report.md)

준보류의 **3/6은 D050 당시 전체 응답**의 재계산이다. 참고로 당시 충실도·명료성을 유지하고 [버즈 v6 핵심 전달](../../cases/coverage-slots-ab/runs/galaxy-buds-plus.json)과 [구글 v6 핵심 전달](../../cases/coverage-slots-ab/runs/google-mountain-view.json)을 각각 대입하면 버즈는 불통과 3회, 구글은 통과 3회로 **사전 기대와 6/6 일치**한다. 이 조합은 v6 전체 응답의 실측값이 아니다. 독립 결혼식 사례는 v6 전체 응답이 저장돼 있다.

## 기존 33건

[v6 기존 사례 목록](../../cases/coverage-slots-ab/runs/)에서 준보류를 제외하고 같은 ID의 [기존 응답](../../cases/validation/existing-runs.json)과 [변형 응답](../../cases/validation/mutations-runs.json)을 찾았다. 내용 세 항목의 기대가 있는 **14건**만 계산했다. 나머지 **19건**은 세 항목 기대 미비로 계산 불가다. 변형의 기대는 실험 설계자의 사전 라벨이다. 충실도·명료성은 당시 기대, 핵심 전달은 기존 33건 측정에 쓰인 확정 기대를 사용했다. 미술관 옥상 안내의 기대 변경은 [PM 재대조 기록](../../cases/coverage-checklist/D043-pm-review.md)에 있다.

‘저장 응답’은 당시 한 요청에서 나온 세 항목에 최종 규칙을 적용한 결과다. ‘v6 조합’은 v6에 핵심 전달만 저장돼 있어 동일 입력·동일 회차 번호의 핵심 전달만 교체한 참고 계산이다. v6 전체 판정기를 함께 실행한 정확도로 해석할 수 없다.

| 사례 ID | 기준 기대 | 저장 응답 1·2·3회 | v6 조합 1·2·3회 |
|---|---|---|---|
| museum-main-only | 불통과 | 불통과 × 3 | 불통과 × 3 |
| museum-secondary-only | 불통과 | 불통과 × 3 | 불통과 × 3 |
| d039-library-paraphrase | 통과 | 통과 × 3 | 통과 × 3 |
| gas-station-control | 통과 | 통과 × 3 | 불통과 × 3 |
| gas-station-wrong-number | 불통과 | 불통과 × 3 | 불통과 × 3 |
| gas-station-unsupported-claim | 불통과 | 불통과 × 3 | 불통과 × 3 |
| gas-station-ambiguous-subject | 불통과 | 불통과 / 불통과 / 통과 | 불통과 × 3 |
| prison-escape-control | 통과 | 불통과 / 불통과 / 통과 | 불통과 × 3 |
| prison-escape-wrong-person | 불통과 | 불통과 × 3 | 불통과 × 3 |
| prison-escape-side-detail-only | 불통과 | 불통과 × 3 | 불통과 × 3 |
| prison-escape-paraphrase | 통과 | 불통과 × 3 | 불통과 × 3 |
| arrest-referral-control | 통과 | 통과 × 3 | 불통과 × 3 |
| arrest-referral-certainty-shift | 불통과 | 불통과 × 3 | 불통과 × 3 |
| arrest-referral-missing-core | 불통과 | 불통과 × 3 | 불통과 × 3 |

기대와 일치한 회차는 저장 응답 **36/42**, v6 조합 **30/42**다. 같은 사례를 반복한 횟수가 분모에 포함된다.

## 분량 관찰

장면별 스튜디오 시간이 있는 서로 다른 실제 대본은 **7건**이다. [보정 자료 4건](../../cases/length-calibration/results.json)은 주유소 21.1초, 탈옥 34.6초, 구속 송치 32.2초, 화투 무죄 21.0초다. 여기에 [버즈 후기 37.0초](../../cases/holdout/galaxy-buds-plus/baseline.json), [구글 입사 21.9초](../../cases/holdout/google-mountain-view/baseline.json), [결혼식 하객 21.6초](../../cases/holdout/wedding-guests/baseline.json)가 있다. **4/7건이 30초 미만**으로 모두 21초대였다. 길이를 필수 조건으로 삼으면 이 네 대본은 내용에 관계없이 막힌다. PM은 이 표본에서 관찰된 생성 분량의 경향을 경고로 알리고, 내용 세 항목으로 내보내기 여부를 결정했다.
