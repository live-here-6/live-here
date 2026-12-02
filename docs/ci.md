# CI 및 로컬 검증

## Frontend 실행 환경

- Node.js 24 계열의 정확한 버전 `24.22.3`을 사용합니다.
- 로컬 버전은 `frontend/.nvmrc`, GitHub Actions 버전은 `.github/workflows/frontend-ci.yml`에 명시합니다.
- React 초기화 시 `package.json`의 `engines.node`도 `24.22.3`으로 설정합니다.
- `package-lock.json`을 커밋하고 로컬과 CI에서 `npm ci`로 의존성을 설치합니다.

Windows NVM 환경에서는 다음 명령으로 버전을 선택합니다.

```powershell
nvm install 24.22.3
nvm use 24.22.3
node -v
npm -v
```

## 검증 절차

React 프로젝트가 준비되면 `frontend/`에서 다음 명령을 실행합니다.

```shell
npm ci
npm run lint --if-present
npm test
npm run build
```

개인별 로컬 검증이 1차 검사이며, `dev` 또는 `main` 대상 PR의 GitHub Actions가 2차 검사입니다. Frontend CI는 필수 파일 확인, Node.js 설치, 의존성 설치, 기존 lint 스크립트 실행 및 빌드를 수행합니다. CI Gate는 필요한 검사가 성공했는지 확인합니다.

## React 초기화 전 주의사항

현재 CI는 디자인과 문서만 있을 때 Frontend 검사를 생략합니다. `.nvmrc`는 기존 초기화 판정의 제외 대상이 아니므로, 이 파일만 추가해도 Frontend CI가 실행되고 `package.json` 또는 `package-lock.json`이 없으면 실패합니다.

따라서 이번 Node 버전 변경 PR은 React 프로젝트가 `dev`에 반영된 후 최신 `dev`를 작업 브랜치에 반영하고 생성합니다. 빈 폴더만으로는 준비가 완료되지 않습니다. 실제 프론트 빌드를 실행하기 전까지 빌드 검증은 미실행으로 기록합니다.

## 팀 코드 컨벤션 반영 사항

팀 코드 컨벤션의 Node.js 기준을 `24.22.3`으로 통일합니다. 팀원은 버전 전환 후 `node -v`를 확인하고, React 초기화 담당자는 `engines.node`와 lockfile을 함께 확인합니다. Notion 문서의 실제 변경은 별도로 반영해야 합니다.
