# M6-07 1.0 릴리스 — 준비물 및 체크리스트

이 작업은 사람이 직접 수행합니다. 아래 체크리스트를 순서대로 완료합니다.

---

## 사전 준비물

| 항목 | 비고 |
|------|------|
| 코드 서명 인증서 (macOS/Windows) | M6-01 준비물 목록 완료 필요 |
| `tauri.conf.json`의 `pubkey` 설정 | 자동 업데이트 서명 공개키 |
| GitHub Releases 엔드포인트 URL | `tauri.conf.json` → `plugins.updater.endpoints` |
| `TAURI_SIGNING_PRIVATE_KEY` / `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | 업데이트 서명 비밀키 (CI secret) |

---

## 릴리스 프로세스 체크리스트

### 1단계: 버전 번호 올리기

- [ ] `apps/desktop/src-tauri/tauri.conf.json` → `"version"` 필드를 `"1.0.0"`으로 변경
- [ ] `apps/desktop/src-tauri/Cargo.toml` → `version = "1.0.0"` 변경
- [ ] `crates/kide-core/Cargo.toml` 등 워크스페이스 크레이트 버전 일치 확인
- [ ] `CHANGELOG.md`에 `## [1.0.0] — YYYY-MM-DD` 섹션 추가

### 2단계: 최종 코드 검증

- [ ] `cargo test --workspace` — 전체 Rust 테스트 통과
- [ ] `pnpm test` — 전체 JS 테스트 통과
- [ ] `cargo clippy --all-targets -- -D warnings` — 경고 없음
- [ ] `pnpm typecheck` — 타입 오류 없음
- [ ] CI (GitHub Actions) — 3개 OS 모두 green

### 3단계: 릴리스 태그

```bash
git tag -s v1.0.0 -m "K8s IDE 1.0.0"
git push origin v1.0.0
```

### 4단계: GitHub Release 생성

- [ ] GitHub → Releases → Draft a new release
- [ ] 태그: `v1.0.0`
- [ ] 제목: `K8s IDE v1.0.0`
- [ ] 본문: `CHANGELOG.md`의 `[1.0.0]` 섹션 붙여넣기
- [ ] CI에서 빌드된 아티팩트 자동 첨부 확인:
  - `K8s-IDE_1.0.0_aarch64.dmg` (macOS Apple Silicon)
  - `K8s-IDE_1.0.0_x64.dmg` (macOS Intel)
  - `K8s-IDE_1.0.0_x64_en-US.msi` (Windows)
  - `K8s-IDE_1.0.0_amd64.AppImage` (Linux)
  - `K8s-IDE_1.0.0_amd64.deb` (Linux)
  - `latest.json` (자동 업데이트 메타데이터)
- [ ] 서명 검증 (macOS: `codesign -dv`, Windows: `signtool verify`)
- [ ] **Publish release**

### 5단계: 자동 업데이트 엔드포인트 확인

- [ ] `latest.json`이 릴리스 에셋에 포함됐는지 확인
- [ ] 기존 버전에서 업데이트 배너가 정상 표시되는지 테스트

---

## 자동 업데이트 서명키 생성 (최초 1회)

```bash
# tauri-cli를 사용해 키 쌍 생성
npx tauri signer generate -w ~/.tauri/myapp.key

# 출력된 pubkey를 tauri.conf.json의 plugins.updater.pubkey에 붙여넣기
# 출력된 privkey를 GitHub Secret TAURI_SIGNING_PRIVATE_KEY에 등록
```

---

## 릴리스 후 확인

- [ ] 앱 다운로드 후 정상 실행 테스트 (각 OS)
- [ ] 클러스터 연결 → 리소스 목록 → 로그 → 터미널 골든 패스 테스트
- [ ] 이전 버전에서 자동 업데이트 흐름 테스트
- [ ] GitHub README 배지 갱신 (버전, CI 상태)
