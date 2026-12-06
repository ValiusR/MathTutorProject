# MathLearn – naudotojo sąsajos dokumentacija (3 laboratorinis darbas)

Šiame dokumente aprašoma REST API (`main.py`) pagrindu sukurta vartotojo sąsaja: ekranai,
dizaino sistema, API mapinimas, prieinamumas, paleidimas ir testavimas.

## 1. Technologijos ir architektūra

- **Frontend:** Vanilla HTML5, CSS3 ir JavaScript (ES2020), be rėmelių ir be build žingsnio.
- **Servinimas:** tie patys FastAPI procesai, statiniai failai prijungti `StaticFiles` mount'u
  `main.py` failo gale (`app.mount("/", ...)`), todėl API ir UI veikia tame pačiame origin'e.
- **Puslapiai:** keli atskiri HTML dokumentai (`frontend/*.html`), bendras `js/layout.js`
  įterpia header/footer, valdo hamburger meniu ir aktyvų navigacijos punktą.
- **Bendri moduliai:**
  - `js/api.js` – `fetch` apvalkalas, žetonų saugojimas, automatinis refresh, klaidų normalizavimas.
  - `js/auth.js` – JWT dekodavimas, rolės nustatymas, `requireAuth`, logout.
  - `js/ui.js` – modalai su focus trap, toast, skeleton, puslapiavimas, tuščios būsenos, formų klaidos.
  - `js/layout.js` – header/footer, navigacija pagal rolę, mobilus meniu.
- **Stilius:** `css/tokens.css` (kintamieji), `base.css` (reset/a11y), `layout.css`
  (header/main/footer/tinklelis), `components.css` (mygtukai, formos, kortelės, modalai),
  `pages.css` (puslapių specifika).

## 2. Failų struktūra

```text
frontend/
  index.html topics.html topic.html task.html
  login.html register.html dashboard.html profile.html
  admin-topics.html admin-tasks.html admin-users.html review.html
  css/ tokens.css base.css layout.css components.css pages.css
  js/  api.js auth.js layout.js ui.js
  js/pages/ index.js topics.js topic.js task.js auth-pages.js
            dashboard.js profile.js admin-topics.js admin-tasks.js
            admin-users.js review.js
  assets/ icons.svg mathlearn.png
docs/
  UI.md
  wireframes/*.svg   # 9 ekranai × desktop + mobile
Dockerfile
.dockerignore
```

## 3. Dizaino sistema

### 3.1 Spalvos

| Token | Reikšmė | Panaudojimas |
|---|---|---|
| `--primary-500` / `--primary-600` | `#4F46E5` / `#4338CA` | pagrindiniai veiksmai, nuorodos, aktyvi navigacija |
| `--primary-700` | `#3730A3` | hover būsenos, antraštės |
| `--accent-500` / `--accent-600` | `#14B8A6` / `#0D9488` | akcentai, progreso juostos, sėkmės akcentai |
| `--success-600` | `#15803D` | teisingo atsakymo būsena |
| `--danger-500` | `#DC2626` | klaidos, šalinimas, neteisingas atsakymas |
| `--warning-600` | `#B45309` | įspėjimai, vidutinis sudėtingumas |
| `--neutral-950…50` | `#0F172A…#F8FAFC` | tekstas, fonai, rėmeliai |
| `--bg` / `--surface` | `#F7F6F3` / `#FFFFFF` | šiltas puslapio fonas ir kortelių paviršius |

Kontrastas: pagrindinis tekstas (`#0F172A` ant `#F7F6F3`) ir antrinis tekstas
(`#475569` ant balto) atitinka WCAG AA. Baltas tekstas ant `--primary-600` taip pat ≥ AA.

### 3.2 Šriftai

- Naudojamas Google Fonts šriftas **Roboto** (`400`, `500`, `700`) su sisteminiu fallback.
  Šriftas įterpiamas per `layout.js`, kad nereikėtų kartoti `<link>` kiekviename puslapyje.

