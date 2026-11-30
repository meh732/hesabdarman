#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
#  Hesabdari Kochak Man - Linux Web & PWA Server Manager
#  Supports: Install, Update, Backup, Restore, Uninstall (Nginx + Custom Port/Domain/SSL)
# ==============================================================================

APP_NAME="hesabdari-kochak"
DEFAULT_INSTALL_DIR="/opt/${APP_NAME}"
DEFAULT_BACKUP_DIR="/var/backups/${APP_NAME}"
CONFIG_FILE="/etc/${APP_NAME}.conf"
NGINX_SITE="/etc/nginx/sites-available/${APP_NAME}"
NGINX_LINK="/etc/nginx/sites-enabled/${APP_NAME}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

require_root() {
  if [[ "${EUID}" -ne 0 ]]; then
    echo "[ERROR] Please run this installer as root (e.g., sudo bash $0)."
    exit 1
  fi
}

load_config() {
  if [[ -f "${CONFIG_FILE}" ]]; then
    # shellcheck disable=SC1090
    source "${CONFIG_FILE}"
  fi
  INSTALL_DIR="${INSTALL_DIR:-$DEFAULT_INSTALL_DIR}"
  BACKUP_DIR="${BACKUP_DIR:-$DEFAULT_BACKUP_DIR}"
  DOMAIN="${DOMAIN:-_}"
  PORT="${PORT:-80}"
  ENABLE_SSL="${ENABLE_SSL:-no}"
  SSL_EMAIL="${SSL_EMAIL:-}"
}

save_config() {
  cat > "${CONFIG_FILE}" <<EOF
INSTALL_DIR="${INSTALL_DIR}"
BACKUP_DIR="${BACKUP_DIR}"
DOMAIN="${DOMAIN}"
PORT="${PORT}"
ENABLE_SSL="${ENABLE_SSL}"
SSL_EMAIL="${SSL_EMAIL}"
EOF
  chmod 600 "${CONFIG_FILE}"
}

install_system_deps() {
  echo "[1/5] Checking system packages (nginx, curl, tar, git)..."
  apt-get update -qq
  apt-get install -y -qq nginx curl tar ca-certificates gnupg

  if ! command -v node >/dev/null 2>&1 || [[ "$(node -v | sed 's/v//' | cut -d. -f1)" -lt 22 ]]; then
    echo "[2/5] Installing Node.js 22 LTS..."
    curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
    apt-get install -y -qq nodejs
  else
    echo "[2/5] Node.js $(node -v) already installed."
  fi
}

build_web_pwa() {
  echo "[3/5] Syncing source files to ${INSTALL_DIR}..."
  mkdir -p "${INSTALL_DIR}"
  if [[ "${REPO_ROOT}" != "${INSTALL_DIR}" ]]; then
    tar --exclude='node_modules' --exclude='.git' --exclude='android' --exclude='dist' -cf - -C "${REPO_ROOT}" . | tar -xf - -C "${INSTALL_DIR}"
  fi

  echo "[4/5] Installing npm packages & building Vite PWA bundle..."
  cd "${INSTALL_DIR}"
  npm ci --legacy-peer-deps --no-audit --no-fund || npm install --legacy-peer-deps --no-audit --no-fund
  npm run build
}

configure_nginx() {
  echo "[5/5] Configuring Nginx for ${DOMAIN} on port ${PORT}..."
  local server_name="${DOMAIN}"
  if [[ -z "${server_name}" ]]; then
    server_name="_"
  fi

  cat > "${NGINX_SITE}" <<EOF
server {
    listen ${PORT};
    listen [::]:${PORT};
    server_name ${server_name};

    root ${INSTALL_DIR}/dist;
    index index.html;

    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml application/manifest+json image/svg+xml;

    location = /sw.js {
        add_header Cache-Control "no-cache, no-store, must-revalidate";
        try_files \$uri =404;
    }

    location = /manifest.webmanifest {
        add_header Content-Type "application/manifest+json; charset=utf-8";
        add_header Cache-Control "no-cache";
        try_files \$uri =404;
    }

    location /assets/ {
        expires 30d;
        add_header Cache-Control "public, immutable";
        try_files \$uri =404;
    }

    location / {
        try_files \$uri \$uri/ /index.html;
    }
}
EOF

  ln -sf "${NGINX_SITE}" "${NGINX_LINK}"
  rm -f /etc/nginx/sites-enabled/default
  nginx -t
  systemctl enable nginx >/dev/null 2>&1 || true
  systemctl restart nginx
}

