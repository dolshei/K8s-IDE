# K8S IDE — 에이전트 공통 지침

## 제품
- Kubernetes 클러스터를 다루는 설치형 데스크톱 앱. 무료, 계정·결제 기능 없음.
- 스택: Tauri 2, Rust(kube-rs, tokio), Vue 3 + TypeScript + Vite, Pinia, PrimeVue(unstyled).
- 참고 제품(Lens)의 코드·아이콘·문구·디자인을 복제하지 않는다. 기능 아이디어만 참고한다.

## 저장소 구조와 소유권
- crates/kide-core     클러스터 연결·리소스·watch 캐시. Tauri에 의존하지 않는다.
- crates/kide-terminal 로컬 PTY·파드 exec
- crates/kide-store    SQLite(sqlx)·OS 키체인
- apps/desktop/src-tauri  IPC 명령(얕은 어댑터만), 앱 수명주기
- apps/desktop/src        Vue 앱(화면·스토어)
- packages/ui           공용 컴포넌트·디자인 토큰
- packages/bindings     tauri-specta 생성물. 수작업 금지
- 브리프의 "소유 경로" 밖의 파일은 수정하지 않는다. 필요하면 멈추고 보고한다.

## 작업 방식
1. 브리프를 읽고 의존 WP가 main에 머지됐는지 확인한다.
2. main에서 `wp/<WP번호>-<짧은-이름>` 브랜치를 만든다(가능하면 git worktree).
3. 계획을 `docs/progress/<WP번호>.md`에 5줄 이내로 적고 시작한다.
4. 테스트를 먼저 또는 함께 작성한다. 완료 기준의 명령이 모두 통과해야 한다.
5. main에 rebase 후 PR을 열고, PR 본문에 보고 형식을 채운다.
6. 리뷰 지적을 반영한다. 머지는 오케스트레이터가 한다.

## 작성 언어 규칙
- PR 제목·본문, 커밋 메시지 본문, 저장소의 Markdown 문서(`docs/`, README, 진행 기록 등)는 한국어로 작성한다.
- 코드 식별자, 명령어, 파일 경로, 크레이트·패키지 이름, API·Kubernetes 리소스 이름 등 기술 용어는 원문 그대로 둔다.
- 커밋 제목은 `feat(M3-05): 한국어 요약`처럼 Conventional Commits 접두사와 WP 번호는 그대로 두고 요약만 한국어로 쓴다.
- PR 본문은 `.github/pull_request_template.md`의 제목(섹션)을 따른다. "Summary", "Test plan" 같은 영어 제목을 쓰지 않는다.
- 코드 주석과 UI 문구(i18n 키 값)는 이 규칙의 대상이 아니다. UI 문구는 기존 i18n 규칙(ko, en)을 따른다.

## 계약(인터페이스) 규칙
- IPC 명령·이벤트·공용 타입은 마일스톤의 "계약 WP"에서만 정의한다.
- 구현 WP가 계약을 바꿔야 하면 직접 바꾸지 말고 제안서를 올려 오케스트레이터 승인을 받는다.
- 프런트는 `apps/desktop/src/api/` 어댑터만 통해 IPC를 호출하고, 목 구현(`api/mock/`)을 항상 함께 유지한다.
- 계약 변경 후에는 `pnpm bindings`로 타입을 재생성하고 커밋한다.

## Rust 규칙
- 라이브러리 에러는 thiserror, 앱 경계에서만 anyhow. 테스트 외 unwrap/expect 금지.
- 로깅은 tracing. 토큰·인증서·Secret 값은 절대 로그에 남기지 않는다.
- 블로킹 작업은 spawn_blocking. 장시간 스트림은 취소(CancellationToken)를 지원한다.
- unsafe 금지. 새 크레이트 추가 시 PR에 이유를 적는다.

## Vue/TS 규칙
- `<script setup lang="ts">`, Composition API, strict 모드. any 금지.
- 스토어는 도메인별 Pinia(cluster, resources, terminal …).
- 문구는 i18n 키로(ko, en). 색·간격은 packages/ui 디자인 토큰만 사용.
- 대량 목록은 가상 스크롤. 접근성: 키보드만으로 주요 동작 가능.

## 완료 정의(모든 WP)
- cargo fmt --check, cargo clippy --all-targets -- -D warnings, cargo test
- pnpm lint, pnpm typecheck, pnpm test
- 바인딩 최신 상태, CI 3개 OS 통과
- 사용자에게 보이는 변경은 docs/ 또는 CHANGELOG 갱신
- 브리프의 완료 기준을 하나씩 증거(명령 출력, 스크린샷)와 함께 보고

## 멈추고 보고해야 하는 경우
- 소유 경로 밖 수정·계약 변경·CI 설정 변경이 필요할 때
- 같은 실패를 3회 이상 반복할 때
- 테스트를 끄거나 건너뛰어야만 통과할 것 같을 때(절대 하지 않는다)
- 실제 클라우드 자격 증명·인증서가 필요할 때(사람의 일)
