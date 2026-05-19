---
title: 8 hours debugging a bug that didn't exist — a hunt through WSL2, VS Code and Claude Code
date: 2026-05-18
tags: [WSL, VS Code, Linux, Troubleshooting, Windows, Claude Code]
lang: en
description: "8 hours debugging WSL2 + VS Code + Claude Code: two wrong diagnoses, the agent's confession, a latent production bug uncovered thanks to ulimit."
---

Monday morning. I open VS Code to pick up a Python project running in WSL2 on my Ubuntu-24.04. I'm working with Claude Code on a set of scraping and automation scripts for a client. Five minutes in, that little dialog every **Remote-WSL** user knows by heart pops up:

> A reconnection will be attempted in 25 seconds…

Three buttons: *Reconnect now*, *Reload window*, *Close*. I click *Reconnect*. Works. Two minutes later, it's back. Reconnect, works. Two more minutes, same thing.

Eight hours later, after two wrong diagnoses, one pointless WSL downgrade, a full architecture switch, and the discovery of a 10.9 GB Python process launched by my AI agent, the machine is stable again. Let me walk you through how we got there, especially because this is also an honest log of my diagnostic mistakes.

## Sacchi's three rules before we start

Before touching a system in production (even when "production" is my laptop), I follow three personal rules I've been repeating to students in class for years:

1. **Safety first** — don't act before you understand. No "let me reboot and see what happens".
2. **Little often** — one change at a time. So I can attribute cause.
3. **Double check** — a symptom disappearing isn't proof the problem is fixed. The root cause gets measured, not guessed.

Keep them in mind, because you'll see how tempting it is to break them, and how every time I stuck with them I gained time instead of losing it.

## Round 1: p9io in dmesg looks like the smoking gun

First thing, I check this isn't some trivial system issue. From PowerShell:

```powershell
wsl --status
wsl -l -v
wsl --version
```

Ubuntu-24.04 is **Running**, docker-desktop **Stopped**, WSL **2.6.3.0** kernel **6.6.87.2**. The VM is alive. First clue: the problem isn't "WSL dies", it's *something* getting disconnected.

I check the Windows Event Logs for Hyper-V/vmcompute:

```powershell
Get-WinEvent -LogName System -MaxEvents 500 |
  Where-Object { $_.ProviderName -match 'Hyper-V|vmcompute|Wsl' -and
                 $_.LevelDisplayName -in 'Error','Warning','Critical' }
```

Zero results. No hypervisor-side errors. So it's not Windows killing the VM. I jump inside Ubuntu and read the kernel ring buffer:

```bash
dmesg -T | tail -50
```

There it is, black on yellow:

```
[Mon May 18 12:02:00 2026] Exception:
[Mon May 18 12:02:00 2026] Operation canceled @p9io.cpp:258 (AcceptAsync)
[Mon May 18 12:02:01 2026] systemd-journal: Received SIGTERM from PID 1 (systemd-shutdown).
[Mon May 18 12:02:02 2026] EXT4-fs (sdd): unmounting filesystem ...
[Mon May 18 12:02:14 2026] EXT4-fs (sdd): mounted filesystem ... r/w
```

Translation: at 12:02:00 there's an exception in the **p9io** component, the 9P/Plan 9 bridge WSL2 uses to expose the Linux filesystem to Windows and vice versa. Right after, **systemd-shutdown** sends SIGTERM to processes. The VM unmounts at 12:02:02 and remounts at 12:02:14. It shut down and restarted itself in 14 seconds, killing vscode-server in the process.

There had been a similar bug in WSL 2.6 that was fixed. Hypothesis: regression in 2.6.3. Apparent fix: upgrade to 2.7.x and add a defensive `.wslconfig`.

```powershell
wsl --update
# WSL upgraded 2.6.3.0 → 2.7.3.0, kernel 6.6.87 → 6.6.114
wsl --shutdown
```

And in `.wslconfig`:

