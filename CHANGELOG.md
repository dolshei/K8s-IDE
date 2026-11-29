# CHANGELOG

이 프로젝트는 [Semantic Versioning](https://semver.org/lang/ko/)을 따릅니다.

---

## [Unreleased]

### 추가
- 클러스터 미등록 안내: 등록된 클러스터가 없으면 파드·리소스·이벤트·Helm·포트 포워드 화면에서 API 오류 대신 등록 안내와 [클러스터 등록하기]·[도움말] 버튼을 표시하고, 클러스터 API를 호출하지 않음
- 클러스터 등록 도움말 대화상자: 자동 감지 조건, 직접 추가 방법, kubeconfig 만드는 방법, 연결 문제 확인 항목, 폐쇄망 가이드 안내
- 파드 목록 오류는 요약 문구와 도움말 링크로 보여 주고, 원본 오류는 [오류 상세 보기]에 접어 둠
- 자동 업데이트: 앱 시작 시 stable/beta 채널 업데이트 확인 및 배너 표시 (M6-02)
- 충돌 보고서 배너: 비정상 종료 감지 후 재시작 시 알림 표시 (M6-04)
- 업데이트 채널 설정: 환경 설정에서 stable/beta 선택 가능 (M6-02)

### 수정
- kubeconfig 자동 감지: 앱 시작 시 `KUBECONFIG`(없으면 `~/.kube/config`)의 컨텍스트를 자동으로 가져옴
- 가져오기 경로에서 `~`, 환경 변수(`$VAR`, `${VAR}`, `%VAR%`), 앞뒤 따옴표를 처리
- 붙여 넣기로 가져온 kubeconfig를 앱 데이터 폴더에 저장해 연결이 실패하던 문제 수정
- 다시 가져올 때 클러스터 색상·즐겨찾기가 초기화되던 문제 수정
- 프록시 지원: kubeconfig `proxy-url`(http·https·socks5), `HTTPS_PROXY`, `NO_PROXY`
- OIDC auth-provider의 id-token 자동 갱신 지원
- macOS에서 Finder로 실행할 때 PATH를 보정해 exec 인증 플러그인·`helm`을 찾도록 수정

### 문서
- 폐쇄망 클러스터 연결 가이드 추가: `docs/guides/airgap-kubeconfig-guide.html`

### 개선
- 리소스 테이블 `rawJson` JSON 파싱 메모이즈 — 대규모 목록에서 렌더 성능 향상 (M6-03)
- watch 캐시 이벤트 배치 갱신 — 롤링 배포 등 버스트 상황에서 리렌더 감소 (M6-03)
- 로그 뷰어 정규식 컴파일 캐시 및 ANSI→HTML 변환 캐시 (M6-03)

---

## 마일스톤 히스토리

| 마일스톤 | 내용 |
|---------|------|
| M0 | 모노레포 스캐폴드, CI 파이프라인, IPC 바인딩, kube-rs PoC, 프런트 쉘 |
| M1 | 클러스터 연결 계약, kubeconfig 감지, 키링 인증, SQLite 스토어, 클러스터·설정 UI |
| M2 | 리소스 계약, API 디스커버리, watch 캐시, 리소스 브라우저 UI |
| M3 | 편집·적용·삭제 계약, diff 테이블, 확인 다이얼로그, YAML 에디터 |
| M4 | 터미널 계약, 로컬 PTY, 파드 exec, 로그 뷰어, 터미널 패널 |
| M5 | 포트 포워드, Helm, 이벤트 계약 및 UI |
| M6 | 안정화·배포 — 충돌 보고서, 자동 업데이트, 성능 튜닝, 회귀 테스트, 사용자 문서 |
