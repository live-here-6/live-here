# 배포 (EC2 한 대)

구성: EC2 t4g.small(서울) 한 대에 Nginx + 백엔드 jar(systemd) + PostgreSQL 16(Docker).
`main`에 머지되면 GitHub Actions(`.github/workflows/deploy.yml`)가 jar와 프론트 빌드를 올리고 재시작한다.

| 파일 | 하는 일 |
|------|---------|
| `setup-server.sh` | 서버 첫 설정 (스왑, 패키지, DB, systemd, Nginx, HTTPS) |
| `livehere.env.example` | 서버 `/etc/livehere.env` 원본. 진짜 키는 서버에만 |
| `compose.yaml` | PostgreSQL 16 컨테이너 (`restart: always`, 127.0.0.1:5432만) |
| `livehere.service` | 백엔드 systemd 서비스 |
| `nginx-livehere.conf` | 프론트 파일 서빙 + `/api`, `/oauth2`, `/login/oauth2`를 8080으로 전달 |

## 처음 한 번

콘솔 준비(EC2, 탄력적 IP, 도메인 A 레코드, 카카오/구글 리다이렉트 주소)가 끝난 뒤:

```bash
# 1) 맥에서: 설치 파일을 서버로 복사
scp -i ~/.ssh/<키>.pem -r deploy ubuntu@<탄력적IP>:~/

# 2) 서버에 접속해서 실행
ssh -i ~/.ssh/<키>.pem ubuntu@<탄력적IP>
sudo bash ~/deploy/setup-server.sh <도메인> <이메일>

# 3) 서버에서 카카오/구글/주소 키 채우기
sudo nano /etc/livehere.env
```

GitHub 레포 → Settings → Secrets and variables → Actions:

- Secrets: `EC2_HOST`(탄력적 IP), `EC2_SSH_KEY`(.pem 파일 내용 전체)
- Variables: `KAKAO_MAP_APP_KEY`(카카오 JavaScript 키)

그다음 Actions → Deploy → Run workflow (또는 main에 머지). 첫 시작 때 Flyway가 V1부터 전부 적용한다.

확인: `https://<도메인>/api/health` → `ok`

## 서버에서 자주 쓰는 명령

```bash
sudo journalctl -u livehere -f          # 백엔드 로그
sudo systemctl restart livehere         # 키를 바꾼 뒤 재시작
sudo docker exec -it livehere-db psql -U livehere livehere
sudo docker compose --env-file /etc/livehere.env -f /opt/livehere/compose.yaml ps   # DB 상태
```

## 실거래가, 건물 좌표 적재 (맥에서 서버 DB로)

DB 포트는 밖에 열려 있지 않다. SSH 터널로 맥의 15432 → 서버의 5432를 잇는다.
내비DB 파일은 맥에만 두고 레포나 서버 디스크에 올리지 않는다 (보안각서). 적재된 좌표는 서울 리전 DB에만 있다.

```bash
# 터미널 1: 터널 (켜 둔다)
ssh -i ~/.ssh/<키>.pem -N -L 15432:127.0.0.1:5432 ubuntu@<탄력적IP>

# 서버 DB 비밀번호 확인 (화면에만 보고 어디에도 붙여 넣지 않기)
ssh -i ~/.ssh/<키>.pem ubuntu@<탄력적IP> "sudo grep DATASOURCE_PASSWORD /etc/livehere.env"
```

터미널 2에서 `backend/docs/rent-load.md`의 명령에 DB 주소와 아래 두 줄만 더한다. 서버 앱이 한 번 떠서 Flyway(V1~V11)가 끝난 뒤에 돌린다.

```bash
cd backend
# SPRING_DOCKER_COMPOSE_ENABLED=false 필수: 빼먹으면 bootRun이 맥의 compose DB를 띄우고 그쪽에 적재한다
SPRING_DOCKER_COMPOSE_ENABLED=false \
SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:15432/livehere \
SPRING_DATASOURCE_PASSWORD=<위에서 본 값> \
SPRING_PROFILES_ACTIVE=local,rent-load MOLIT_API_KEY=... NAVIDB_DIR=~/navidb NAVIDB_YM=202610 \
./gradlew bootRun

# 끝나면 같은 방식으로 건물 좌표 (프로필만 바꾸고 MOLIT 키는 필요 없음)
SPRING_DOCKER_COMPOSE_ENABLED=false \
SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:15432/livehere \
SPRING_DATASOURCE_PASSWORD=<위에서 본 값> \
SPRING_PROFILES_ACTIVE=local,building-load NAVIDB_DIR=~/navidb NAVIDB_YM=202610 \
./gradlew bootRun
```

확인 (서버에서):

```bash
sudo docker exec livehere-db psql -U livehere livehere -c \
  "select (select count(*) from rent_deals) deals, (select count(*) from parcel_coords) parcels, (select count(*) from building_centers) buildings;"
```