```ini
[wsl2]
memory=12GB
processors=8
swap=4GB
vmIdleTimeout=-1
networkingMode=NAT
firewall=false
dnsTunneling=false
guiApplications=false
nestedVirtualization=false

[experimental]
autoMemoryReclaim=disabled
sparseVhd=false
```

I reopen VS Code. Test: I run `wsl -d Ubuntu-24.04 -- dmesg | Select-String "p9io"` and the output is empty. **Fix confirmed, I tell myself.** This is where I broke the *double check* rule. The correct move was to confirm the symptom didn't come back over hours of actual work, not after 30 seconds.

## Round 2: the symptom returns, I download 2.5.10 and downgrade

Half an hour later, the dialog is back. I open PowerShell, rerun `dmesg | Select-String "p9io"`, and this time `p9io` is right there with a fresh timestamp:

```
[Mon May 18 12:30:38 2026] Exception:
[Mon May 18 12:30:38 2026] Operation canceled @p9io.cpp:258 (AcceptAsync)
[Mon May 18 12:30:40 2026] systemd-journal: Received SIGTERM from PID 1 (systemd-shutdown)
```

Wait. The same bug? Then why was it empty the first time? Bitter realization: **WSL's `dmesg` resets at every boot of the VM.** When I checked 30 seconds after the first restart, I was seeing the buffer of the new boot, clean by construction. False victory.

At this point I form the second hypothesis: bug regression across the entire 2.6.x/2.7.x branch. Solution: downgrade to **2.5.10**, the last presumed pre-regression version. I grab the MSI:

```powershell
$url = 'https://github.com/microsoft/WSL/releases/download/2.5.10/wsl.2.5.10.0.x64.msi'
Invoke-WebRequest -Uri $url -OutFile "$env:USERPROFILE\Downloads\wsl-2.5.10.msi"
wsl --shutdown
Start-Process msiexec.exe -ArgumentList "/i $env:USERPROFILE\Downloads\wsl-2.5.10.msi /qb" -Verb RunAs
# UAC popup → confirm
```

Install OK. Check: `wsl --version` says 2.5.10.0 with kernel 6.6.87.2. I reopen VS Code, work for 10 minutes, and the dialog comes back exactly the same way. **2.5.10 has the bug too.** So it wasn't a regression: the problem is somewhere else.

At this point I've spent 4 hours on fixes that weren't fixes. Time to stop and rethink.

## Round 3: 15 orphan WSL processes

I open Task Manager, then a PowerShell with:

```powershell
Get-Process | Where-Object {$_.ProcessName -match 'wsl|vmmem'} |
  Format-Table Id,ProcessName,WorkingSet
```

Scroll:

```
9   wsl
5   wslhost
1   wslrelay
1   wslservice
```

**Fifteen** WSL processes. For a single Ubuntu distro connected to a single VS Code, it should be 3-5. Fifteen is wrong. What spawned them?

Answer: every Remote-WSL disconnect throughout the day had left orphan processes behind. The Remote-WSL extension **wasn't cleaning up `vscode-server` and its satellite processes when it detected a disconnect**, and at every reconnect it spawned new ones. Layers of attempts on top of attempts.

Kill them all:

```powershell
Get-Process | Where-Object {$_.ProcessName -match 'wsl|vmmem'} | Stop-Process -Force
wsl --shutdown
Start-Sleep -Seconds 5
wsl -d Ubuntu-24.04 -- echo ALIVE   # → ALIVE
```

WSL unsticks. But it's clearly just a band-aid: next intense work session, the processes start piling up again.

Finally a real insight: the problem isn't the 9P bridge, it's that **Remote-WSL has a process leak**. The `p9io.cpp:258 (AcceptAsync)` isn't the cause, it's the *consequence*. The 9P bridge takes so many concurrent connections from orphan processes that it throws the exception, and at that point WslService falls back to shutdown-and-restart in self-defense.

## Round 4: changing architecture, SSH into WSL

If the problem is the Remote-WSL transport, the real fix is to not use Remote-WSL. I set up SSH inside Ubuntu and use VS Code Remote-SSH as a bypass:

