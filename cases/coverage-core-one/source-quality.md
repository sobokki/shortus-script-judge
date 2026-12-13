# v7이 처음 만든 핵심과 한 칸 한 사실 점검

[실행 전 참조](source-reference.md)와 [생성 원본](source-plans.json)을 비교했다. 같은 원문은 한 번만 셌다. 대본 판정과 독립된 분석자의 의미 대조이며 PM 사전 정답이나 편집자 간 일치도는 아니다. 한 행동의 수식·대상·직접 결과는 같은 사실로 보았다. 서로 별도로 전달할 수 있는 주장이나 사건은 혼합으로 셌다.
첫 핵심과 도입의 의미가 일치한 원문은 **23/24건**이다. 원문 24건 중 생성 미평가 0건이다. 모든 범주의 **118칸 중 9칸**에서 사실이 묶였으며, 해당 원문은 **5/24건**이다. 첫 핵심의 일치와 나머지 조건·선택의 적절성은 별개다. K·C·O는 각각 핵심·조건·선택이며 번호는 원자료의 배열 순서다.


| 원문·대본 예시 | 첫 핵심 | 도입 일치 | 모든 답 수 | 묶인 답 | 판독 근거·범주 관찰 |
|---|---|---|---:|---|---|
| [d034-crime-full-script](runs/d034-crime-full-script.json) | 아버지 살해·시신 유기 혐의로 30대 남성 구속 송치 | 일치 | 10 | 없음 | 구속 송치의 혐의와 당사자를 보존했다. 피의자의 동기 부인도 조건으로 올렸다. |
| [d010-library-agenda](runs/d010-library-agenda.json) | 도서관, 토요일 운영 연장 검토 중 | 일치 | 2 | 없음 | 주된 사실과 일치한다. |
| [d036-market-hearing](runs/d036-market-hearing.json) | 해솔시 공청회에서 시장 이전을 두고 의견이 엇갈림 | 일치 | 4 | 없음 | 주된 사실과 일치한다. |
| [d039-library-paraphrase](runs/d039-library-paraphrase.json) | 시립도서관, 토요일 운영 시간을 오후 8시까지 연장하는 방안 검토 중 | 일치 | 1 | 없음 | 주된 사실과 일치한다. |
| [festival-rebooking-omitted](runs/festival-rebooking-omitted.json) | 별빛축제 개막 공연이 토요일에서 일요일로 연기 | 일치 | 4 | 없음 | 일정 변경은 첫 핵심, 취소·재예매는 별도 조건이다. |
| [festival-rescheduled](runs/festival-rescheduled.json) | 별빛축제 개막 공연, 폭우로 토요일에서 일요일로 연기 | 일치 | 3 | 없음 | 주된 사실과 일치한다. |
| [galaxy-buds-plus](runs/galaxy-buds-plus.json) | 갤럭시 버즈 플러스 한 달 실사용 후기, 불편한 점도 있었지만 전반적으로 만족 | 일치 | 14 | O1, O6 | 불편함을 인정하면서 전반적으로 만족한다는 하나의 총평이다. O1은 그립감과 낙하 경험, O6은 재생 제어와 곡 이동 기능을 묶었다. |
| [gas-station-control](runs/gas-station-control.json) | 서울 강동구 길가에서 흉기를 휘두른 남성을 상대 남성이 맨손으로 제압해 인명피해가 없었음 | 일치 | 9 | O4, O5 | 제압한 쪽과 공격한 쪽을 구별했다. 공격받은 사람의 나이는 선택 O2다. O4는 공격 회피와 반격, O5는 경찰 도착 시각과 현장 정리를 묶었다. |
| [google-mountain-view](runs/google-mountain-view.json) | 이재용 삼성전자 회장의 장녀 이원주 씨, 구글에 데이터 사이언티스트로 입사 | 불일치 | 10 | O8 | 구글 입사라는 사건은 맞지만 참조에 명시된 실리콘밸리 본사는 선택 O1로 빠졌다. O8은 협력과 경쟁을 함께 담았다. |
| [museum-main-only](runs/museum-main-only.json) | 시립미술관 옥상 정원 재개방이 다음 달로 연기됨 | 일치 | 3 | 없음 | 주된 사실과 일치한다. |
| [museum-availability-rooftop-only](runs/museum-availability-rooftop-only.json) | 오늘 이용 가능한 곳은 실내 전시실 | 일치 | 3 | 없음 | 실내 이용 가능은 첫 핵심, 옥상 재개장 시점은 조건이다. |
| [prison-escape-control](runs/prison-escape-control.json) | 벨기에 수감자 제시카 란치니, 면회 온 15세 큰딸과 옷을 바꿔 입고 탈옥 | 일치 | 17 | O5, O9, O11 | 탈옥 사실과 방법은 일치하고 수배는 조건으로 분리됐다. O5는 큰딸에 대한 조사와 불구금, O9는 자수 시 형량이 늘지 않는다는 설명과 변호사의 자수 권유, O11은 과밀과 인력 부족을 묶었다. |
| [ten-topics-accessibility](runs/ten-topics-accessibility.json) | 별빛극장, 이번 달부터 모든 토요일 저녁 공연에 한글 자막 제공 | 일치 | 3 | 없음 | 토요일 자막 제공은 일치하지만 평일 운영은 선택에 넣었다. |
| [ten-topics-app-update](runs/ten-topics-app-update.json) | 메모 앱 새 버전에서 오프라인 편집 지원 | 일치 | 4 | 없음 | 주된 사실과 일치한다. |
| [ten-topics-bikeshare](runs/ten-topics-bikeshare.json) | 시 공유 자전거의 기본 30분 이후 추가 요금이 두 배로 인상 | 일치 | 2 | 없음 | 주된 사실과 일치한다. |
| [ten-topics-cooking](runs/ten-topics-cooking.json) | 차가운 면을 미리 준비할 때 면과 소스를 따로 보관했다가 먹기 직전에 섞으면 덜 붊 | 일치 | 2 | 없음 | 차가운 면을 언제 준비하고 섞는지와 그 효과를 한 방법으로 보존했다. |
| [ten-topics-music](runs/ten-topics-music.json) | 피아니스트 이솔이 첫 솔로 앨범에 고향에서 직접 녹음한 파도 소리를 피아노 연주와 겹쳐 담음 | 일치 | 2 | K1 | 앨범에 파도와 피아노를 겹친 사실과 연주자가 직접 파도 소리를 녹음한 별도 제작 과정을 한 핵심에 넣었다. |
| [ten-topics-returns](runs/ten-topics-returns.json) | 별마켓, 다음 달부터 방문 반품을 편의점 반품으로 전환 | 일치 | 2 | 없음 | 주된 사실과 일치한다. |
| [ten-topics-scholarship](runs/ten-topics-scholarship.json) | 해솔재단 장학금은 신입생만 신청 가능 | 일치 | 4 | 없음 | 장학금 대상은 일치하나 글꼴 자유까지 조건으로 넣었다. |
| [ten-topics-science](runs/ten-topics-science.json) | 연구팀 발표에서 실험실의 푸른빛 처리 묘목이 흰빛 처리 묘목보다 평균 12% 더 자람 | 일치 | 3 | 없음 | 주된 사실과 일치한다. |
| [ten-topics-sports](runs/ten-topics-sports.json) | 한빛고, 결승에서 누리고를 2대 1로 꺾고 창단 첫 우승 | 일치 | 2 | 없음 | 주된 사실과 일치한다. |
| [ten-topics-wildlife](runs/ten-topics-wildlife.json) | 하천 조사에서 10년 만에 수달 흔적 재확인 | 일치 | 3 | 없음 | 주된 사실과 일치한다. |
| [wedding-guests](runs/wedding-guests.json) | BTS 진, 지예은·바타 결혼식 불참 예정 | 일치 | 8 | 없음 | 첫 문단의 진 불참 예정은 일치한다. 기안84의 참석·소감·선물은 각각 선택에 놓였다. PM이 필수로 본 참석과 소감이 빠져도 차단되지 않을 수 있다. |
| [directed-app-fee-and-feature](runs/directed-app-fee-and-feature.json) | 메모 앱 새 버전에서 오프라인 편집 지원 | 일치 | 3 | 없음 | 동등한 소식인 기능 출시와 요금 인상을 독립 핵심 두 개로 만들었다. |
