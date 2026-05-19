---
title: 8 ore di debug per scoprire che il bug non esisteva — caccia su WSL2, VS Code e Claude Code
date: 2026-05-18
tags: [WSL, VS Code, Linux, Troubleshooting, Windows, Claude Code]
lang: it
description: "8 ore di debug WSL2 + VS Code + Claude Code: due diagnosi sbagliate, la confessione dell'agente, un bug latente di produzione scoperto grazie a ulimit."
---

Lunedì mattina, apro VS Code per riprendere un progetto Python che gira in WSL2 sulla mia Ubuntu-24.04. Sto lavorando con Claude Code su un set di script di scraping e automazione per un cliente. Cinque minuti dopo, compare quella finestrella che chi usa **Remote-WSL** conosce a memoria:

> Verrà effettuato un tentativo di riconnessione tra 25 secondi…

Tre pulsanti: *Riconnetti ora*, *Ricarica finestra*, *Chiudi*. Clicco *Riconnetti*. Funziona. Due minuti dopo, riappare. Riconnetto, funziona. Altri due minuti, di nuovo.

Otto ore dopo, dopo due diagnosi sbagliate, un downgrade di WSL inutile, un cambio di architettura completo e la scoperta di un processo Python da 10.9 GB lanciato dal mio agente AI, il PC torna stabile. Ti racconto come ci siamo arrivati, soprattutto perché questo articolo è anche una cronaca onesta dei miei errori di diagnosi.

## Le tre regole di Sacchi prima di partire

Prima di toccare un sistema in produzione (anche se "produzione" è il mio laptop), io applico tre regole personali che ripeto agli studenti in aula da anni:

1. **Safety first** — non agire prima di capire. Niente "riavvio il PC e vediamo".
2. **Little often** — un cambio alla volta. Così so attribuire causa.
3. **Double check** — il sintomo che sparisce non è prova che il problema sia risolto. La causa root va misurata, non dedotta.

Tienitele in mente, perché vedremo come la tentazione di violarle è continua, e come ogni volta che le ho rispettate ci ho guadagnato tempo invece di perderlo.

## Round 1: il p9io nel dmesg sembra la pistola fumante

Prima cosa, controllo che non sia una banalità di sistema. Da PowerShell:

```powershell
wsl --status
wsl -l -v
wsl --version
```

Ubuntu-24.04 risulta **Running**, docker-desktop **Stopped**, WSL **2.6.3.0** kernel **6.6.87.2**. VM viva. Primo indizio: il problema non è "WSL muore", è qualcosa che si scollega.

Controllo gli Event Log di Windows per Hyper-V/vmcompute:

```powershell
Get-WinEvent -LogName System -MaxEvents 500 |
  Where-Object { $_.ProviderName -match 'Hyper-V|vmcompute|Wsl' -and
                 $_.LevelDisplayName -in 'Error','Warning','Critical' }
```

Zero risultati. Niente errori hypervisor-side. Quindi non è Windows che ammazza la VM. Salto dentro Ubuntu e leggo il kernel ring buffer:

```bash
dmesg -T | tail -50
```

Eccola lì, nero su giallo:

```
[Mon May 18 12:02:00 2026] Exception:
[Mon May 18 12:02:00 2026] Operation canceled @p9io.cpp:258 (AcceptAsync)
[Mon May 18 12:02:01 2026] systemd-journal: Received SIGTERM from PID 1 (systemd-shutdown).
[Mon May 18 12:02:02 2026] EXT4-fs (sdd): unmounting filesystem ...
[Mon May 18 12:02:14 2026] EXT4-fs (sdd): mounted filesystem ... r/w
```

Tradotto: alle 12:02:00 c'è un'eccezione nel componente **p9io**, il bridge 9P/Plan 9 che WSL2 usa per esporre il filesystem Linux a Windows e viceversa. Subito dopo, **systemd-shutdown** manda SIGTERM ai processi. La VM viene smontata alle 12:02:02 e rimontata alle 12:02:14. Si è spenta e riavviata da sola in 14 secondi, uccidendo vscode-server nel processo.

Era già successo un bug simile in WSL 2.6 che era stato fixato. Ipotesi: regression in 2.6.3. Soluzione apparente: aggiornare alla 2.7.x e mettere un `.wslconfig` difensivo.

```powershell
wsl --update
# WSL aggiornato 2.6.3.0 → 2.7.3.0, kernel 6.6.87 → 6.6.114
wsl --shutdown
```