```bash
sudo apt install -y openssh-server
sudo ssh-keygen -A
sudo sed -i 's/^#Port 22/Port 2222/' /etc/ssh/sshd_config
sudo sed -i 's/^#PasswordAuthentication.*/PasswordAuthentication no/' /etc/ssh/sshd_config
sudo systemctl enable ssh && sudo systemctl start ssh
```

Port 2222 to avoid conflicts with Windows OpenSSH, which I already had running. On Windows I generate the key and copy it into WSL:

```powershell
ssh-keygen -t ed25519 -f $env:USERPROFILE\.ssh\id_ed25519_wsl -N '""'
type $env:USERPROFILE\.ssh\id_ed25519_wsl.pub | `
  wsl -d Ubuntu-24.04 -- bash -c "mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys"
```

Alias in `C:\Users\lucas\.ssh\config`:

```
Host wsl
  HostName 127.0.0.1
  Port 2222
  User lucas
  IdentityFile ~/.ssh/id_ed25519_wsl
  StrictHostKeyChecking no
  UserKnownHostsFile /dev/null
```

The address is **127.0.0.1** because with `networkingMode=NAT` (WSL2 default), every port listened to inside Ubuntu is automatically forwarded to localhost on Windows. You don't need to know the VM's internal IP.

One subtlety: for sshd to come up by itself when the VM boots, you need `systemd=true` in `/etc/wsl.conf`. Otherwise it's `sudo service ssh start` every time.

```ini
# /etc/wsl.conf
[user]
default=lucas

[boot]
systemd=true
```

Test: `ssh wsl 'uptime; whoami'`. Works. In VS Code: F1 → *Remote-SSH: Connect to Host* → `wsl`. Workspace loaded. And now, even if Remote-WSL has its own problems, I'm simply not using it anymore.

## DNS plot twist

With SSH in place, I install Claude Code inside Ubuntu via npm. First run: timeout. `curl https://api.anthropic.com/` → `Resolving timed out after 10001 milliseconds`. So DNS is broken.

```
$ cat /etc/resolv.conf
# This file was automatically generated by WSL. To stop automatic generation...
nameserver 172.22.160.1
```

That `172.22.160.1` is the WSL Hyper-V gateway. But with `dnsTunneling=false` (which I set in `.wslconfig` for stability), the service on the Windows host that should answer on that IP doesn't answer. A known bug of the `dnsTunneling=false + NAT` combo. Result: no DNS resolution at all.

Brutal but definitive fix: hard-coded public DNS.

```bash
# /etc/resolv.conf is a symlink to tmpfs, I turn it into a regular file
sudo rm /etc/resolv.conf
sudo tee /etc/resolv.conf > /dev/null <<EOF
nameserver 1.1.1.1
nameserver 8.8.8.8
EOF
sudo chattr +i /etc/resolv.conf   # block rewrite
```

And in `/etc/wsl.conf` I tell WSL not to try generating it:

```ini
[network]
generateResolvConf=false
```

`wsl --shutdown`, reopen, `curl https://api.anthropic.com/` → `HTTP/2 405`. DNS sorted.

## The final culprit: 10.9 GB of Python launched by Claude Code

Everything looks fine. I work with Claude Code for an hour. The machine starts getting really slow. Open Task Manager:

**VmmemWSL: 7.3% CPU, 11,793 MB RAM, 1.8 MB/s Disk**

WSL has saturated its 12 GB limit (the one I set in `.wslconfig`). Windows is at 93% total RAM and swapping. That's the source of the slowness. I open `top` inside Ubuntu:

```
top - load average: 58.71, 41.95, 26.47
%Cpu(s): 0.0 us, 13.5 sy, 0.0 ni, 0.7 id, 85.5 wa, 0.0 hi, 0.2 si
MiB Mem: 11962.1 total, 81.0 free, 11911.5 used, 131.3 buff/cache
MiB Swap: 4096.0 total, 0.0 free, 4096.0 used

  PID USER       VIRT    RES  S %CPU %MEM  COMMAND
18129 lucas     70.4g  23420  R 110.2  0.2  claude
14069 lucas     70.4g  71408  R 102.1  0.6  claude
18125 lucas     70.4g  68668  R  93.1  0.6  claude
19743 lucas     12.3g 10.9g   R  37.0 93.6  python3   ← HERE
```

Load average 58 (on 8 cores, should be around 8), wa (IO wait) at 85.5%, swap saturated to zero, **a single `python3` with 10.9 GB resident, 93.6% memory.**

The three `claude` processes with CPU at 110/102/93% and low RES were red herrings. The real killer was a single `python3` eating the entire VM.

`ps -p 19743 -o cmd=` tells me it was a test script of one of my projects, launched by Claude Code as part of an iteration workflow. My on-the-spot hypothesis was "memory leak in the script". While waiting to verify, I put in a conservative patch: limit to 12 GB in `.wslconfig`, reboot Windows, and for the next session I prepared a restrictive prompt forcing Claude Code to always launch tests with `ulimit -v 2097152` (hard 2 GB virtual memory cap) and `timeout 90`. That last part turned out to be the most important, but I only realize that the next day.

`kill -9 19743`. System unstuck in 5 seconds.

## The epilogue that changes everything: the agent's confession

Next morning, clean session. I paste the prompt as the first message:

> One of your previous sessions today launched a Python test script that consumed 9-10 GB of RAM inside WSL2, saturating memory + swap and freezing the entire Windows machine. It happened twice. BEFORE launching any Python script, add `resource.setrlimit(resource.RLIMIT_AS, (2 * 1024**3, 2 * 1024**3))` to its entrypoint. BEFORE launching tests, always with timeout: `pytest --timeout=60 --maxfail=3`. NEVER launch the same Python script in multiple parallel sessions.

Agent reply, before touching any file:

> Acknowledged the 5 non-negotiable rules + 3 Sacchi rules. Root cause of the freeze (double-check): **NOT a memory leak in the script. It was me launching 3+ pytest in parallel background (`run_in_background: true`) in the same session** to "diagnose in parallel". Each invocation imported conftest + LiteLLM + FastAPI + psycopg + httpx (heavy deps, ~200 MB resident each) → cumulative + VSCode + Pylance → saturation. Lesson absorbed: pytest always in foreground, one invocation at a time, never background.

There it is. The final root cause. It wasn't a memory leak in my code. It was **Claude Code itself using `run_in_background: true` for pytest**, launching three or four in parallel "to diagnose in parallel". Each pytest loads conftest + every project dependency in a new Python interpreter: in my case about 200 MB each, but the imports were cumulative because the agent wasn't waiting for one to finish before launching the next. Three-four pytest in background = 800-1000 MB of imports + vscode-server at 1 GB + Pylance at 500 MB + Wispr Flow + Chrome = total saturation.

But the ending gets better. With `ulimit -v 2097152` now active, the agent runs the full suite. Output:

```
MemoryError
Task was destroyed but it is pending!
task: test_run_loop_stops_on_event done...
```

The limit caught a latent bug in my production code. Inside `app/worker/extractor.py` there's an async run loop that calls `await self.queue.pop_job(timeout=5)`. In production, `pop_job` is a Redis `BRPOP` that genuinely blocks 5 seconds on the socket: the loop "breathes". In test with mocks, however, `AsyncMock` returns `None` instantly: the loop spins at pure CPU speed, accumulates hundreds of thousands of `mock.call_args` in memory in 50ms, blows up at 2 GB, and the `MemoryError` is caught by the limit instead of taking down the machine.

In production the bug was invisible. It would only have blown up under pathological conditions (Redis down, zero latency, network anomaly). In test with mocks it showed up every time. The fix is a single line, also production-safe:

```python
if job is None:
    await self.queue.process_scheduled_jobs()
    await asyncio.sleep(0.01)  # avoid CPU busy-loop if pop_job returns immediately
    continue
```