### 3.3 Tarpai, radiusai, šešėliai

- 8 px ritmas: `4, 8, 12, 16, 24, 32, 48, 64, 96`.
- 12 stulpelių tinklelio utility: `.grid-12` + `.col-span-3/4/6/8/12`
  (taip pat `grid-2/3/4`, `grid-auto`, `grid-sidebar`).
- Radiusai: `8` (mygtukai/input), `12` (kortelės), `16` (dideli blokai), `999` (pill).
- Šešėliai: `md`, `lg` (modalams, toast ir mobiliam meniu); kortelės – be šešėlio, tik rėmelis.
  Fokusui – `0 0 0 3px rgba(79,70,229,.28)`.
- Perėjimai: `150/240/420 ms` su `cubic-bezier(.22,1,.36,1)`; visur atsižvelgiama į
  `prefers-reduced-motion: reduce`.

### 3.4 Ikonos ir paveikslėliai

- `assets/icons.svg` – vienas SVG sprite (`<symbol>`): meniu, uždaryti, paieška, vartotojas,
  tema, užduotis, bandymas, rodyklė, patvirtinti, ištrinti, informacija, shield, eye ir kt.
- `assets/mathlearn.png` – paprastas paveikslėlis su dideliu užrašu „MathLearn“, naudojamas
  footer'yje. Visiems `img` taikoma `max-width:100%; height:auto; display:block`, todėl
  paveikslėliai neviršija savo konteinerio.

## 4. Wireframe'ai

`docs/wireframes/` kataloge yra 9 ekranų poros (desktop 1280×900 ir mobile 390×844):

| Ekranas | Desktop | Mobile |
|---|---|---|
| Landing | [landing-desktop.svg](wireframes/landing-desktop.svg) | [landing-mobile.svg](wireframes/landing-mobile.svg) |
| Temų sąrašas | [topics-desktop.svg](wireframes/topics-desktop.svg) | [topics-mobile.svg](wireframes/topics-mobile.svg) |
| Temos detalė | [topic-detail-desktop.svg](wireframes/topic-detail-desktop.svg) | [topic-detail-mobile.svg](wireframes/topic-detail-mobile.svg) |
| Užduotis + rezultato modalas | [task-solve-desktop.svg](wireframes/task-solve-desktop.svg) | [task-solve-mobile.svg](wireframes/task-solve-mobile.svg) |
| Prisijungimas / registracija | [auth-desktop.svg](wireframes/auth-desktop.svg) | [auth-mobile.svg](wireframes/auth-mobile.svg) |
| Studento dashboard | [dashboard-desktop.svg](wireframes/dashboard-desktop.svg) | [dashboard-mobile.svg](wireframes/dashboard-mobile.svg) |
| Administravimas | [admin-manage-desktop.svg](wireframes/admin-manage-desktop.svg) | [admin-manage-mobile.svg](wireframes/admin-manage-mobile.svg) |
| Bandymų vertinimas | [review-desktop.svg](wireframes/review-desktop.svg) | [review-mobile.svg](wireframes/review-mobile.svg) |
| Profilis | [profile-desktop.svg](wireframes/profile-desktop.svg) | [profile-mobile.svg](wireframes/profile-mobile.svg) |

## 5. Ekranai ir funkcijos

### 5.1 Landing (`index.html`)

- Paprastas intro blokas su pavadinimu, trumpu aprašymu ir CTA „Temos“ / „Prisijungti“.
- `GET /topics?limit=6` – šešios temų kortelės (skeleton kol kraunama, klaidos pranešimas).
- Tamsus footer su skirtingu nuorodų stiliumi ir paprastu paveikslėliu su užrašu „MathLearn“.

### 5.2 Temų sąrašas (`topics.html`)

- `GET /topics?limit=100`, kliento pusėje paieška pagal pavadinimą/aprašymą, rikiavimas ir
  puslapiavimas po 9.
