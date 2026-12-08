# MathLearn – matematikos uždavinių sistema (REST API + UI, L1–L3)

FastAPI + MySQL pagrindu veikianti matematikos mokymosi sistema: temos, užduotys, bandymai,
automatinis įvertinimas, mokytojo vertinimas ir trijų rolių naudotojo sąsaja.

- **L1–L2:** REST API (`main.py`), autentifikacija, vaidmenų kontrolė, hypermedia, filtrai.
- **L3:** Vanilla HTML/CSS/JS naudotojo sąsaja; produkciniame `docker compose` variante statinius
  failus atiduoda Nginx web server, lokaliai – FastAPI `StaticFiles`.

## 3 laboras – UI

- **UI dokumentacija:** [docs/UI.md](docs/UI.md) – dizaino sistema, ekranai, API mapinimas, a11y.
- **Wireframe'ai:** [docs/wireframes/](docs/wireframes/) – 13 paprastų desktop wireframe'ų.
- **Frontend:** `frontend/` – 12 puslapiai, bendri `api.js` / `auth.js` / `layout.js` / `ui.js` moduliai.
- **Viešas URL:** `https://<azure-app>.azurewebsites.net/` (užpildoma po diegimo Azure).

Realizuota:

- Visos trys rolės: **student**, **teacher**, **admin** su adaptyvia navigacija.
- Temų paieška, sudėtingumo filtras (`select`) ir puslapiavimas.
- Užduoties sprendimas, rezultato modalas, bandymų istorija, mokytojo pastabos (PATCH) ir
  bandymo šalinimas (DELETE), mokytojo „Rodyti teisingą atsakymą“.
- Studento dashboard su statistika ir progresu pagal temas.
- Admin: temų ir užduočių CRUD, naudotojų sąrašas, rolių keitimas, šalinimas.
- Teacher/admin: bandymų peržiūra ir rankinis vertinimas (`radio` + `textarea`).
- Responsyvus išdėstymas (375 / 768 / 1280), hamburger meniu, tamsus footer.
- Prieinamumas: skip-link, focus trap modaluose, `aria-*`, `prefers-reduced-motion`, AA kontrastas.

## Paleidimas

Numatytoji architektūra (atitinka diegimo diagramą):

`proxy` (Nginx reverse proxy) → `web` (Nginx web server) → `api` (Uvicorn + FastAPI) → `db` (MySQL).

```bash
copy .env.example .env               # Windows
docker compose up -d --build
docker compose exec api python seed.py
```

- UI: <http://localhost:8080/>
- Swagger UI: <http://localhost:8080/docs>
- OpenAPI: <http://localhost:8080/openapi.json> (kopija – `openapi.json`)

`web` atiduoda `frontend/` failus ir proxina API prefiksus (`/auth`, `/users`, `/topics`,
`/tasks`, `/attempts`, `/docs`, `/openapi.json`) į `api`. `api` konteineryje nustatyta
`SERVE_FRONTEND=false`, todėl FastAPI `StaticFiles` mount'o neturi. Nginx konfigūracijos:
`nginx/reverse-proxy.conf` ir `nginx/web.conf`.

### Paleidimas be Nginx (vienas procesas)

```bash
docker compose up -d db
copy .env.example .env               # Windows
pip install -r requirements.txt
python seed.py
uvicorn main:app --reload
```

- UI: <http://localhost:8000/>
- Swagger UI: <http://localhost:8000/docs>

Šiuo atveju `SERVE_FRONTEND` numatytai `true`, todėl statinius failus atiduoda FastAPI.
- API specifikacija su pavyzdžiais: [`api-spec.yaml`](api-spec.yaml)

`seed.py` įkelia 4 naudotojus (trys rolės), 6 temas (>5), 14 užduočių ir 8 bandymus (>5).
Jis saugiai papildo tik tuščias lenteles; pakartotinis paleidimas duomenų nedubliuoja.

Demo paskyros:

| Rolė | Vardas | Slaptažodis |
|---|---|---|
| Administratorius | `admin` | `admin123` |
| Mokytojas | `mokytojas` | `mokytojas123` |
| Mokinys | `jonas` | `jonas123` |
| Mokinys | `ona` | `ona12345` |

> Nebenaudojamas `smoke_test.py` šalindavo visas lenteles – nenaudokite jo prieš demonstraciją.

## Hierarchija: Tema → Užduotis → Bandymas