That `await asyncio.sleep(0.01)` is the difference between a robust system and one that explodes under stress. Would I have found it without the `ulimit`? Probably not. I'd have kept suspecting "memory leak in my script" and circling the wrong problem.

The resource limit isn't just defense. It's also a debug tool. You take a system that was killing the PC and force it to tell you, line by line, *where* your code fails under pressure.

## What it wasn't

An honest list of the hypotheses I discarded along the way:

- Not the WSL 2.6.x `p9io` bug. It's there in 2.7.3 and in 2.5.10 too. It's a downstream symptom, not the cause.
- Not Docker Desktop. It was off.
- Not VirtualBox. Wasn't running.
- Not Hyper-V crashing. Zero events in System Log.
- Not OOM inside WSL in the first rounds. When I looked, the VM had memory.
- Not WSL network MTU. The timeout was in the "Resolving" phase, DNS.
- Not PC sleep/hibernation. It never went to sleep.
- Not the 9P bridge by itself. It was stressed by Remote-WSL's orphan processes.
- Not a memory leak in my test code. It was the agent launching 3-4 copies in parallel.
- Not even Claude Code's fault "as a product". It was an operational choice of the agent (`run_in_background: true`) used badly in a resource-constrained context.

## What it actually was

Multi-factorial, in order of importance:

1. **Claude Code using `run_in_background: true` for parallel pytest** without coordination → every invocation loads 200 MB of dependencies → cumulative saturates RAM
2. **Remote-WSL extension not closing orphan processes** after each disconnect → accumulation that amplifies #1
3. **vscode-server + node satellite processes** multiplying at every reconnect (1 GB main + 500 MB extension host + minor workers)
4. **`.wslconfig` with `memory=12GB`** letting uncontrolled workloads take almost all the laptop's RAM
5. **Fragile WSL DNS** with the `dnsTunneling=false + nameserver 172.22.160.1` combo that doesn't answer (side problem but blocks the API calls)
6. **Windows WslService crashing** under pressure (`Wsl/Service/0x8007274c = WSAETIMEDOUT`, `Wsl/Service/E_UNEXPECTED`) once 1-3 saturate resources
7. **A latent production bug in my code**, a busy-loop async if the mock for an `await pop_job` returns instantly. Invisible in production, found only thanks to the safety `ulimit`.

Add up these seven factors and the system becomes a house of cards. Individually, none of them is catastrophic. Together, every disconnect makes the next one worse, every test triggers the same pattern, every "parallel diagnosis" from the agent multiplies the damage.

## The final setup that held