- Tuščios paieškos būsena su „Išvalyti paiešką“; klaidų būsena su „Bandyti dar kartą“.

### 5.3 Temos detalė (`topic.html?id=`)

- `GET /topics/{id}` ir `GET /topics/{id}/tasks` su `skip`, `limit`, `difficulty`,
  `max_difficulty`.
- Filtras: vienas `select` su skaitinėmis reikšmėmis (1–3) + „Išvalyti“.
- Užduoties kortelėje – sudėtingumo taškai, skaičius ir ID.

### 5.4 Užduotis (`task.html?topic=&task=`)

- `GET /tasks/{id}` – sąlyga, sudėtingumas, temos breadcrumb.
- Prisijungusiam: `POST /topics/{tid}/tasks/{kid}/attempts` su `text` atsakymu;
  rezultato modalas (teisingai / neteisingai) be teisingo atsakymo atskleidimo mokiniui.
- `GET /tasks/{id}/attempts` – bandymų sąrašas; `PATCH /attempts/{id}` – mokytojo pastaba
  (modalas su `textarea`, tik teacher/admin); `DELETE /attempts/{id}` – šalinimas su patvirtinimo
  modalu (tik teacher/admin). Mokinys pastabų nekuria ir bandymų nešalina.
- Teacher/admin: `GET /tasks/{id}/answer` – „Rodyti teisingą atsakymą“.
- Svečiams rodomas prisijungimo raginys; bandymų sąrašas nededamas be žetono.

### 5.5 Prisijungimas ir registracija (`login.html`, `register.html`)

- Login siunčia `application/x-www-form-urlencoded` į `POST /auth/login`
  (`username`, `password`) – tai atitinka `OAuth2PasswordRequestForm`.
- Registracija: `POST /auth/register` (JSON), tada automatinis login.
- Laukai: `text`, `password`, `password` (pakartoti), `checkbox` (prisiminti / taisyklės).
- Inline validacija, `401/409/422` klaidos, `429` su „Retry-After“ minutes.
- „Prisiminti“: pažymėjus žetonai laikomi `localStorage`, nepažymėjus – `sessionStorage`.

### 5.6 Studento dashboard (`dashboard.html`)

- `GET /users/me/dashboard` + `GET /users/me`.
- Viršutinė kortelė su vardu ir role, 4 statistikos kortelės (bandymai, teisingi, tikslumas, pradėtos temos).
- Progreso juostos pagal temas (`correct_count / attempts_count`), `role="progressbar"`.
- Skeleton krovimosi metu; klaidos būsena su pakartojimu.

### 5.7 Profilis (`profile.html`)

- `GET /users/{id}` – savininkas arba admin.
- Admin mato rolės `select` (`PUT /users/{id}/role`) ir šalinimo mygtuką
  (`DELETE /users/{id}`) su patvirtinimo modalu; savo rolės keisti / savęs šalinti negalima.
- Ne adminui rodoma informacinė rolės pastaba.

### 5.8 Temų valdymas (`admin-topics.html`, admin)

- `GET /topics?limit=100`, `POST /topics`, `PUT /topics/{id}`, `DELETE /topics/{id}`.
- Forma: `text` (pavadinimas) + `textarea` (aprašymas); 409 rodomas ties lauku ir toast.
- Redagavimas užpildo formą; šalinimas – patvirtinimo modalas.

### 5.9 Užduočių valdymas (`admin-tasks.html`, teacher/admin)

- Temos `select` → `GET /topics/{id}/tasks`; forma: `textarea` (klausimas),
  `text` (teisingas atsakymas), `number` (sudėtingumas 1–3).
- Redaguojant `GET /tasks/{id}/answer` užpildo teisingą atsakymą.
- `POST /topics/{id}/tasks`, `PUT /tasks/{id}`, `DELETE /tasks/{id}`.

### 5.10 Naudotojai (`admin-users.html`, admin)

