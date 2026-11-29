# K8s IDE

Kubernetes 클러스터를 쉽게 다루는 **무료 설치형 데스크톱 앱**.  
계정 가입·결제·클라우드 연결 없이 로컬 kubeconfig만으로 바로 사용할 수 있습니다.

> 자세한 사용법은 [사용자 가이드](docs/user-guide.md)를 참고하세요.

---

## 주요 기능

| 기능 | 설명 |
|------|------|
| 클러스터 관리 | kubeconfig 자동 감지·수동 가져오기, 멀티 클러스터 전환 |
| 리소스 브라우저 | 워크로드·네트워크·스토리지·설정 리소스 목록 및 상세 보기 |
| 로그 뷰어 | 실시간 파드 로그 스트리밍, 텍스트·정규식 검색, 타임스탬프 토글 |
| 터미널 | 파드 exec·로컬 쉘 멀티 탭 |
| 포트 포워드 | 클릭 한 번으로 로컬 포트 포워드 설정 및 관리 |
| 이벤트 | 클러스터 이벤트 실시간 스트리밍 |
| Helm | 릴리스 목록 조회 및 상태 확인 |
| 에디터 | YAML 편집 및 적용·삭제 확인 다이얼로그 |
| 자동 업데이트 | 앱 시작 시 업데이트 확인, stable/beta 채널 선택 |

---

## 설치

### 사전 요구 사항

- macOS 12+, Windows 10+, Ubuntu 22.04+
- `~/.kube/config` 또는 `KUBECONFIG` 환경 변수로 kubeconfig 접근 가능

### 다운로드

[GitHub Releases](https://github.com/dolshei/K8s-IDE/releases) 페이지에서 운영체제에 맞는 패키지를 내려받습니다:

| OS | 파일 | 비고 |
|----|------|------|
| macOS | `K8s-IDE_*.dmg` | Apple Silicon / Intel 모두 지원 |
| Windows | `K8s-IDE_*_x64_en-US.msi` | Windows Installer |
| Linux | `K8s-IDE_*_amd64.AppImage` | AppImage (별도 설치 불필요) |

---

## 개발 환경 준비

의존성:
- Rust stable (`rust-toolchain.toml` 참고)
- Node.js v22 LTS + pnpm 10

```bash
# 의존성 설치
pnpm install

# 개발 서버 실행
pnpm tauri dev
```

### 주요 명령

| 명령 | 설명 |
|------|------|
| `pnpm tauri dev` | 개발 모드로 앱 실행 |
| `pnpm tauri build` | 릴리스 빌드 (서명 없이) |
| `cargo test --workspace` | Rust 테스트 전체 실행 |
| `cargo fmt --check` | Rust 코드 형식 검사 |
| `cargo clippy --all-targets -- -D warnings` | Rust Clippy 검사 |
| `pnpm lint` | ESLint 검사 |
| `pnpm typecheck` | TypeScript 타입 검사 |
| `pnpm test` | Vitest 단위 테스트 |
| `pnpm bindings` | tauri-specta 타입 바인딩 재생성 |

---

## 저장소 구조

```
apps/desktop/          Tauri 앱 (Vite+Vue 프런트 + Rust 백엔드)
  src/                 Vue 3 앱 소스
  src-tauri/           Tauri Rust 백엔드
crates/kide-core/      클러스터 연결·리소스 (Tauri 의존 없음)
crates/kide-terminal/  로컬 PTY·파드 exec
crates/kide-store/     SQLite·OS 키체인
packages/ui/           공용 컴포넌트·디자인 토큰
packages/bindings/     tauri-specta 생성 타입 (수작업 금지)
docs/                  개발·사용자 문서
```

에이전트 작업 규칙과 아키텍처 결정은 `AGENTS.md`를 참고한다.

---

## 기여

이 저장소의 개발은 AI 에이전트가 마일스톤 단위로 진행합니다. 작업 방식은 `AGENTS.md`에 기술되어 있습니다. 이슈 및 피드백은 GitHub Issues를 통해 남겨주세요.

## 라이선스

MIT
