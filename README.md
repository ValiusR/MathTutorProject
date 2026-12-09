# MathLearn

Matematikos mokymosi sistema: temos, užduotys, automatinis atsakymų vertinimas,
mokytojo vertinimo pataisymai ir trijų rolių naudotojo sąsaja.

- Frontend: HTML, CSS, Vanilla JavaScript (`frontend/`)
- API: Python 3.12, FastAPI, Uvicorn (`main.py`)
- DB: MySQL 8.4, SQLAlchemy, PyMySQL
- Deployment: Azure VM + Docker Compose + Nginx + Cloudflare Tunnel

Dokumentacija: [docs/UI.md](docs/UI.md). API specifikacija: [api-spec.yaml](api-spec.yaml).

## Struktūra

```text
frontend/            HTML, CSS, JS, SVG ikonos
main.py              FastAPI aplikacija
seed.py              demo duomenys
nginx/               reverse proxy ir web server konfigūracijos
docker-compose.yml   proxy, web, api, db
Dockerfile           API konteineris
```

## Paleidimas lokaliai

Reikia Docker ir Docker Compose.

```bash
copy .env.example .env
docker compose up -d --build
docker compose exec api python seed.py
```

`.env`:

```env
JWT_SECRET=ilgas-atsitiktinis-slaptazodis
DATABASE_URL=mysql+pymysql://root:root@db:3306/mathdb
```

Adresai:

- UI: http://localhost:8080/
- Swagger: http://localhost:8080/docs
- OpenAPI: http://localhost:8080/openapi.json

## Diegimas į Azure VM

Žemiau – variantas su vienu Azure VM, kuriame veikia visi 4 konteineriai.
Azure regionas turi būti leidžiamas pagal subscription policy (pvz. `polandcentral`).

### 1. Sukurti VM

Windows PowerShell:

```powershell
ssh-keygen -t ed25519 -f "$env:USERPROFILE\.ssh\azure-lab" -C "azure-lab"
Get-Content "$env:USERPROFILE\.ssh\azure-lab.pub"
```

Azure Cloud Shell (Bash):

```bash
RG=rg-mathtutor-lab
LOC=polandcentral
VM=vm-mathtutor
PUBKEY='ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAA... azure-lab'

az group create -n $RG -l $LOC

az vm create \
  -g $RG -n $VM \
  -l $LOC \
  --image Ubuntu2204 \
  --size Standard_B2als_v2 \
  --admin-username azureuser \
  --ssh-key-values "$PUBKEY" \
  --public-ip-sku Standard \
  --os-disk-size-gb 64

az vm open-port -g $RG -n $VM --port 8080 --priority 1002
az vm show -d -g $RG -n $VM --query publicIps -o tsv
```

### 2. Įdiegti Docker

Windows PowerShell:

```powershell
ssh -i "$env:USERPROFILE\.ssh\azure-lab" azureuser@<VM_IP>
```

VM viduje:

```bash
sudo apt update
sudo apt install -y git

curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
newgrp docker

docker --version
docker compose version
```

### 3. Įkelti projektą

```bash
cd ~
git clone https://github.com/ValiusR/MathTutorProject.git
cd MathTutorProject
```

Jei repo privatus, `git clone` paprašys GitHub vartotojo ir Personal Access Token
(PAT) vietoj slaptažodžio.

### 4. Sukurti `.env`

```bash
openssl rand -hex 32
nano .env
chmod 600 .env
```

```env
JWT_SECRET=<sugeneruota reikšmė>
DATABASE_URL=mysql+pymysql://root:root@db:3306/mathdb
```

### 5. Paleisti

```bash
docker compose up -d --build
docker compose ps
docker compose exec api python seed.py
```

Atidaryti:

- `http://<VM_IP>:8080/`
- `http://<VM_IP>:8080/docs`

### 6. HTTPS per Cloudflare Tunnel

VM viduje:

```bash
curl -L -o cloudflared.deb \
  https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64.deb
sudo dpkg -i cloudflared.deb

sudo apt install -y tmux
tmux new -s cftunnel
cloudflared tunnel --url http://localhost:8080
```

Terminale atsiras:

```text
https://<random>.trycloudflare.com
```

Tai laikinas HTTPS adresas. Jis pasikeičia paleidus tunnelą iš naujo.
Atsijungti nuo tmux: `Ctrl+B`, tada `D`.

Kai tunelis veikia, 8080 portą galima uždaryti viešam internetui (palikti 22 SSH).

## Kodo atnaujinimas VM

Jei pakeitimai nupushinti į GitHub:

```bash
cd ~/MathTutorProject
git pull
```

Frontend yra bind mount'as į `web` konteinerį, todėl HTML/CSS/JS pakeitimai
pritaikomi iš karto – konteinerių perkrauti nereikia.

Jei keitėsi backend arba `Dockerfile`:

```bash
docker compose up -d --build api
```

Jei keitėsi `docker-compose.yml` arba Nginx konfigūracijos:

```bash
docker compose up -d --build
```

Po pakeitimų naršyklėje padaryti hard refresh (`Ctrl+F5`).

## VM sustabdymas ir ištrynimas

Sustabdyti (nebeima kompiuterinių resursų mokesčio):

```bash
az vm deallocate -g rg-mathtutor-lab -n vm-mathtutor
```

Vėl įjungti:

```bash
az vm start -g rg-mathtutor-lab -n vm-mathtutor
```

Po paleidimo VM viduje:

```bash
cd ~/MathTutorProject
docker compose up -d
```

Tada iš naujo paleisti Cloudflare tunnel (`cloudflared`), nes jo URL pasikeis.

Visiškai ištrinti:

```bash
az group delete -n rg-mathtutor-lab --yes --no-wait
```

## Demo naudotojai

| Rolė | Vardas | Slaptažodis |
|---|---|---|
| Admin | `admin` | `admin123` |
| Mokytojas | `mokytojas` | `mokytojas123` |
| Mokinys | `jonas` | `jonas123` |
| Mokinys | `ona` | `ona12345` |

## Pastabos

- `api` veikia su vienu Uvicorn worker'iu, nes login bandymų skaitiklis laikomas atmintyje.
- MySQL duomenys saugomi Docker volume `mathtutorproject_dbdata`.
- Tarp konteinerių naudojamas HTTP; viešas HTTPS užtikrinamas Cloudflare Tunnel.
