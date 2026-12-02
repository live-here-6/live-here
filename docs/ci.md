# CI 및 로컬 검증

## Frontend 실행 환경

- Node.js 허용 범위는 `24.x`이며, 로컬 권장 버전과 CI 검증 버전은 `24.22.3`입니다.
- 로컬 버전은 `frontend/.nvmrc`, GitHub Actions 버전은 `.github/workflows/frontend-ci.yml`에 명시합니다.
- `package.json`의 `engines.node`와 lockfile의 루트 메타데이터는 `24.x`로 맞춥니다.
- `package-lock.json`을 커밋하고 로컬과 CI에서 `npm ci`로 의존성을 설치합니다.

Windows NVM 환경에서는 다음 명령으로 버전을 선택합니다.

```powershell
nvm install 24.22.3
nvm use 24.22.3
node -v
npm -v
```

## 검증 절차

`frontend/`에서 다음 명령으로 로컬 검증을 실행합니다.

```shell
npm ci
npm run lint --if-present
npm test
npm run build
```

개인별 로컬 검증이 1차 검사이며, `dev` 또는 `main` 대상 PR의 GitHub Actions가 2차 검사입니다. Frontend CI는 필수 파일 확인, Node.js 설치, 의존성 설치, 기존 lint 스크립트 실행 및 빌드를 수행합니다. CI Gate는 필요한 검사가 성공했는지 확인합니다.

현재 CI는 `npm test`를 실행하지 않습니다. 위 테스트 명령은 로컬 검증에 포함되며, CI 성공을 단위 테스트 성공으로 간주하지 않습니다.

## 팀 코드 컨벤션 반영 사항

팀 코드 컨벤션에는 Node.js 허용 범위 `24.x`, 로컬 권장·CI 검증 버전 `24.22.3`을 구분해 기록합니다. 팀원은 버전 전환 후 `node -v`를 확인합니다. `24.x`는 모든 Node 24 버전을 허용하며, 다른 버전에서의 의존성 호환성은 별도 확인이 필요합니다. `.nvmrc`와 CI의 고정 버전을 올릴 때는 별도 변경과 검증을 수행합니다.
