# M6-01 코드 서명 — 준비물 목록

이 작업은 사람이 직접 수행합니다. 아래 준비물을 갖춘 뒤 CI/CD 설정을 진행합니다.

---

## macOS

| 항목 | 설명 | 확인 |
|------|------|------|
| Apple Developer 계정 | Apple ID로 [developer.apple.com](https://developer.apple.com) 가입 (연 $99) | ☐ |
| Developer ID Application 인증서 | Keychain Access 또는 Xcode에서 생성·다운로드 | ☐ |
| 인증서 `.p12` 파일 + 비밀번호 | CI 환경 변수로 등록할 파일 | ☐ |
| `APPLE_SIGNING_IDENTITY` | "Developer ID Application: 이름 (TeamID)" 형식 | ☐ |
| Notarization용 App-Specific Password | [appleid.apple.com](https://appleid.apple.com) → 보안 → 앱 별 암호 | ☐ |
| `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID` | 공증 환경 변수 | ☐ |

**CI 환경 변수 등록 위치:** GitHub Settings → Secrets and variables → Actions

```yaml
# tauri.conf.json (macOS 서명 설정 예)
"bundle": {
  "macOS": {
    "signingIdentity": "$APPLE_SIGNING_IDENTITY",
    "providerShortName": "$APPLE_TEAM_ID"
  }
}
```

---

## Windows

| 항목 | 설명 | 확인 |
|------|------|------|
| EV 코드 서명 인증서 | Sectigo, DigiCert 등 인증 기관에서 구매 (연 $200~$400) | ☐ |
| 인증서 `.pfx` 파일 + 비밀번호 | CI 환경 변수로 등록 | ☐ |
| `WINDOWS_CERTIFICATE` (Base64) | `base64 cert.pfx` 결과 | ☐ |
| `WINDOWS_CERTIFICATE_PASSWORD` | .pfx 비밀번호 | ☐ |

```yaml
# tauri.conf.json (Windows 서명 설정 예)
"bundle": {
  "windows": {
    "certificateThumbprint": null,
    "digestAlgorithm": "sha256",
    "timestampUrl": "http://timestamp.sectigo.com"
  }
}
```

---

## Linux

Linux AppImage·deb는 별도 서명 불필요 (GPG 서명은 옵션).

| 항목 | 설명 | 확인 |
|------|------|------|
| GPG 키 (옵션) | 릴리스 체크섬 서명에 사용 | ☐ |
| `GPG_PRIVATE_KEY`, `GPG_PASSPHRASE` | CI 환경 변수 | ☐ |

---

## CI 워크플로 수정 필요 사항

1. `.github/workflows/` 릴리스 job에 각 OS 서명 단계 추가
2. `tauri.conf.json`의 `bundle.identifier` 확인 (`com.dolshei.k8s-ide`)
3. macOS: `notarytool` 또는 `altool`로 공증 단계 추가
4. GitHub Actions runner: macOS runner는 `macos-latest` 사용

---

## 참고 링크

- [Tauri 코드 서명 공식 문서](https://tauri.app/distribute/sign/)
- [Apple Developer 등록](https://developer.apple.com/programs/)
- [Windows EV 인증서 비교](https://docs.microsoft.com/en-us/windows/security/identity-protection/windows-trusted-startup)