| # | Metodas | Kelias | Kas gali | Sėkmė |
|---|---|---|---|---|
| 1 | GET | /topics | visi | 200 |
| 2 | GET | /topics/{id} | visi | 200 |
| 3 | POST | /topics | admin | 201 |
| 4 | PUT | /topics/{id} | admin | 200 |
| 5 | DELETE | /topics/{id} | admin | 204 |
| 6 | GET | /topics/{id}/tasks (hierarchinis, filtras pagal sudėtingumą) | visi | 200 |
| 7 | GET | /tasks/{id} | visi | 200 |
| 8 | POST | /topics/{id}/tasks | teacher/admin | 201 |
| 9 | PUT | /tasks/{id} | teacher/admin | 200 |
| 10 | DELETE | /tasks/{id} | teacher/admin | 204 |
| 11 | GET | /topics/{tid}/tasks/{kid}/attempts (3 lygių hierarchinis) | student (savo) / teacher, admin (visų) | 200 |
| 12 | POST | /topics/{tid}/tasks/{kid}/attempts (3 lygių hierarchinis) | prisijungęs | 201 |
| 13 | GET | /tasks/{id}/attempts | student (savo) / teacher, admin (visų) | 200 |
| 14 | GET | /attempts/{id} | savininkas / teacher / admin | 200 |
| 15 | POST | /tasks/{id}/attempts | prisijungęs | 201 |
| 16 | PUT | /attempts/{id} (rankinis įvertinimo pataisymas) | teacher/admin | 200 |
| 17 | PATCH | /attempts/{id} (mokytojo pastaba) | teacher/admin | 200 |
| 18 | DELETE | /attempts/{id} | teacher/admin | 204 |
| 19 | GET | /tasks/{id}/answer (teisingas atsakymas) | teacher/admin | 200 |
| 20 | GET | /users (naudotojų sąrašas, skip/limit) | admin | 200 |

Papildomi:

- `POST /auth/register` (201), `/auth/login`, `/auth/refresh`, `/auth/logout` (204).
- `GET /users/me`, `GET /users/me/dashboard` (resursas iš User + Topic + Task + Attempt).
- `GET /users/{id}` (savininkas arba admin, 200), `DELETE /users/{id}` (admin, 204),
  `PUT /users/{id}/role` (admin, 200).
- `POST /auth/login` riboja nesėkmingus bandymus: po 5 nesėkmingų per 15 min. grąžinamas 429
  su `Retry-After`.

## Filtravimas

`GET /topics/{id}/tasks` palaiko `difficulty`, `min_difficulty`, `max_difficulty` (1–3).
`GET /topics/{tid}/tasks/{kid}/attempts` papildomai `is_correct`.
Visi sąrašai palaiko `skip`/`limit` (puslapiavimas, `limit ≤ 100`).

## API specifikacija su pavyzdžiais

Atskira OpenAPI specifikacija su kiekvieno metodo užklausos ir atsakymų pavyzdžiais:

- [`api-spec.yaml`](api-spec.yaml)

Failas generuojamas iš FastAPI sugeneruoto `openapi.json`:

```bash
pip install -r requirements-dev.txt
python scripts/build_api_spec.py
```

Skriptas prideda `examples` kiekvienam `requestBody` ir kiekvienam atsako kodui
(įskaitant 400/401/403/404/409/422/429), taip pat `Location` ir `Retry-After` antraštes.
Pakeitus API, pirmiausia atnaujinkite `openapi.json`, tada paleiskite skriptą.

## Hypermedia

Esminiai resursai grąžina `_links` (self, tėvas, vaikai), pvz., tema:

```json
{ "id": 1, "title": "Trupmenos", "_links": { "self": {"href": "/topics/1"}, "tasks": {"href": "/topics/1/tasks"} } }
```

## Autorizacija ir žetonai

- JWT HS256; access žetone saugoma `sub` (ID), `role`, `type`, `tv` (token_version).
- Access galioja 15 min., refresh – 7 d.; kiekvienas refresh naudojamas vieną kartą (rotacija).
- `POST /auth/logout` anuliuoja visus naudotojo refresh žetonus ir padidina `token_version`,
  todėl visi išduoti access žetonai iškart tampa negaliojantys.
- Rolės: `student`, `teacher`, `admin`. Autorizacija tikrinama pagal rolę ir resurso savininko ID.
- Login forma siunčiama `application/x-www-form-urlencoded` (`OAuth2PasswordRequestForm`);
  visi kiti JSON endpointai priima `application/json`.

## Diegimas Azure (F7 – atliekama su Azure paskyra)