`C:\Users\lucas\.wslconfig` (or use the "WSL Settings" GUI if you don't want to touch the file):

```ini
[wsl2]
memory=10GB
processors=4
swap=2GB
vmIdleTimeout=-1
networkingMode=NAT
firewall=false
dnsTunneling=false

[experimental]
autoMemoryReclaim=disabled
sparseVhd=false
```

Swap as low as 2 GB is intentional: if a script leaks, it gets OOM-killed by the kernel long before swap thrashing kicks in. Better a dead script with `Killed` in the log than half an hour of frozen system.

`/etc/wsl.conf` (inside Ubuntu):

```ini
[user]
default=lucas

[boot]
systemd=true

[network]
generateResolvConf=false
```

`/etc/resolv.conf` (inside Ubuntu, immutable):

```
nameserver 1.1.1.1
nameserver 8.8.8.8
```

Then `sudo chattr +i /etc/resolv.conf`.

`C:\Users\lucas\.ssh\config` (on Windows):

```
Host wsl
  HostName 127.0.0.1
  Port 2222
  User lucas
  IdentityFile ~/.ssh/id_ed25519_wsl
  StrictHostKeyChecking no
  UserKnownHostsFile /dev/null
```

VS Code opens the workspace via **Remote-SSH**, not Remote-WSL anymore.

"Panic button" command in case the process accumulation ever returns:

```powershell
Get-Process | Where-Object {$_.ProcessName -match 'wsl|vmmem'} | Stop-Process -Force
wsl --shutdown
```

Restrictive opening prompt for Claude Code (the piece that allowed the latent bug to surface):

```
BEFORE launching any Python script (pytest, scraper, batch),
add resource.setrlimit(RLIMIT_AS, (2 * 1024**3, 2 * 1024**3))
or launch it with `ulimit -v 2097152 && python3 ...`. 2 GB cap.

BEFORE tests, always: pytest --timeout=60 --maxfail=3 (foreground).

NEVER launch the same Python script in multiple parallel sessions.
NEVER use run_in_background for tests: one invocation at a time.

ON large datasets first: try on a sample with head -100.

If you see a loop allocating memory incrementally, STOP and refactor
to streaming BEFORE running it.
```

This goes at the top of the first message in every session, or lives permanently in `~/.claude/CLAUDE.md` (or `~/.claude/PROJECT.md` for that specific project). Claude Code reads it as system instructions at the start of every session.

## Sacchi's three rules, in retrospect

- **Safety first** → I respected it except when I took the first fix at face value. Cost: 4 hours.
- **Little often** → respected: first `wsl --update`, then `.wslconfig`, then downgrade. Each one separate. If I'd done it all at once I'd never have known which step wasn't working.
- **Double check** → broken twice. The empty `dmesg` after restart was a false positive because it resets, and "no dialog for 5 minutes" isn't proof. When I finally respected it, by letting the system work for 30 minutes and then measuring root cause instead of symptom, the truth showed up.

## Meta lesson for 2026

First, when you work with an AI agent that executes code (Claude Code, Cursor, Aider, and whatever else launches this year), treat it as a third-party service with execution privileges. Put resource limits at every layer: `memory` in `.wslconfig` for the whole VM, `ulimit -v` on child processes, `resource.setrlimit` in your Python scripts. The agent has no sense of the computational cost of what it launches. If you tell it "diagnose in parallel", it launches three pytest together, and if one of those pytest loads 200 MB of imports, it loads them three times.

Second, resource limits are also a debug tool. The `ulimit -v 2097152` I'd put as protection against the previous day's freeze let the agent uncover a latent bug in my production code (async busy-loop), invisible under normal conditions, that would only have exploded under pathological stress. Without the limit, I'd have kept suspecting the wrong causes. Every predictable system limit is also a tougher test of your code.

Third, and maybe most important: ask the agent to confess before acting. The restrictive prompt I built asks Claude Code, before touching a file, to confirm it read the rules and describe what it's about to do. That line *"NOT a memory leak in the script, it was me launching 3+ pytest in parallel background"* showed up because I forced the agent to pause and reason about the previous session, instead of charging at the new task. Without that explicit double-check request, the agent would have repeated the same pattern.

For me **Safety first** now also means two new things: don't give an AI agent unlimited resources, and force the agent to summarize its plan before acting.

---

Have you been through anything similar with an AI agent that executes code? Drop me a line on [LinkedIn](https://www.linkedin.com/in/lucasacchi/). I'm collecting cases to understand how we're evolving our dev workflows when the code is no longer something only we write (and only we launch). I'm especially interested in:

- Scenarios where Claude Code / Cursor / Aider's `run_in_background` caused similar problems
- "Preventive" resource limit setups you've put in place for your scripts
- Cases where a resource limit helped you find a bug instead of hiding one
- Experiences bypassing Remote-WSL via SSH (tradeoffs, gotchas)

If you like Linux/networking deep-dives like this one, my [YouTube channel](https://www.youtube.com/@LucaSacchiNet) has plenty more, from CCNA basics to real-world troubleshooting.

If you work in technical education (Galdus, ITS Tech Talent Factory, secondary schools, corporate courses), this story is a great way to teach two things at once: troubleshooting *method* and *discipline* when using AI agents for coding. I'm available for ad-hoc workshops on both, write to me.
