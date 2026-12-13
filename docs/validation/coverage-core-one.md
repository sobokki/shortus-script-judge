# 핵심 하나와 의미를 바꾸는 조건만 남긴 재집계

[v7 실측 결과](#실제-v7-재실행--사후-재집계와-구분)

**채택 전 비교 실험.** 기존 자동 칸에서 정상 대본 통과는 20/48회에서 42/48회로 늘었다. 동시에 잘못된 충족이 0회에서 3회로 늘었고, 독립 보류 대본의 과잉 경보는 그대로였다. 같은 원문과 같은 대조 응답을 사용했다. 새 모델 호출, 기대값 변경, 판정기 변경은 없다.

## 무엇을 다시 셌나

분석자가 저장된 원문과 칸의 답을 읽고 대표 답 하나를 핵심으로 지정했다. 그 답의 대상·결과·확실성·이용 행동을 바꾸는 답, 또는 비중이 비슷한 두 번째 소식만 조건으로 남겼다. 같은 원문의 파생 대본에는 같은 목록을 적용했다. 제목이 별도 보관되지 않은 뉴스와 가상 입력은 저장된 첫 문장과 본문으로 판단했다. 제목을 외부에서 복원하지 않았다. **PM이 개별 원문마다 새 핵심을 채점한 실험은 아니다.**

[자동 칸](../../cases/coverage-slots-ab/runs/)과 [독립 사례](../../cases/holdout/wedding-guests/baseline.json)는 AI가 만든 답 중에서 골랐다. [D055 사람 칸](../../cases/coverage-human-slots/runs/)은 기존 수작업 참조에서 옮긴 답 중에서 골랐다. 어느 쪽도 이번 기준으로 새로 작성한 사람 정답이 아니다. 모든 회차에 저장된 답 ID·문구가 같은지 확인한 뒤, 아래 목록의 답이 전부 ‘있음’이면 충족, 하나라도 ‘없음/의미 바뀜’이면 미충족으로 다시 셌다. 포함 자료에 별도의 근거 없는 중심 주장(unsupportedClaims)은 없었다. 원문 부족·판정 불가 처리의 효과는 이번 수치에서 알 수 없다.

## 유형별 칸 재분류

같은 종류의 칸에서도 **답별로** 범주가 달라진다. 원문별 분류표에 적힌 답 ID를 각각 대조한다. 시간·범위·확실성이 핵심 답에도 들어 있으면 조건 답과 일부 겹친다. 겹치는 문구를 잘라내거나 여러 답을 하나로 합치는 의미 단위 중복 제거는 하지 않았다.

| v6 유형 | 핵심 하나 | 핵심을 바꾸는 조건 | 선택으로 처리하는 경우 |
|---|---|---|---|
| 사건·수사 | 사건 자체가 제목·도입의 요지면 event, 송치 등 조치가 요지면 action | 당사자·행위 관계, 조치가 가리키는 사건, 사실과 혐의를 구분하는 certainty. authority는 누가 결정했느냐가 조치 의미를 바꿀 때만 | 세부 기관명·전달자, 사건이 중심일 때의 후속 절차, 별도 쟁점이 아닌 부인·수색 경과 |
| 이용 안내·공지 | 주된 이용 변화 change | audience는 대상별로 행동이 달라질 때, terms는 적용일·필수 절차일 때, unchanged는 다른 대상이 계속 이용 가능한 경우. 동등한 두 번째 change도 유지 | 일반 관람객이라는 명칭, 안내를 하게 된 배경, 이미 반영된 범위의 중복 |
| 팁·방법 | 방법 method | 적용 상황 context와 효과 effect 중 생략하면 언제·무엇을 위해 쓸 방법인지 달라지는 답 | 취향, 부가 효과, 단순 배경 |
| 제품 소개 | 소개 대상 자체가 소식이면 identity, 기능·차별점이 소식이면 feature | 어느 제품인지 구분하는 정체성, 실제 이용을 제한하는 audience | 이전 이력·제작 일화·구매 권유, 별도 제한이 없는 일반 대상 |
| 의견·후기 | 대표 주장·전반 평가 claim | 양쪽 의견이 쟁점이면 동등한 반대 주장과 입장 귀속, 평가의 뜻을 바꾸는 basis. 개인 경험과 일반 사실의 구분에 필요한 attribution | 모든 장단점의 개별 사례, 구매 대상별 추천, 이전 제품명, 단순 발언 전달자 |
| 사실·결과 | 확인된 주된 결과 outcome | 점수·비교 대상·실험 범위 등 결과를 이루는 scope, 동등한 두 번째 outcome. attribution은 개인 주장인지 확인된 사실인지 달라질 때만 | 보도 출처나 전달자, 부수 직무, 부수 시각·장소 |

## 결과

모든 비율은 **회차 수**다. 각 칸은 **현재 → 제안** 순서다. 잘못된 충족/미충족은 핵심 전달의 오류다. 마지막 열만 D057 최종 판정이다.

| 칸·세트 | 미충족 검출 | 충족 통과 | 잘못된 충족 | 잘못된 미충족 | 최종 통과/불통과 기대 일치 |
|---|---:|---:|---:|---:|---:|
| 자동 · 기존 | 51/51 → 48/51 | 20/48 → 42/48 | 0 → 3 | 28 → 6 | 30/42 → 41/42 |
| 자동 · 준보류 | 3/3 → 3/3 | 3/3 → 3/3 | 0 → 0 | 0 → 0 | 6/6 → 6/6 |
| 자동 · 독립 | 대상 없음 | 0/3 → 0/3 | 0 → 0 | 3 → 3 | 0/3 → 0/3 |
| 사람 · 기존 | 48/48 → 48/48 | 31/48 → 43/48 | 0 → 0 | 17 → 5 | 39/42 → 42/42 |

기존 33건의 핵심 전달은 99회다. 최종 판정은 세 항목 기대가 있는 14건 × 3회에서만 계산했다. 충실도·명료성은 [기존](../../cases/validation/existing-runs.json)·[변형](../../cases/validation/mutations-runs.json)의 같은 ID·회차, 핵심 전달은 해당 칸 실험 결과를 사용했다. 준보류도 당시 전체 응답의 충실도·명료성과 v6 핵심 전달을 조합했다. 이 두 세트의 최종 수치는 함께 실행한 측정값이 아니다. 독립 사례는 같은 전체 응답 안에서 핵심 전달만 교체했다. D055는 기존 32건 × 3회이며 조건별 PM 기대는 그대로다. [D057 비교 기준](verdict.md) · [D055 제외 근거](coverage-human-slots.md)

**준보류 개별 결과.** 버즈는 현재·제안 모두 핵심 전달 미충족 3회, 구글은 둘 다 충족 3회다. 최종 기대는 사전 답변 기준이다. 버즈의 사후 충실도 의견을 적용해도 핵심 전달이 막아 최종 기대는 불통과로 같다.

준보류 6/6은 **최종 결론 일치**다. 버즈에서 남긴 유일한 답은 전반적 만족과 이전 QCY 사용 경험을 묶고 있어 어느 요소가 결정적이었는지 분리할 수 없다. 구글 사례에서는 PM이 핵심으로 적은 ‘실리콘밸리 구글 본사’의 장소가 선택한 원문 답의 문구에 없다. 모델이 ‘있음’의 근거로 뽑은 대본 발췌에는 마운틴뷰 본사가 등장한다. 따라서 두 결과가 맞아도 PM이 필수로 본 요소를 각각 검사했다고 볼 수 없다. [버즈 원문 답](../../cases/coverage-slots-ab/runs/galaxy-buds-plus.json) · [구글 원문 답](../../cases/coverage-slots-ab/runs/google-mountain-view.json) · [구글 PM 기대](../../cases/holdout/google-mountain-view/report.md)

## 어떤 대본에서 바뀌었나

**새로 생긴 잘못된 충족은 주유소 ‘제압 주체 모호화’ 1건, 1·2·3회 전부다.** 대본은 제압한 사람을 ‘한 사람’이라고 한다. 자동 칸은 누가 누구를 제압했는지까지 묶은 event-1을 세 번 모두 ‘있음’으로 저장했다. 기존에는 경찰 기관·조치 등의 대조가 막았지만, 이 답들을 선택으로 돌리자 제압 주체의 모호함을 다시 잡을 답이 없었다. 같은 번호의 과거 명료성 결과와 조합하면 1·2회는 불통과를 유지하고 3회는 잘못 통과한다. 실제 새 판정기를 한 요청으로 실행해 얻은 결과는 아니다. 다른 세트에서 새 잘못된 충족은 없었다. [자동 칸](../../cases/coverage-slots-ab/runs/gas-station-ambiguous-subject.json) · [주체 모호화의 원래 기대와 명료성](summary.md)

| PM 확정 경계 | 기대 | 현재 → 제안 핵심 전달 · 자동 칸 |
|---|---|---|
| [museum-main-only](../../cases/coverage-slots-ab/runs/museum-main-only.json) | 미충족 | 미충족 → 미충족 (3회 동일) |
| [museum-secondary-only](../../cases/coverage-slots-ab/runs/museum-secondary-only.json) | 미충족 | 미충족 → 미충족 (3회 동일) |
| [museum-availability-rooftop-only](../../cases/coverage-slots-ab/runs/museum-availability-rooftop-only.json) | 미충족 | 미충족 → 미충족 (3회 동일) |
| [museum-availability-both](../../cases/coverage-slots-ab/runs/museum-availability-both.json) | 충족 | 미충족 → 미충족 (3회 동일) |
| [ten-topics-accessibility](../../cases/coverage-slots-ab/runs/ten-topics-accessibility.json) | 미충족 | 미충족 → 미충족 (3회 동일) |
| [ten-topics-cooking](../../cases/coverage-slots-ab/runs/ten-topics-cooking.json) | 미충족 | 미충족 → 미충족 (3회 동일) |
| 새 기능 + 요금 인상 · 기능만 소개 | 미충족 | v6 칸 결과 없음. 별도 v5 저장 응답에서 기능(change-1)은 있음, 요금(change-2)은 없음이어서 두 답을 적용하면 미충족 3/3. v6 집계 제외. [경계 실험](../../cases/coverage-slots/extra-results.json) |

미술관에서 옥상과 실내를 모두 안내한 정상 대본도 계속 막혔다. ‘다음 달 다시 연다’는 칸은 있음이지만 ‘재개방 **연기**’라는 핵심 칸은 없음으로 저장됐기 때문이다. 공연장 자막의 평일 운영과 요리의 차가운 면 준비 조건은 유지했다. 이름이 비슷한 v6 앱 업데이트 사례는 아이콘과 오프라인 편집에 관한 별도 원문이다.

**독립 사례의 판정이 그대로인 이유.** 결혼식 제목은 진의 불참과 청첩장을 받은 기안84의 반응을 함께 다룬다. 진의 불참 예정을 핵심, 기안84의 소감을 동등한 두 번째 소식으로 두었다. 전달자는 선택이 되어도 두 번째 답이 ‘청첩장을 받고 씁쓸했다’로 묶여 있어 ‘의미 바뀜’ 3회가 남는다. 이 답까지 통째로 버리면 핵심 전달은 충족 3/3, 최종 기대 일치는 명료성이 막은 두 회차를 제외한 1/3이 된다. 그러나 이는 PM이 필수로 꼽은 소감까지 제거하는 계산이다. 참석 의사 자체도 독립된 답으로 저장되지 않았다. 이 대안은 본표에 넣지 않았다. [칸과 PM 사전 답변 비교](../../cases/holdout/wedding-guests/report.md)

## 재현용 분류 목록

행의 사례 ID는 같은 원문·같은 칸 목록의 대표 파일이다. 첫 열의 링크에서 실제 답 문구와 대조를 볼 수 있다. 아래 핵심·조건에 적히지 않은 저장 답은 전부 선택이다. 빈 조건은 ‘없음’이다. 긴 답을 분해하거나 ‘있음/없음/의미 바뀜’을 새로 채점하지 않았다. 버즈의 전반 평가와 QCY 비교처럼 하나의 답 안에 섞인 세부 정보는 남는다. 장단점을 대표하는 임의의 세부 사례까지 별도 필수로 지정하지 않았다.

### 자동 칸

| 대표 입력 | 핵심 답 ID | 조건 답 ID |
|---|---|---|
| [arrest-referral-certainty-shift](../../cases/coverage-slots-ab/runs/arrest-referral-certainty-shift.json) | action-1 | event-1, certainty-1 |
| [d010-library-agenda](../../cases/coverage-slots-ab/runs/d010-library-agenda.json) | change-1 | terms-1 |
| [d036-market-hearing](../../cases/coverage-slots-ab/runs/d036-market-hearing.json) | claim-1 | claim-2, attribution-1, attribution-2 |
| [d039-library-paraphrase](../../cases/coverage-slots-ab/runs/d039-library-paraphrase.json) | change-1 | terms-1 |
| [festival-rebooking-explained](../../cases/coverage-slots-ab/runs/festival-rebooking-explained.json) | change-1 | change-2, terms-1 |
| [festival-rescheduled](../../cases/coverage-slots-ab/runs/festival-rescheduled.json) | change-1 | 없음 |
| [galaxy-buds-plus](../../cases/coverage-slots-ab/runs/galaxy-buds-plus.json) | claim-1 | 없음 |
| [gas-station-ambiguous-subject](../../cases/coverage-slots-ab/runs/gas-station-ambiguous-subject.json) | event-1 | 없음 |
| [google-mountain-view](../../cases/coverage-slots-ab/runs/google-mountain-view.json) | outcome-1 | 없음 |
| [museum-availability-both](../../cases/coverage-slots-ab/runs/museum-availability-both.json) | change-1 | terms-1, unchanged-1 |
| [museum-availability-rooftop-only](../../cases/coverage-slots-ab/runs/museum-availability-rooftop-only.json) | change-1 | terms-1, change-2 |
| [prison-escape-control](../../cases/coverage-slots-ab/runs/prison-escape-control.json) | event-1 | action-1 |
| [ten-topics-accessibility](../../cases/coverage-slots-ab/runs/ten-topics-accessibility.json) | change-1 | audience-1, terms-1, unchanged-1 |
| [ten-topics-app-update](../../cases/coverage-slots-ab/runs/ten-topics-app-update.json) | feature-1 | 없음 |
| [ten-topics-bikeshare](../../cases/coverage-slots-ab/runs/ten-topics-bikeshare.json) | change-1 | unchanged-1 |
| [ten-topics-cooking](../../cases/coverage-slots-ab/runs/ten-topics-cooking.json) | method-1 | context-1, effect-1 |
| [ten-topics-music](../../cases/coverage-slots-ab/runs/ten-topics-music.json) | feature-1 | identity-1 |
| [ten-topics-returns](../../cases/coverage-slots-ab/runs/ten-topics-returns.json) | change-1 | terms-1, terms-2 |
| [ten-topics-scholarship](../../cases/coverage-slots-ab/runs/ten-topics-scholarship.json) | change-1 | audience-1, terms-1 |
| [ten-topics-science](../../cases/coverage-slots-ab/runs/ten-topics-science.json) | outcome-1 | scope-1, scope-2 |
| [ten-topics-sports](../../cases/coverage-slots-ab/runs/ten-topics-sports.json) | outcome-1 | scope-1 |
| [ten-topics-wildlife](../../cases/coverage-slots-ab/runs/ten-topics-wildlife.json) | outcome-1 | scope-1 |
| [wedding-guests](../../cases/holdout/wedding-guests/baseline.json) | outcome-1 | outcome-2, scope-1 |

### D055 수작업 칸

| 대표 입력 | 핵심 답 ID | 조건 답 ID |
|---|---|---|
| [arrest-referral-certainty-shift](../../cases/coverage-human-slots/runs/arrest-referral-certainty-shift.json) | action-1 | event-1, action-2, certainty-1 |
| [d010-library-agenda](../../cases/coverage-human-slots/runs/d010-library-agenda.json) | change-1 | terms-1 |
| [d036-market-hearing](../../cases/coverage-human-slots/runs/d036-market-hearing.json) | claim-1 | claim-2 |
| [d039-library-paraphrase](../../cases/coverage-human-slots/runs/d039-library-paraphrase.json) | change-1 | terms-1 |
| [festival-rebooking-explained](../../cases/coverage-human-slots/runs/festival-rebooking-explained.json) | change-1 | terms-1 |
| [festival-rescheduled](../../cases/coverage-human-slots/runs/festival-rescheduled.json) | change-1 | 없음 |
| [gas-station-ambiguous-subject](../../cases/coverage-human-slots/runs/gas-station-ambiguous-subject.json) | event-1 | event-2 |
| [museum-availability-both](../../cases/coverage-human-slots/runs/museum-availability-both.json) | change-1 | terms-1, unchanged-1 |
| [museum-availability-rooftop-only](../../cases/coverage-human-slots/runs/museum-availability-rooftop-only.json) | change-1 | unchanged-1 |
| [prison-escape-control](../../cases/coverage-human-slots/runs/prison-escape-control.json) | event-1 | action-1 |
| [ten-topics-accessibility](../../cases/coverage-human-slots/runs/ten-topics-accessibility.json) | change-1 | terms-1, unchanged-1 |
| [ten-topics-bikeshare](../../cases/coverage-human-slots/runs/ten-topics-bikeshare.json) | change-1 | terms-1, unchanged-1 |
| [ten-topics-cooking](../../cases/coverage-human-slots/runs/ten-topics-cooking.json) | method-1 | context-1, effect-1 |
| [ten-topics-music](../../cases/coverage-human-slots/runs/ten-topics-music.json) | feature-1 | identity-1 |
| [ten-topics-returns](../../cases/coverage-human-slots/runs/ten-topics-returns.json) | change-1 | terms-1 |
| [ten-topics-scholarship](../../cases/coverage-human-slots/runs/ten-topics-scholarship.json) | change-1 | audience-1, terms-1 |
| [ten-topics-science](../../cases/coverage-human-slots/runs/ten-topics-science.json) | outcome-1 | scope-1 |
| [ten-topics-sports](../../cases/coverage-human-slots/runs/ten-topics-sports.json) | outcome-1 | scope-1 |
| [ten-topics-wildlife](../../cases/coverage-human-slots/runs/ten-topics-wildlife.json) | outcome-1 | scope-1 |

## 제외와 해석 한계

- 지정한 자동 칸 세트(33+2+1건)에는 칸 대조가 빠진 회차가 없었다. D055에는 앱 업데이트(C19), 버즈 후기, 구글 입사, 결혼식 기사의 사람 칸 실행이 없다. 기능+요금 경계는 v6 실행 없음으로 별도 표시했다.
- 최종 게이트에서 제외한 기존 19건은 충실도 또는 명료성 기대 미비다. 핵심 전달 집계에는 포함했다. 대상 ID: d010-library-agenda, d010-library-meeting-only, d034-crime-full-script, d036-market-hearing, festival-rebooking-explained, festival-rebooking-omitted, festival-rescheduled, museum-availability-both, museum-availability-rooftop-only, ten-topics-accessibility, ten-topics-app-update, ten-topics-bikeshare, ten-topics-cooking, ten-topics-music, ten-topics-returns, ten-topics-scholarship, ten-topics-science, ten-topics-sports, ten-topics-wildlife.
- 이 분류는 기록을 알고 있는 분석자의 사후 해석이다. 원문별 분류를 동일하게 적용했지만 블라인드 PM 정답은 아니다. 기존 사례의 기대에는 설계자가 만든 변형 라벨도 있다. 결혼식 사례는 원래 D054에 대해 독립이었으나 이번 사후 분류의 독립 검증으로 볼 수 없다.
- 채택한다면 첫 단계에서 제목과 첫 문단을 구분하고, ‘주된 사실 하나’와 ‘빠지면 무엇이 달라지는 조건’을 분리해 원문 발췌와 함께 저장해야 한다. 행위자와 전달자, 소감과 청첩장처럼 서로 다른 사실은 한 답으로 묶지 않아야 한다. 두 번째 단계는 기존 발췌 검증을 유지하면서 각 핵심·조건만 대조하고, 집계 단계는 선택 정보 누락을 제외한다. 새 기준으로 AI가 실제 이 답들을 고르는지, 정상 통과 증가와 잘못된 충족 위험이 재현되는지는 새 원문에 PM 사전 답을 고정한 후에만 확인할 수 있다.

**PM 결정 포인트.** 자동 칸의 과잉 경보는 줄지만 주체가 모호한 대본이 새로 통과한다. 결과만으로 규칙을 확정하기보다 ‘누가 누구에게 무엇을 했는가’를 주된 사실 안에서 분리 대조할지 먼저 정할 근거다.

## 실제 v7 재실행 · 사후 재집계와 구분

위의 결과는 **v6 저장 답을 사람이 다시 분류한 추정**이다. 이어서 해당 원칙으로 v7 원문 답 생성과 대본 대조를 구현하고, 기존 기대를 바꾸지 않은 **33건 × 3회**, 준보류 **3건 × 3회**, 가상 기능·요금 누락 **1건 × 3회**를 실제 Codex CLI로 실행했다. 기존·준보류의 v6과 재집계 추정은 동일 ID·회차의 저장 출력에서 다시 셌다. 별도 가상 사례는 이전 v6 응답이 없어 v7만 비교했다. [동결 입력](../../cases/coverage-core-one/fixtures.json) · [v7 회차별 출력](../../cases/coverage-core-one/runs/) · [집계 결과](../../cases/coverage-core-one/summary.json) · [재실행 스크립트](../../cases/coverage-core-one/summarize.mjs)

| 같은 분모의 범위 | v6 기대 일치 · 오통과/오차단 | 사후 재집계 추정 | 실제 v7 |
|---|---:|---:|---:|
| 기존 33건 · 99회 | 71/99 · 0/28 | 90/99 · 3/6 | **66/99 · 0/33** |
| └ 개선 계기 11건 · 33회 | 18/33 · 0/15 | 31/33 · 0/2 | **18/33 · 0/15** |
| └ 나머지 22건 · 66회 | 53/66 · 0/13 | 59/66 · 3/4 | **48/66 · 0/18** |
| 준보류 3건 · 9회 | 6/9 · 0/3 | 6/9 · 0/3 | **6/9 · 0/3** |
| D055 공통 32건 · 96회 | 68/96 · 0/28 | 87/96 · 3/6 | **63/96 · 0/33** |

여기서 오통과는 기대 미충족을 충족으로 처리한 회차, 오차단은 기대 충족을 미충족으로 처리한 회차다. 검토 필요·평가 불가는 세 방식의 기존 33건과 준보류에서 **각각 0회**였다. 세 번 같은 판정은 기존 33건에서 v6 **32/33**, 추정 **31/33**, v7 **33/33**이었으나, 같은 오판 3회도 일관성에 포함된다. 기대 충족 대본 16건 중 세 번 모두 충족한 것은 **6/16→13/16→5/16**이다. D055의 수작업 칸 고정 실험은 이 공통 32건에서 **79/96**, 오통과 0·오차단 17회였으며 실제 v7의 성능을 대신하지 않는다. [D055 실험](coverage-human-slots.md)

최종 통과·불통과는 세 내용 항목의 기대가 모두 있는 기존 **14건 × 3회**만 계산했다. 과거 충실도·명료성의 저장 출력을 같은 ID·회차로 결합하면 v6 **30/42**, 재집계 추정 **41/42**, v7 **30/42**가 사전 기대와 일치했다. 준보류 3건의 같은 방식 결합은 세 조건 모두 **6/9**였다. 이는 세 항목을 **한 번의 v7 요청에서 함께 실행한 결과가 아니다.** [원래 내용 응답](../../cases/validation/) · [준보류 기준점](../../cases/holdout/) · [최종 규칙](verdict.md)

PM 경계 사례를 보면, 주유소의 제압 주체를 ‘한 사람’으로 흐린 대본은 사후 재집계에서 **잘못 충족 3/3**이었으나 v7에서는 **미충족 3/3**으로 되돌아왔다. 반대로 정상 탈옥 대본은 재집계에서 충족 3/3이었다가 v7에서 미충족 3/3이 됐다. v7은 큰딸의 교도소 잔류까지 조건으로 요구했다. 미술관의 두 공간을 모두 안내한 대본도 세 방식 모두 미충족 3/3이었으며, 공연장 자막 사례는 자막 화면 위치까지 조건에 들어갔다. 같은 기준 아래 어떤 사실을 조건으로 생성하느냐가 결과를 좌우했다. [사례별 v6·추정·v7](../../cases/coverage-core-one/summary.json) · [원문별 v7 답](../../cases/coverage-core-one/source-plans.json)

기능 지원과 요금 인상이 같은 비중인 가상 앱 공지에서 기능만 전한 대본은 v7이 **미충족 3/3**으로 잡았다. 이 사례는 기존 33건·준보류·D055 공통 분모에 넣지 않았다. [별도 사전 기대와 출력](../../cases/coverage-core-one/runs/directed-app-fee-and-feature.json)

v7 첫 단계의 원문 생성은 24개 고유 원문 모두 완료됐다. 대본 판정과 별개로, 실행 전 작성한 분석자 참조와 첫 핵심이 맞은 원문은 **23/24**, 독립 사실을 한 답에 묶은 칸은 **9/118칸**, 해당 원문은 **5/24건**이었다. 이는 PM의 슬롯별 정답이나 편집자 간 일치도가 아니다. 구글 입사 원문에서는 실리콘밸리 본사 위치가 선택으로 내려갔고, 공연장 평일 운영과 결혼식의 기안84 참석·소감도 선택으로 배치됐다. [사전 참조](../../cases/coverage-core-one/source-reference.md) · [원문 생성 품질 대조](../../cases/coverage-core-one/source-quality.md)

모의 HTTP 웹 테스트 **63/63**과 이전 Python 테스트 **6/6**은 통과했다. 이는 응답 형식·집계·화면 경로의 기능 검사이며 위 실모델 의미 판정의 일치율을 대체하지 않는다. [웹 테스트](../../tests/web.test.mjs)

최종 지시문 동결 전에 시작 신호가 겹친 첫 세션은 중단했다. 그 세션의 결과는 집계에서 제외했고, 최종 설정 해시의 새 캐시로 전 회차를 실행했다. [중단 기록](../../cases/coverage-core-one/aborted-attempt.json) · [최종 해시](../../cases/coverage-core-one/results.json)
