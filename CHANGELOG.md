# CHANGELOG

이 프로젝트는 [Semantic Versioning](https://semver.org/lang/ko/)을 따릅니다.

---

## [Unreleased]

### 추가
- 자동 업데이트: 앱 시작 시 stable/beta 채널 업데이트 확인 및 배너 표시 (M6-02)
- 충돌 보고서 배너: 비정상 종료 감지 후 재시작 시 알림 표시 (M6-04)
- 업데이트 채널 설정: 환경 설정에서 stable/beta 선택 가능 (M6-02)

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