configure_ssl() {
  if [[ "${ENABLE_SSL}" == "yes" && "${DOMAIN}" != "_" && -n "${DOMAIN}" ]]; then
    if [[ "${PORT}" != "80" ]]; then
      echo "[WARN] Let's Encrypt HTTP-01 challenge typically requires port 80. Attempting certbot..."
    fi
    apt-get install -y -qq certbot python3-certbot-nginx
    if [[ -n "${SSL_EMAIL}" ]]; then
      certbot --nginx -d "${DOMAIN}" --non-interactive --agree-tos -m "${SSL_EMAIL}" --redirect || echo "[WARN] Certbot failed; HTTP site remains active."
    else
      certbot --nginx -d "${DOMAIN}" --non-interactive --agree-tos --register-unsafely-without-email --redirect || echo "[WARN] Certbot failed; HTTP site remains active."
    fi
  fi
}

action_install() {
  load_config
  echo ""
  echo "--- Install / Configure Web & PWA ---"
  read -r -p "Install directory [${INSTALL_DIR}]: " input_dir
  INSTALL_DIR="${input_dir:-$INSTALL_DIR}"

  read -r -p "Domain name (or '_' for IP access) [${DOMAIN}]: " input_domain
  DOMAIN="${input_domain:-$DOMAIN}"

  read -r -p "HTTP Port [${PORT}]: " input_port
  PORT="${input_port:-$PORT}"

  if [[ "${DOMAIN}" != "_" && -n "${DOMAIN}" ]]; then
    read -r -p "Enable Let's Encrypt SSL? (yes/no) [${ENABLE_SSL}]: " input_ssl
    ENABLE_SSL="${input_ssl:-$ENABLE_SSL}"
    if [[ "${ENABLE_SSL}" == "yes" ]]; then
      read -r -p "Admin email for SSL renewal notices [${SSL_EMAIL}]: " input_email
      SSL_EMAIL="${input_email:-$SSL_EMAIL}"
    fi
  else
    ENABLE_SSL="no"
  fi

  save_config
  install_system_deps
  build_web_pwa
  configure_nginx
  configure_ssl

  echo ""
  echo "============================================================"
  echo "  Installation Complete!"
  echo "  Directory : ${INSTALL_DIR}"
  echo "  Domain    : ${DOMAIN}"
  echo "  Port      : ${PORT}"
  echo "  SSL       : ${ENABLE_SSL}"
  echo "============================================================"
}

