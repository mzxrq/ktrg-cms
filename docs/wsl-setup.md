# Running the project in WSL (Linux inside Windows)

Follow `docs/linux-setup.md` inside the Ubuntu terminal, with these differences.

## Keep Windows programs out of Linux

WSL puts the Windows programs on the Linux `PATH`, so a `bun` or `bunx` installed on Windows can run instead of the Linux
one. It then fails on Linux files: `failed to symlink dependencies` with `apps\web` in the message, or `ktrg local`
fetching `next@latest` into a Windows Temp folder. Turn that off once:

```bash
sudo tee -a /etc/wsl.conf >/dev/null <<'EOF'
[interop]
appendWindowsPath = false
EOF
```

Then run `wsl --shutdown` in Windows PowerShell and open Ubuntu again. `which -a bun bunx` must show only `~/.bun/bin/...`.

## Other differences

- Keep the code under `~` (for example `~/ktrg-cms`), not under `/mnt/c/...`, which is much slower.
- After `sudo usermod -aG docker $USER`, closing the terminal is not enough: run `wsl --shutdown` in Windows PowerShell,
  or `newgrp docker` in the terminal.
- Docker Desktop's WSL integration also works instead of installing `docker.io` in Ubuntu; then the database runs on the
  Windows side.
- WSL shares `localhost` with Windows: the browser on Windows opens `http://localhost:…` as usual, and servers still
  running on Windows hold the same ports. Stop them first.