> **Pastaba dėl architektūros:** numatytasis `docker-compose.yml` turi 4 servisus
> (Nginx reverse proxy, Nginx web server, Uvicorn API, MySQL). Azure App Service
> (single container) tokios topologijos nepaleidžia – tam naudokite **Azure Container Apps**
> (multi-container) arba **Azure VM + `docker compose`**. Žemiau pateiktos App Service
> instrukcijos galioja supaprastintam vieno konteinerio variantui (`SERVE_FRONTEND=true`,
> Nginx nenaudojamas).

Paruošta:

- `Dockerfile` – Python 3.12 + `uvicorn` su **vienu worker'iu** (login bandymų skaitiklis
  saugomas procese).
- `.dockerignore` – nereikalingi failai į konteinerį nekopijuojami.
- `.env.example` – `DATABASE_URL`, `JWT_SECRET`.

Žingsniai (reikia prisijungusio `az` ir Azure prenumeratos):

```bash
# 1. MySQL Flexible Server ir DB
az mysql flexible-server create \
  --resource-group rg-mathtutor --name <mysql-server> --location northeurope \
  --admin-user mathadmin --admin-password '<stiprus-slaptazodis>' \
  --tier Burstable --sku-name Standard_B1ms --storage-size 20 --version 8.0
az mysql flexible-server db create \
  --resource-group rg-mathtutor --server-name <mysql-server> --database-name mathdb
az mysql flexible-server firewall-rule create \
  --resource-group rg-mathtutor --name <mysql-server> --rule-name AllowAzure \
  --start-ip-address 0.0.0.0 --end-ip-address 0.0.0.0

# 2. App Service (Python 3.12)
az appservice plan create --resource-group rg-mathtutor --name plan-mathtutor --is-linux --sku B1
az webapp create --resource-group rg-mathtutor --plan plan-mathtutor \
  --name <azure-app> --runtime "PYTHON:3.12"
az webapp config set --resource-group rg-mathtutor --name <azure-app> \
  --startup-file "uvicorn main:app --host 0.0.0.0 --port 8000"
az webapp config appsettings set --resource-group rg-mathtutor --name <azure-app> --settings \
  DATABASE_URL="mysql+pymysql://mathadmin:<slaptazodis>@<mysql-server>.mysql.database.azure.com:3306/mathdb?ssl_ca=/etc/ssl/certs/ca-certificates.crt&ssl_verify_cert=true" \
  JWT_SECRET="<ilgas-atsitiktinis-slaptazodis>" \
  WEBSITES_PORT=8000

# 3. Kodas ir duomenys
az webapp up --resource-group rg-mathtutor --name <azure-app> --runtime "PYTHON:3.12"
# Produkcijos DB užpildymas (lokaliai su prod DATABASE_URL):
python seed.py
```

Po diegimo patikrinkite:

- `https://<azure-app>.azurewebsites.net/` – UI
- `https://<azure-app>.azurewebsites.net/docs` – Swagger
- Visi 3 rolės scenarijai ir 401/403/404/409/422/429 klaidos.

Pastabos:

- Azure MySQL + PyMySQL reikalauja TLS parametrų; jei `ssl_ca` kelias netinka, naudokite
  Azure dokumentuose nurodytą CA kelią arba konteineryje įdiekite `ca-certificates`.
- Laikykite **1 worker** (`--workers 1`) – login bandymų skaitiklis yra atmintyje.
- `JWT_SECRET` ir DB slaptažodis turi būti saugomi App Service Application Settings /
  Key Vault, ne kode ir ne `.env.example`.
- `openapi.json` atnaujinamas po API pakeitimų:
  `python -c "import json, main; open('openapi.json','w',encoding='utf-8').write(json.dumps(main.app.openapi(), ensure_ascii=False, indent=2)+'\n')"`,
  o `api-spec.yaml` – `python scripts/build_api_spec.py`.

## Testavimas

- `python -m py_compile main.py seed.py`
- Nginx konfigūracijų validacija: `docker compose exec web nginx -t` ir
  `docker compose exec proxy nginx -t`.
- Per proxy: UI, `/docs`, `/openapi.json`, statika su `Cache-Control: no-cache`,
  `/auth/login` ir `/users/me` su žetonu.
- API + statinio serviravimo smoke testai: 12 puslapių, CSS/JS/SVG asset'ai, `/docs` ir
  `/openapi.json`, visų endpointų 200/201/204/401/403/404/409/422/429 atvejai.
- UI end-to-end (Chrome/Playwright): studento bandymas → rezultato modalas; mokytojo pastaba,
  bandymo šalinimas ir vertinimas; admin temų/užduočių CRUD, naudotojų rolės ir šalinimas;
  sesijos apsauga; 429; 375 px mobilus išdėstymas be horizontalaus scroll.