E nel `.wslconfig`:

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

Riapro VS Code. Test: lancio `wsl -d Ubuntu-24.04 -- dmesg | Select-String "p9io"` e l'output è vuoto. **Fix confermato, mi dico.** Ed è qui che ho violato la regola del *double check*. Andava confermato che il sintomo non si presentasse per ore di lavoro reale, non dopo 30 secondi.

## Round 2: il sintomo torna, scarico la 2.5.10 e faccio downgrade

Mezz'ora dopo, il dialog torna. Apro PowerShell, rilancio il check `dmesg | Select-String "p9io"`, e questa volta il `p9io` è di nuovo lì con timestamp recente:

```
[Mon May 18 12:30:38 2026] Exception:
[Mon May 18 12:30:38 2026] Operation canceled @p9io.cpp:258 (AcceptAsync)
[Mon May 18 12:30:40 2026] systemd-journal: Received SIGTERM from PID 1 (systemd-shutdown)
```

Aspetta. Lo stesso bug? Allora la prima volta perché era stato vuoto? Riflessione amara: **il `dmesg` di WSL si azzera ad ogni boot della VM.** Quando avevo controllato 30 secondi dopo il primo restart, vedevo solo il buffer della nuova boot, pulito per costruzione. Falsa vittoria.

A questo punto formulo la seconda ipotesi: bug regression in tutta la branch 2.6.x/2.7.x. Soluzione: downgrade alla **2.5.10**, l'ultima versione pre-regress presunta. Scarico il MSI:

```powershell
$url = 'https://github.com/microsoft/WSL/releases/download/2.5.10/wsl.2.5.10.0.x64.msi'
Invoke-WebRequest -Uri $url -OutFile "$env:USERPROFILE\Downloads\wsl-2.5.10.msi"
wsl --shutdown
Start-Process msiexec.exe -ArgumentList "/i $env:USERPROFILE\Downloads\wsl-2.5.10.msi /qb" -Verb RunAs
# UAC popup → confermo
```

Installazione OK. Verifica: `wsl --version` mi dice 2.5.10.0 con kernel 6.6.87.2. Riapro VS Code, lavoro 10 minuti, e il dialog torna lo stesso. **Anche la 2.5.10 ha il bug.** Quindi non era una regression: il problema è da un'altra parte.

A questo punto ho speso 4 ore in fix che non sono stati fix. È il momento di fermarsi e ripensare.

## Round 3: 15 processi WSL orfani

Apro il Task Manager e poi un PowerShell con:

```powershell
Get-Process | Where-Object {$_.ProcessName -match 'wsl|vmmem'} |
  Format-Table Id,ProcessName,WorkingSet
```

Scorri:

```
9   wsl
5   wslhost
1   wslrelay
1   wslservice
```

**Quindici** processi WSL. Per una singola distro Ubuntu connessa a un singolo VS Code, dovrebbero essere 3-5. Quindici è anomalo. Cosa li ha generati?

Risposta: ogni disconnessione del Remote-WSL della giornata aveva lasciato processi orfani. La extension Remote-WSL **non puliva il `vscode-server` e i suoi processi satellite quando rilevava il disconnect**, e a ogni reconnect ne spawnava di nuovi. Stratificazione di tentativi su tentativi.

Killati tutti:

```powershell
Get-Process | Where-Object {$_.ProcessName -match 'wsl|vmmem'} | Stop-Process -Force
wsl --shutdown
Start-Sleep -Seconds 5
wsl -d Ubuntu-24.04 -- echo ALIVE   # → ALIVE
```

WSL sblocca. Ma è chiaro che è solo un cerotto: alla prossima sessione di lavoro intensiva i processi ricominciano ad accumularsi.

Insight finalmente vero: il problema non è il bridge 9P, è che **Remote-WSL ha un leak di processi**. Il `p9io.cpp:258 (AcceptAsync)` non è la causa, è la *conseguenza*. Il bridge 9P riceve così tante connessioni concorrenti dai processi orfani che genera l'eccezione, e a quel punto WslService va in difesa shutdown-and-restart.

## Round 4: cambio di architettura, SSH dentro WSL

Se il problema è il transport di Remote-WSL, la soluzione vera è non usare Remote-WSL. Configuro SSH dentro Ubuntu e VS Code Remote-SSH come bypass:

```bash
sudo apt install -y openssh-server
sudo ssh-keygen -A
sudo sed -i 's/^#Port 22/Port 2222/' /etc/ssh/sshd_config
sudo sed -i 's/^#PasswordAuthentication.*/PasswordAuthentication no/' /etc/ssh/sshd_config
sudo systemctl enable ssh && sudo systemctl start ssh
```

Porta 2222 per evitare conflitti con OpenSSH di Windows che avevo già attivo. Su Windows genero la chiave e la copio dentro WSL:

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

L'indirizzo è **127.0.0.1** perché con `networkingMode=NAT` (default WSL2) tutte le porte ascoltate dentro Ubuntu sono automaticamente forwardate sul localhost di Windows. Non serve sapere l'IP interno della VM.

Una sottigliezza: per far partire sshd da solo all'avvio della VM serve `systemd=true` in `/etc/wsl.conf`, altrimenti devi fare `sudo service ssh start` ogni volta.

```ini
# /etc/wsl.conf
[user]
default=lucas

[boot]
systemd=true
```

Test: `ssh wsl 'uptime; whoami'`. Funziona. In VS Code: F1 → *Remote-SSH: Connect to Host* → `wsl`. Workspace caricato. E adesso, anche se Remote-WSL avesse i suoi problemi, semplicemente non lo sto più usando.

## Plot twist DNS

Settato il setup SSH, installo Claude Code dentro Ubuntu via npm. Prima esecuzione: timeout. `curl https://api.anthropic.com/` → `Resolving timed out after 10001 milliseconds`. Quindi DNS rotto.

```
$ cat /etc/resolv.conf
# This file was automatically generated by WSL. To stop automatic generation...
nameserver 172.22.160.1
```

Quel `172.22.160.1` è il gateway WSL Hyper-V. Ma con `dnsTunneling=false` (che ho impostato io nel `.wslconfig` per stabilità), il servizio sull'host Windows che dovrebbe rispondere su quell'IP non risponde. Bug noto della combo `dnsTunneling=false + NAT`. Risultato: nessuna risoluzione DNS.

Fix brutale ma definitivo: DNS pubblici fissi.

```bash
# /etc/resolv.conf è un symlink al tmpfs, lo trasformo in file regolare
sudo rm /etc/resolv.conf
sudo tee /etc/resolv.conf > /dev/null <<EOF
nameserver 1.1.1.1
nameserver 8.8.8.8
EOF
sudo chattr +i /etc/resolv.conf   # blocca riscrittura
```

E nel `/etc/wsl.conf` aggiungo che WSL non deve provare a generarlo:

```ini
[network]
generateResolvConf=false
```

`wsl --shutdown`, riapro, `curl https://api.anthropic.com/` → `HTTP/2 405`. DNS risolto.

## Il colpevole finale: 10.9 GB di Python lanciato da Claude Code

Tutto sembra OK. Lavoro con Claude Code per un'ora. Il PC inizia a essere molto lento. Apro Task Manager:

**VmmemWSL: 7.3% CPU, 11.793 MB RAM, 1.8 MB/s Disk**

WSL ha saturato i suoi 12 GB di limite (quelli che avevo settato nel `.wslconfig`). Windows è al 93% di RAM totale e sta swappando. Da qui la lentezza. Apro `top` dentro Ubuntu:

```
top - load average: 58.71, 41.95, 26.47
%Cpu(s): 0.0 us, 13.5 sy, 0.0 ni, 0.7 id, 85.5 wa, 0.0 hi, 0.2 si
MiB Mem: 11962.1 total, 81.0 free, 11911.5 used, 131.3 buff/cache
MiB Swap: 4096.0 total, 0.0 free, 4096.0 used

  PID USER       VIRT    RES  S %CPU %MEM  COMMAND
18129 lucas     70.4g  23420  R 110.2  0.2  claude
14069 lucas     70.4g  71408  R 102.1  0.6  claude
18125 lucas     70.4g  68668  R  93.1  0.6  claude
19743 lucas     12.3g 10.9g   R  37.0 93.6  python3   ← QUI
```

Load average 58 (su 8 core, dovrebbe essere circa 8), wa (wait IO) all'85.5%, swap saturato a zero, **un singolo `python3` con 10.9 GB residenti, 93.6% memoria.**

I tre `claude` con CPU 110/102/93% e RES bassa erano red herring. Il vero killer era un `python3` che si stava mangiando la VM intera.

