#!/usr/bin/env bash
# EC2(Ubuntu 24.04 ARM)에 처음 한 번만 실행한다. 다시 실행해도 이미 된 단계는 건너뛴다.
# 사용법: sudo bash setup-server.sh <도메인> <인증서 알림 받을 이메일>
set -euo pipefail

DOMAIN="${1:?도메인을 넣어 주세요. 예: livehere.kro.kr}"
EMAIL="${2:?인증서 알림 이메일을 넣어 주세요}"
HERE="$(cd "$(dirname "$0")" && pwd)"
APP_DIR=/opt/livehere
ENV_FILE=/etc/livehere.env

[ "$(id -u)" -eq 0 ] || { echo "sudo로 실행해 주세요"; exit 1; }

echo "== 1. 스왑 2GB (t4g.small 메모리 2GB 보완)"
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "== 2. 패키지 (Java 21, Nginx, Docker, certbot)"
apt-get update -y
DEBIAN_FRONTEND=noninteractive apt-get install -y \
  openjdk-21-jre-headless nginx docker.io certbot python3-certbot-nginx openssl curl
timedatectl set-timezone Asia/Seoul

echo "== 3. 앱 폴더"
mkdir -p "$APP_DIR/web"
chown -R ubuntu:ubuntu "$APP_DIR"

echo "== 4. 환경변수 파일 (없을 때만 만든다. DB 비밀번호와 JWT 키는 여기서 새로 만든다)"
if [ ! -f "$ENV_FILE" ]; then
  DB_PASSWORD="$(openssl rand -hex 24)"
  JWT_SECRET="$(openssl rand -base64 48 | tr -d '\n')"
  sed -e "s|__DOMAIN__|$DOMAIN|g" \
      -e "s|__DB_PASSWORD__|$DB_PASSWORD|g" \
      -e "s|__JWT_SECRET__|$JWT_SECRET|g" \
      "$HERE/livehere.env.example" > "$ENV_FILE"
  chown root:root "$ENV_FILE"
  chmod 600 "$ENV_FILE"
fi
DB_PASSWORD="$(grep '^SPRING_DATASOURCE_PASSWORD=' "$ENV_FILE" | cut -d= -f2-)"

echo "== 5. PostgreSQL 16 (Docker, 서버 안에서만 접속: 127.0.0.1)"
systemctl enable --now docker
if ! docker container inspect livehere-db >/dev/null 2>&1; then
  docker run -d --name livehere-db --restart unless-stopped \
    -p 127.0.0.1:5432:5432 \
    -e POSTGRES_DB=livehere -e POSTGRES_USER=livehere -e POSTGRES_PASSWORD="$DB_PASSWORD" \
    -e TZ=Asia/Seoul \
    -v livehere-pgdata:/var/lib/postgresql/data \
    postgres:16
fi

echo "== 6. 백엔드 서비스 (systemd)"
cp "$HERE/livehere.service" /etc/systemd/system/livehere.service
systemctl daemon-reload
systemctl enable livehere
# 앱 jar는 첫 배포(GitHub Actions) 때 올라온다. 그 전에는 시작하지 않는다
[ -f "$APP_DIR/app.jar" ] && systemctl restart livehere

echo "== 7. Nginx"
sed "s|__DOMAIN__|$DOMAIN|g" "$HERE/nginx-livehere.conf" > /etc/nginx/sites-available/livehere
ln -sf /etc/nginx/sites-available/livehere /etc/nginx/sites-enabled/livehere
rm -f /etc/nginx/sites-enabled/default
[ -f "$APP_DIR/web/index.html" ] || echo '<p>배포 준비 중</p>' > "$APP_DIR/web/index.html"
nginx -t
systemctl reload nginx

echo "== 8. HTTPS 인증서 (도메인 A 레코드가 이 서버 IP를 가리켜야 한다)"
certbot --nginx -d "$DOMAIN" -m "$EMAIL" --agree-tos -n --redirect

echo
echo "끝. 이제 카카오/구글 키를 채워 주세요:  sudo nano $ENV_FILE"
echo "그다음 GitHub에서 main에 push(또는 Deploy 워크플로 수동 실행)하면 앱이 올라갑니다."