- `GET /users?skip&limit` (naujas endpoint), puslapiavimas.
- Kiekvienoje eilutėje rolės `select` + „Išsaugoti“ (`PUT /users/{id}/role`) ir
  „Šalinti“ (`DELETE /users/{id}`); savo eilutė neleidžiama.

### 5.11 Bandymų vertinimas (`review.html`, teacher/admin)

- Temos → užduoties `select`; `GET /topics/{tid}/tasks/{kid}/attempts` su `is_correct` filtru.
- Lentelė: mokinys, atsakymas, įvertinimas, komentaras, data.
- Vertinimo modalas: `radio` (teisingai / neteisingai) + `textarea` (komentaras) →
  `PUT /attempts/{id}`. Sėkmės atveju lentelė atnaujinama.

## 6. API → UI mapinimas

| Ekranas | Endpointai | Rolė |
|---|---|---|
| index | `GET /topics?limit=6` | visi |
| topics | `GET /topics?limit=100` | visi |
| topic | `GET /topics/{id}`, `GET /topics/{id}/tasks?...` | visi |
| task | `GET /tasks/{id}`, `GET /tasks/{id}/attempts`, `POST /topics/{tid}/tasks/{kid}/attempts`, `PATCH /attempts/{id}`, `DELETE /attempts/{id}`, `GET /tasks/{id}/answer` | prisijungę / teacher/admin (pastaba, šalinimas, answer) |
| login/register | `POST /auth/login`, `POST /auth/register` | svečias |
| dashboard | `GET /users/me/dashboard`, `GET /users/me` | prisijungę |
| profile | `GET /users/{id}`, `PUT /users/{id}/role`, `DELETE /users/{id}` | savininkas / admin |
| admin-topics | `GET/POST /topics`, `PUT/DELETE /topics/{id}` | admin |
| admin-tasks | `GET /topics/{id}/tasks`, `POST /topics/{id}/tasks`, `GET /tasks/{id}/answer`, `PUT/DELETE /tasks/{id}` | teacher/admin |
| admin-users | `GET /users`, `PUT /users/{id}/role`, `DELETE /users/{id}` | admin |
| review | `GET /topics/{tid}/tasks/{kid}/attempts`, `PUT /attempts/{id}` | teacher/admin |

Nauji backend endpointai (3 laborui):

- `GET /users` – admin, `skip`/`limit` (≤100), `response_model=List[UserOut]`.
- `GET /tasks/{id}/answer` – teacher/admin, grąžina `{"correct_answer": "..."}`.

## 7. Autentifikacija ir klaidų apdorojimas

- Access žetonas galioja 15 min., refresh – 7 d.; refresh rotuojamas vienkartiniu `jti`.
- `api.js` prie kiekvieno saugomo prašymo prideda `Authorization: Bearer <access>`.
- Gavus `401`, bandoma `POST /auth/refresh` su `{refresh_token}`; sėkmė – pakartojama
  užklausa **vieną kartą**; nesėkmė – žetonai išvalomi ir nukreipiama į `login.html?next=…`.
- `logout()` iškviečia `POST /auth/logout` (padidina `token_version`, anuliuoja refresh),
  tada išvalo saugyklą.
- Klaidų pranešimai lietuviški: `400/401/403/404/409/422/429/500`; `422` atveju Pydantic
  `detail` laukai susiejami su formos input'ais; `429` rodo laukimo laiką.
- Rolė imama tik iš access žetono `role`; `sub` konvertuojamas į skaičių palyginimams.
  UI paslepia neleistinas nuorodas, bet galutinė teisių kontrolė – backend'e.

## 8. Prieinamumas (a11y)