`ps -p 19743 -o cmd=` mi dice che era uno script di test di un mio progetto, lanciato da Claude Code come parte di un workflow di iterazione. La mia ipotesi sul momento era "memory leak nello script". In attesa di verificarla ho messo una toppa conservativa: limite a 12 GB nel `.wslconfig`, riavvio Windows, e per la sessione successiva ho preparato un prompt restrittivo che imponesse a Claude Code di lanciare i test sempre con `ulimit -v 2097152` (limite hard a 2 GB virtual memory) e `timeout 90`. Quest'ultima parte si è rivelata la più importante, ma lo scopro solo il giorno dopo.

`kill -9 19743`. Sistema sbloccato in 5 secondi.

## L'epilogo che cambia tutto: la confessione dell'agente

La mattina dopo, sessione pulita. Incollo il prompt nel primo messaggio:

> Oggi una tua sessione precedente ha lanciato uno script Python di test che ha consumato 9-10 GB di RAM dentro WSL2, saturando memoria + swap e congelando l'intera macchina Windows. È successo due volte. PRIMA di lanciare qualsiasi script Python, aggiungi al suo entrypoint `resource.setrlimit(resource.RLIMIT_AS, (2 * 1024**3, 2 * 1024**3))`. PRIMA di lanciare i test, sempre con timeout: `pytest --timeout=60 --maxfail=3`. MAI lanciare lo stesso script Python in più sessioni parallele.

Risposta dell'agente, prima di toccare un file:

> Confermo lettura delle 5 regole non-negoziabili + 3 regole Sacchi. Causa root del freeze (double-check): **NON era memory leak nello script. Era io che lanciavo 3+ pytest in background paralleli (`run_in_background: true`) nella stessa sessione** per "diagnosticare in parallelo". Ogni invocazione importava conftest + LiteLLM + FastAPI + psycopg + httpx (deps pesanti, circa 200 MB residenti each) → cumulato + VSCode + Pylance → saturazione. Lezione recepita: pytest sempre in foreground, una invocazione alla volta, mai background.

Eccola, la causa root finale. Non era un memory leak nel mio codice. Era **Claude Code stesso che usava `run_in_background: true` per pytest** lanciandone tre o quattro in parallelo "per diagnosticare in parallelo". Ogni pytest carica conftest + tutte le dipendenze del progetto in un nuovo interprete Python: nel mio caso circa 200 MB ciascuno, ma le import erano cumulative perché l'agente non aspettava il completamento dell'uno prima di lanciare l'altro. Tre-quattro pytest in background = 800-1000 MB di import + il VSCode-server da 1 GB + Pylance da 500 MB + Wispr Flow + Chrome = saturazione totale.

Ma il finale è ancora più bello. Con il `ulimit -v 2097152` ora attivo, l'agente lancia la suite full. Output:

```
MemoryError
Task was destroyed but it is pending!
task: test_run_loop_stops_on_event done...
```

Il limite ha catturato un bug latente nel mio codice di produzione. Dentro `app/worker/extractor.py` c'è un async run loop che chiama `await self.queue.pop_job(timeout=5)`. In produzione, `pop_job` è una `BRPOP` di Redis che blocca davvero 5 secondi sul socket: il loop "respira". In test mock, però, `AsyncMock` ritorna `None` istantaneamente: il loop gira a velocità CPU pure, accumula centinaia di migliaia di `mock.call_args` in memoria per 50ms, esplode a 2 GB e il `MemoryError` viene catturato dal limit invece di stendere la macchina.

In produzione il bug era invisibile. Sarebbe esploso solo in condizioni patologiche (Redis down, latenza zero, network anomalo). In test con mock, si manifestava ogni volta. Il fix è una riga, anche production-safe:

```python
if job is None:
    await self.queue.process_scheduled_jobs()
    await asyncio.sleep(0.01)  # avoid CPU busy-loop if pop_job returns immediately
    continue
```

Quel `await asyncio.sleep(0.01)` è la differenza tra un sistema robusto e uno che esplode in condizioni di stress. L'avrei mai trovato senza il `ulimit`? Probabilmente no. Avrei continuato a sospettare "memory leak nel mio script" e a girare attorno al problema sbagliato.

Il limite di risorse non è solo difesa. È anche debug tool. Prendi un sistema che stava ammazzando il PC e lo costringi a dirti, riga per riga, *dove* il tuo codice cede sotto pressione.

## Cosa non era

Lista onesta delle ipotesi che ho scartato lungo la strada:

- Non era il bug `p9io` di WSL 2.6.x. Esiste anche in 2.7.3 e in 2.5.10. È un sintomo a valle, non la causa.
- Non era Docker Desktop. Era spento.
- Non era VirtualBox. Non era in esecuzione.
- Non era Hyper-V che crashava. Zero eventi nei System Log.
- Non era OOM dentro WSL nei primi round. Quando guardavo, la VM aveva memoria.
- Non era il MTU della rete WSL. Il timeout era in fase "Resolving", DNS.
- Non era una sleep/hibernation del PC. Non andava mai in sleep.
- Non era il bridge 9P di per sé. Era stressato dai processi orfani di Remote-WSL.
- Non era un memory leak nel mio codice di test. Era l'agente che ne lanciava 3-4 copie in parallelo.
- Non era nemmeno colpa di Claude Code "come prodotto". Era una scelta operativa dell'agente (`run_in_background: true`) usata male in un contesto a risorse limitate.

## Cosa era davvero

Multi-fattoriale, in ordine di importanza:

1. **Claude Code che usa `run_in_background: true` per pytest paralleli** senza coordinarli → ogni invocazione carica 200 MB di dipendenze → cumulato satura RAM
2. **Remote-WSL extension che non chiude i processi orfani** dopo ogni disconnect → accumulo che amplifica il problema sopra
3. **vscode-server + processi node satellite** che si moltiplicano ad ogni reconnect (1 GB main + 500 MB extension host + worker minori)
4. **`.wslconfig` con `memory=12GB`** che permetteva a workload non controllati di prendersi quasi tutta la RAM del laptop
5. **DNS WSL fragile** con la combo `dnsTunneling=false + nameserver 172.22.160.1` che non risponde (problema laterale ma blocca le API call)
6. **WslService di Windows che crasha** sotto pressione (`Wsl/Service/0x8007274c = WSAETIMEDOUT`, `Wsl/Service/E_UNEXPECTED`) quando i punti 1-3 saturano risorse
7. **Bug latente di produzione nel mio codice**, un busy-loop async se il mock di un `await pop_job` ritorna istantaneamente. Invisibile in produzione, trovato solo grazie al `ulimit` di safety.

Quando si sommano questi sette fattori, il sistema diventa un castello di carte. Singolarmente nessuno di loro è catastrofico. Insieme, ogni disconnect peggiora il prossimo, ogni test scatena lo stesso pattern, ogni "diagnostica in parallelo" dell'agente moltiplica il danno.

## Il setup finale che ha tenuto

`C:\Users\lucas\.wslconfig` (sostituibile dalla GUI di "WSL Settings" se non vuoi toccare il file):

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

Lo swap basso a 2 GB è intenzionale: se uno script va in leak, viene OOM-killato dal kernel molto prima di iniziare lo swap thrashing. Meglio uno script morto con `Killed` nel log che mezz'ora di sistema bloccato.

`/etc/wsl.conf` (dentro Ubuntu):

```ini
[user]
default=lucas

[boot]
systemd=true

[network]
generateResolvConf=false
```

`/etc/resolv.conf` (dentro Ubuntu, immutabile):

```
nameserver 1.1.1.1
nameserver 8.8.8.8
```

E poi `sudo chattr +i /etc/resolv.conf`.

`C:\Users\lucas\.ssh\config` (su Windows):

```
Host wsl
  HostName 127.0.0.1
  Port 2222
  User lucas
  IdentityFile ~/.ssh/id_ed25519_wsl
  StrictHostKeyChecking no
  UserKnownHostsFile /dev/null
```

VS Code apre il workspace via **Remote-SSH**, non più Remote-WSL.

Comando "panic button" se mai dovesse ricapitare l'accumulo processi:

```powershell
Get-Process | Where-Object {$_.ProcessName -match 'wsl|vmmem'} | Stop-Process -Force
wsl --shutdown
```

Prompt restrittivo di apertura sessione per Claude Code (il pezzo che ha permesso di trovare il bug latente):

```
PRIMA di lanciare qualsiasi script Python (pytest, scraper, batch),
aggiungi resource.setrlimit(RLIMIT_AS, (2 * 1024**3, 2 * 1024**3))
o lancialo con `ulimit -v 2097152 && python3 ...`. Limite 2 GB.

PRIMA dei test sempre: pytest --timeout=60 --maxfail=3 (foreground).

MAI lanciare lo stesso script Python in più sessioni parallele.
MAI usare run_in_background per i test: una invocazione alla volta.

PRIMA su dataset grandi: prova su sample con head -100.

Se vedi un loop che alloca memoria incrementalmente, STOP e refactor
a streaming PRIMA di eseguire.
```