action_backup() {
  load_config
  mkdir -p "${BACKUP_DIR}"
  local ts
  ts="$(date +%Y%m%d-%H%M%S)"
  local archive="${BACKUP_DIR}/${APP_NAME}-backup-${ts}.tar.gz"

  echo "Creating backup at ${archive}..."
  local targets=()
  [[ -d "${INSTALL_DIR}" ]] && targets+=("${INSTALL_DIR}")
  [[ -f "${CONFIG_FILE}" ]] && targets+=("${CONFIG_FILE}")
  [[ -f "${NGINX_SITE}" ]] && targets+=("${NGINX_SITE}")
  [[ -d "/etc/letsencrypt" ]] && targets+=("/etc/letsencrypt")

  if [[ ${#targets[@]} -eq 0 ]]; then
    echo "[ERROR] Nothing found to back up."
    return 1
  fi

  tar --exclude='node_modules' -czf "${archive}" "${targets[@]}"
  echo "[OK] Backup created: ${archive}"
}

action_restore() {
  load_config
  if [[ ! -d "${BACKUP_DIR}" ]]; then
    echo "[ERROR] No backup directory found at ${BACKUP_DIR}."
    return 1
  fi

  echo "Available backups in ${BACKUP_DIR}:"
  ls -1t "${BACKUP_DIR}"/*.tar.gz 2>/dev/null || { echo "No backup archives found."; return 1; }
  read -r -p "Enter full path to backup archive: " archive_path
  if [[ ! -f "${archive_path}" ]]; then
    echo "[ERROR] File not found: ${archive_path}"
    return 1
  fi

  tar -xzf "${archive_path}" -C /
  load_config
  cd "${INSTALL_DIR}"
  npm ci --legacy-peer-deps --no-audit --no-fund || npm install --legacy-peer-deps --no-audit --no-fund
  npm run build
  configure_nginx
  echo "[OK] Backup restored and Nginx reloaded."
}

action_update() {
  load_config
  if [[ ! -d "${INSTALL_DIR}" ]]; then
    echo "[ERROR] Application is not installed at ${INSTALL_DIR}. Run Install first."
    return 1
  fi
  echo "Creating pre-update backup..."
  action_backup
  if [[ -d "${INSTALL_DIR}/.git" ]]; then
    echo "Pulling latest git changes..."
    git -C "${INSTALL_DIR}" pull --ff-only || true
  elif [[ "${REPO_ROOT}" != "${INSTALL_DIR}" && -f "${REPO_ROOT}/package.json" ]]; then
    echo "Syncing updated source from ${REPO_ROOT}..."
    tar --exclude='node_modules' --exclude='.git' --exclude='android' --exclude='dist' -cf - -C "${REPO_ROOT}" . | tar -xf - -C "${INSTALL_DIR}"
  fi
  cd "${INSTALL_DIR}"
  npm ci --legacy-peer-deps --no-audit --no-fund || npm install --legacy-peer-deps --no-audit --no-fund
  npm run build
  configure_nginx
  echo "[OK] Application updated and PWA rebuilt!"
}

action_uninstall() {
  load_config
  echo ""
  read -r -p "Are you sure you want to uninstall ${APP_NAME} from ${INSTALL_DIR}? (yes/no): " confirm
  if [[ "${confirm}" != "yes" ]]; then
    echo "Uninstall cancelled."
    return 0
  fi

  read -r -p "Create a final backup before uninstalling? (yes/no) [yes]: " want_bkp
  want_bkp="${want_bkp:-yes}"
  if [[ "${want_bkp}" == "yes" ]]; then
    action_backup || true
  fi

  rm -f "${NGINX_LINK}" "${NGINX_SITE}"
  nginx -t >/dev/null 2>&1 && systemctl reload nginx || true
  rm -rf "${INSTALL_DIR}"
  rm -f "${CONFIG_FILE}"
  echo "[OK] ${APP_NAME} has been uninstalled cleanly."
}

main_menu() {
  require_root
  while true; do
    echo ""
    echo "============================================================"
    echo "   Hesabdari Kochak Man - Linux Web & PWA Server Installer"
    echo "============================================================"
    echo "  1) Install / Configure Site & PWA (Port, Domain, SSL)"
    echo "  2) Update Application (Rebuild & Reload)"
    echo "  3) Create Backup"
    echo "  4) Restore from Backup"
    echo "  5) Uninstall Application"
    echo "  6) Exit"
    echo "------------------------------------------------------------"
    read -r -p "Select an option [1-6]: " choice
    case "${choice}" in
      1) action_install ;;
      2) action_update ;;
      3) action_backup ;;
      4) action_restore ;;
      5) action_uninstall ;;
      6) exit 0 ;;
      *) echo "Invalid option. Please choose 1-6." ;;
    esac
  done
}

main_menu
