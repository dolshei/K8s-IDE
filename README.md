# K8s IDE

Kubernetes 클러스터를 쉽게 다루는 설치형 데스크톱 앱.

**스택:** Tauri 2 + Rust (kube-rs, tokio) 백엔드, Vue 3 + TypeScript 프런트.

## 개발 환경 준비

- Rust stable (버전은 `rust-toolchain.toml` 참고)
- Node.js v22 LTS + pnpm 10

```bash
# 의존성 설치
pnpm install

# 개발 서버 실행
pnpm tauri dev
```

## 주요 명령

| 명령 | 설명 |
|------|------|
| `pnpm tauri dev` | 개발 모드로 앱 실행 |
| `cargo test --workspace` | Rust 테스트 전체 실행 |
| `pnpm lint` | ESLint 검사 |
| `pnpm typecheck` | TypeScript 타입 검사 |
| `pnpm test` | Vitest 단위 테스트 |

## 저장소 구조

```
apps/desktop/          Tauri 앱 (Vite+Vue 프런트 + Rust 백엔드)
crates/kide-core/      클러스터 연결·리소스 (Tauri 의존 없음)
crates/kide-terminal/  로컬 PTY·파드 exec
crates/kide-store/     SQLite·OS 키체인
packages/ui/           공용 컴포넌트·디자인 토큰
packages/bindings/     tauri-specta 생성 타입 (수작업 금지)
docs/                  개발 문서
```

에이전트 작업 규칙과 아키텍처 결정은 `AGENTS.md`를 참고한다.