Va in cima al primo messaggio di ogni sessione, oppure messo permanentemente in `~/.claude/CLAUDE.md` (oppure `~/.claude/PROJECT.md` per quel progetto specifico). Claude Code lo legge come istruzioni di sistema all'inizio di ogni sessione.

## Le tre regole di Sacchi, in retrospettiva

- **Safety first** → l'ho rispettata sempre tranne quando ho dato per buono il primo fix. Costato 4 ore.
- **Little often** → l'ho rispettata: prima ho fatto `wsl --update`, poi `.wslconfig`, poi downgrade. Ognuno separato. Se avessi fatto tutto insieme non avrei mai capito quale step non funzionava.
- **Double check** → l'ho violata due volte. Il `dmesg` vuoto dopo il restart era un falso positivo perché si azzera, e "non vedo più il dialog per 5 minuti" non è prova. Quando l'ho rispettata davvero, lasciando lavorare il sistema 30 minuti e poi misurando la causa root anziché il sintomo, è arrivata la verità.

## Lezione meta per il 2026

Primo, quando lavori con un agente AI che esegue codice (Claude Code, Cursor, Aider, e qualunque cosa esca quest'anno), trattalo come un servizio terzo con privilegi di esecuzione. Mettigli i limiti di risorse a tutti i livelli: `memory` in `.wslconfig` per la VM intera, `ulimit -v` nei processi figli, `resource.setrlimit` nei tuoi script Python. L'agente non ha un senso del costo computazionale di quello che lancia. Se gli dici "diagnostica in parallelo", lancia tre pytest insieme, e se uno di quei pytest carica 200 MB di import, li carica tre volte.

Secondo, i limiti di risorse sono anche debug tool. Il `ulimit -v 2097152` che avevo messo come protezione contro il freeze del giorno prima ha permesso all'agente di scoprire un bug latente nel mio codice di produzione (busy-loop async), invisibile in condizioni normali, che sarebbe esploso solo sotto stress patologico. Senza il limite, avrei continuato a sospettare cause sbagliate. Ogni limite prevedibile sul sistema è anche un test più severo del tuo codice.

Terzo, e forse più importante: chiedi all'agente di confessare prima di agire. Il prompt restrittivo che ho costruito chiede a Claude Code, prima di toccare un file, di confermare la lettura delle regole e di descrivere cosa sta per fare. Quella riga *"NON era memory leak nello script, ero io che lanciavo 3+ pytest in background paralleli"* l'ho avuta perché ho costretto l'agente a fermarsi e ragionare sulla sessione precedente, invece di partire a martello sul nuovo task. Senza quella richiesta esplicita di double-check, l'agente avrebbe ripetuto lo stesso pattern.

Per me **Safety first** vuol dire ormai anche due cose nuove: non dare risorse illimitate a un agente AI, e costringerlo a riassumere il piano prima di agire.

---

Hai vissuto qualcosa di simile con un agente AI che esegue codice? Scrivimelo su [LinkedIn](https://www.linkedin.com/in/lucasacchi/). Sto raccogliendo casi per capire come stiamo evolvendo i nostri workflow di sviluppo quando il codice non lo scriviamo (e non lo lanciamo) più solo noi. Mi interessano in particolare:

- Scenari in cui il `run_in_background` di Claude Code / Cursor / Aider ha causato problemi simili
- Setup di limiti di risorse "preventivi" che hai messo per i tuoi script
- Casi in cui un limite di risorse ti ha aiutato a trovare un bug invece di nasconderlo
- Esperienze di bypass di Remote-WSL via SSH (tradeoff, gotcha)

Se ti piacciono i deep-dive Linux/networking come questo, sul mio [canale YouTube](https://www.youtube.com/@LucaSacchiNet) ne trovi tanti, dalle basi CCNA al troubleshooting reale.

Se sei nel mondo della formazione tecnica (Galdus, ITS Tech Talent Factory, scuole superiori, corsi aziendali), questa storia è perfetta per insegnare due cose insieme: *metodo* di troubleshooting e *disciplina* nell'uso degli agenti AI per il coding. Sono disponibile per workshop ad hoc su entrambi, scrivimi.
