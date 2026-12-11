# Running the project on Linux

For an Ubuntu PC (24.04 or newer; other distributions need their own package names). WSL on Windows works the same way,
with the extra step at the end. Every command runs in a normal terminal as your own user, not as root.

## 1. Tools

```bash
sudo apt update
sudo apt install -y git curl unzip docker.io docker-compose-v2
sudo usermod -aG docker $USER      # use docker without sudo (ktrg runs plain "docker")
```

Log out and back in (or restart), then check: `docker ps` must work without `sudo`.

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

Clone it onto the Linux disk (under your home folder). Do not copy a folder over from Windows: its `node_modules` and
`.next` do not work on Linux.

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

Two terminals in one window: `sudo apt install tmux`, `tmux`, then Ctrl+B `%` splits it and Ctrl+B with an arrow moves
between the halves.

## 5. When something goes wrong

| What you see | Why | What to do |
|---|---|---|
| `failed to symlink dependencies`, paths with `\` | a Windows `bun` ran (WSL) | `which -a bun bunx`; see "WSL" below |
| `Docker is not running` (ktrg) | your user cannot use Docker | `sudo usermod -aG docker $USER`, log out and in; `sudo systemctl start docker` |
| `Invalid environment: … Expected string length` | an empty line in `.env` | comment it out (step 3) |
| `.env` changes do nothing | values exported earlier in this terminal | open a new terminal |
| `ports are not available` / `address already in use` | another database or server on that port | stop it, or change `POSTGRES_PORT` and `DATABASE_URL` |
| `Expected integer` for a number that looks right | Windows line endings in `.env` | `sed -i 's/\r$//' .env` |

## WSL (Linux inside Windows)

WSL also puts the Windows programs on the Linux `PATH`, so a `bun` or `bunx` installed on Windows can run instead of the
Linux one and fail on Linux files. Turn that off once:

```bash
sudo tee -a /etc/wsl.conf >/dev/null <<'EOF'
[interop]
appendWindowsPath = false
EOF
```

Then `wsl --shutdown` in Windows PowerShell and open Ubuntu again. `which -a bun` must show only `~/.bun/bin/bun`.
Keep the code under `~` (not `/mnt/c/...`, which is much slower). The browser on Windows opens `http://localhost:…` as
usual.
