# Running the project on Linux

For a Linux PC with Linux Mint 22+, Ubuntu 24.04+ or Debian 12+ (all use `apt`). Every command runs in a normal
terminal as your own user, not as root. For Linux inside Windows (WSL), read `docs/wsl-setup.md` as well.

## 1. Tools

```bash
sudo apt update
sudo apt install -y git curl unzip docker.io
sudo systemctl enable --now docker
```

Docker Compose (for `docker compose up -d db`):

```bash
docker compose version || sudo apt install -y docker-compose-v2    # Linux Mint, Ubuntu
```

On Debian, if `docker-compose-v2` does not exist and `docker compose version` still fails, install Docker from Docker's
own package source instead: https://docs.docker.com/engine/install/debian/

Use Docker without `sudo` (`ktrg` runs plain `docker`). `$USER` is your own user name; type it as it is:

```bash
sudo usermod -aG docker $USER
newgrp docker      # this terminal only; log out of the desktop and back in (or restart) for every terminal
groups             # must list "docker"
docker ps          # must work without sudo
```

Bun, the version the project pins (`packageManager` in `package.json`):

```bash
curl -fsSL https://bun.sh/install | bash -s "bun-v1.4.5"
echo 'export PATH="$HOME/.bun/bin:$PATH"' >> ~/.bashrc
source ~/.bashrc
which bun          # /home/<you>/.bun/bin/bun
bun --version      # 1.4.5
```

Only for `bun run ktrg local pull --github`: `sudo apt install -y gh`, then `gh auth login`.

## 2. The code

Clone it under your home folder. Do not copy a folder over from Windows: its `node_modules` and `.next` do not work on
Linux.

```bash
cd ~
git clone https://github.com/mzxrq/ktrg-cms.git
cd ktrg-cms
bun install --frozen-lockfile
```

## 3. Settings (.env)

```bash
cp .env.example .env
sed -i "s|^OTP_HMAC_SECRET=.*|OTP_HMAC_SECRET=$(openssl rand -hex 32)|" .env
sed -i "s|^CRON_SECRET=.*|CRON_SECRET=$(openssl rand -hex 32)|" .env
nano .env
```

In `nano`:

- **Comment out (`#`) every line you leave empty**, such as `GOOGLE_CLIENT_ID=`, `LINE_…`, `APPLE_…`, `SMTP_HOST=`,
  `SMTP_USER=`, `SMTP_PASS=`, `ORS_API_KEY=`. An empty value is not "off": the API refuses to start ("Expected string
  length greater or equal to 1"). A commented-out line is off.
- With no SMTP settings, login codes are printed in the API's terminal.
- `ADMIN_EMAILS=` your address, to become admin on your first login.
- `POSTGRES_PORT` and the port in `DATABASE_URL` must match (change both to 5433 if 5432 is taken).

Never `source .env` in your terminal: the values stay in that terminal and win over the file, so later changes to `.env`
seem to do nothing. If that happened, open a new terminal.

## 4. Run it

Either way works; pick one.

**A. With production's content (`ktrg local`)**: its own database (port 5544), site on 3472, API on 3471.

```bash
bun run ktrg local pull        # copies production's content; asks for its database address. Production is only read.
bun run ktrg local             # starts everything; open http://localhost:3472
```

`bun run ktrg local pull --github` does the same through GitHub Actions on a network that blocks database ports.

**B. With the sample content (`.env` settings)**: site on 3000, API on 3001.

```bash
docker compose up -d db
bun run --cwd apps/api db:migrate
bun run --cwd apps/api db:seed
bun run dev:api                # terminal 1
bun run dev:web                # terminal 2; open http://localhost:3000
```

Two terminals in one window: `sudo apt install -y tmux`, `tmux`, then Ctrl+B `%` splits it and Ctrl+B with an arrow
moves between the halves.

## 5. When something goes wrong

| What you see | Why | What to do |
|---|---|---|
| `permission denied` from `docker`, or `Docker is not running` (ktrg) | this login does not have the `docker` group yet | `newgrp docker`, or log out and back in; `groups` must list `docker` |
| `Cannot connect to the Docker daemon` | Docker is not running | `sudo systemctl enable --now docker` |
| `docker: 'compose' is not a docker command` | Compose is not installed | step 1, Docker Compose |
| `Invalid environment: … Expected string length` | an empty line in `.env` | comment it out (step 3) |
| `.env` changes do nothing | values exported earlier in this terminal | open a new terminal |
| `ports are not available` / `address already in use` | another database or server on that port | stop it, or change `POSTGRES_PORT` and `DATABASE_URL` |
| `Expected integer` for a number that looks right | Windows line endings in `.env` | `sed -i 's/\r$//' .env` |
| `bun: command not found` in a new terminal | `~/.bun/bin` is not on `PATH` | step 1, the `echo 'export PATH=…'` line, then `source ~/.bashrc` |