- Semantiniai `header`, `nav`, `main`, `footer`, `section`, `article`.
- „Pereiti prie turinio“ skip-link, matomas `:focus-visible`.
- Mobilus meniu: `aria-expanded`, `aria-controls`, `Escape`, fono overlay, `body` scroll lock.
- Modalai: `role="dialog"`, `aria-modal`, focus trap, `Escape`, fokuso grąžinimas.
- Formos: kiekvienas input turi `label`; klaidos susietos per `aria-describedby` ir
  `aria-invalid`; klaidų vieta pastovi po lauku.
- Progreso juostos turi `role="progressbar"` ir `aria-valuenow`.
- Animacijos išjungiamos esant `prefers-reduced-motion: reduce`.

## 9. Responsyvumas

- Mobile-first; pagrindiniai breakpointai: `1024px` (hamburger / off-canvas meniu ir
  kompaktiškesnė 1025–1180 px navigacija) ir `768px` (vienos kolonos išdėstymas).
- Header: sticky, blur; mobiliai – hamburger + off-canvas dashboard su `transform` perėjimu.
- Tinkleliai: `grid-auto`, `grid-2/3/4`, `grid-sidebar`; visi `img` neviršija konteinerio.
- Patikrinta 375 px, 768 px, 1024 px ir 1280 px pločiuose – nėra horizontalaus scroll.

## 10. Paleidimas

```bash
docker compose up -d
cp .env.example .env          # Windows: copy .env.example .env
pip install -r requirements.txt
python seed.py                # 4 naudotojai, 6 temos, 14 užduočių, 8 bandymai
uvicorn main:app --reload
```

- UI: <http://localhost:8000/>
- Swagger: <http://localhost:8000/docs>
- OpenAPI: <http://localhost:8000/openapi.json> (kopija – `openapi.json`)

Demo paskyros:

| Rolė | Vardas | Slaptažodis |
|---|---|---|
| Mokinys | `jonas` | `jonas123` |
| Mokinys | `ona` | `ona12345` |
| Mokytojas | `mokytojas` | `mokytojas123` |
| Administratorius | `admin` | `admin123` |

> `seed.py` saugiai papildo tik tuščias lenteles. Norint atkurti demonstracinius duomenis
> iš naujo, reikia išvalyti lenteles (pvz., `Base.metadata.drop_all(engine)`) ir paleisti
> `python seed.py`. Nebenaudojamas `smoke_test.py` šalindavo visas lenteles – jo neleiskite
> prieš demonstraciją.

## 11. Testavimas

Atlikta su paleistu FastAPI + MySQL ir Chrome (Playwright):

- Statiniai puslapiai ir asset'ai (12 HTML, CSS, JS, SVG) grąžina 200; `/docs` ir
  `/openapi.json` neužgožti statinio mount'o.
- Visi 3 rolės: login/logout, dashboard, temos, užduoties bandymas, rezultato modalas,
  mokytojo pastabos PATCH, bandymo DELETE (403 studentui), mokytojo teisingo atsakymo peržiūra
  ir vertinimas.
- Admin: temų ir užduočių CRUD, naudotojų rolės keitimas ir šalinimas, profilio peržiūra.
- Klaidos: 401 (be žetono), 403 (studentas admin puslapyje), 404, 409 (pasikartojantis
  temos pavadinimas), 422 (validacija), 429 (po 5 nesėkmingų login bandymų).
- Responsyvumas: 375 px be horizontalaus scroll, hamburger atsidaro / užsidaro su Escape;
  1280 px – horizontalus meniu.
- Naršyklės konsolėje nėra neapdorotų `pageerror` išimčių.

## 12. Žinomos ribos

- Nėra globalaus „visi mano bandymai“ endpointo – istorija rodoma konkrečios užduoties
  puslapyje, o dashboard rodo agregatus.
- Žetonai laikomi `localStorage`/`sessionStorage` (XSS kompromisas; galima pereiti prie
  HttpOnly cookie ateityje).
- Login bandymų skaitiklis – atmintyje, todėl App Service turi veikti su **vienu worker'iu**.
- `GET /users` neturi paieškos/filtro; puslapiavimas atliekamas `skip`/`limit`.
