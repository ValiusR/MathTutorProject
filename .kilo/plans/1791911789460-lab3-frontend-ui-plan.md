# 3 laboras – REST API naudotojo sąsaja (frontend) – įgyvendinimo planas

## Tikslas
Sukurti vientisą, responsive naudotojo sąsają esamam FastAPI + MySQL backend'ui (`main.py`), padengti visas 3 roles (student/teacher/admin), paruošti wireframe'us, dokumentaciją ir viešą diegimą Azure.

## Priimti sprendimai (iš klausimų)
- **Stack:** Vanilla HTML/CSS/JS, statiniai failai `frontend/`, servinami FastAPI `StaticFiles`.
- **Architektūra:** keli atskiri HTML puslapiai + bendras `js/layout.js` (be routerio, be build žingsnio).
- **Auth UI:** access + refresh `localStorage`, automatinis `POST /auth/refresh` gavus 401, logout išvalo.
- **Apimtis:** visos 3 rolės su adaptyvia navigacija.
- **Backend papildymai:** `GET /users` (admin) ir `GET /tasks/{id}/answer` (teacher/admin).
- **Diegimas:** Azure App Service (Linux) + Azure Database for MySQL Flexible Server, HTTPS.

## Esamos būklės faktai
- Backend: vienas `main.py` (749 eil.), MySQL privalomas (`main.py:23`), CORS `*` (`main.py:381`).
- Frontendo nėra (glob rado tik `postman/*`, `openapi.json`).
- Nėra globalaus „mano bandymų“ endpointo – istorija rodys per konkrečią užduotį; dashboard rodo agregatus.
- `GET /tasks/{id}` sąmoningai nerodo `correct_answer` → reikia naujo endpointo redagavimui.

---

## Failų struktūra (nauja)

```
frontend/
  index.html                # landing
  topics.html               # temų sąrašas
  topic.html                # temos detalė + užduočių sąrašas
  task.html                 # užduoties sprendimas + bandymai
  login.html
  register.html
  dashboard.html            # studento dashboard (/users/me/dashboard)
  profile.html              # profilis (+ admin peržiūra)
  admin-topics.html         # temų CRUD
  admin-tasks.html          # užduočių CRUD po tema
  admin-users.html          # naudotojų rolės (GET /users)
  review.html               # teacher/admin bandymų vertinimas
  css/
    tokens.css              # spalvos, šriftai, spacing, radius, shadow
    base.css                # reset, tipografija, a11y, utilities
    layout.css              # header / main / footer, grid, responsive
    components.css          # nav, hamburger, buttons, forms, cards, modal, toast
    pages.css               # puslapių specifiniai stiliai
  js/
    api.js                  # fetch wrapper, tokenai, auto-refresh, klaidų mapinimas
    auth.js                 # login/register/logout, guard, role decode
    layout.js               # header/footer injekcija, hamburger, modal, toast, aktyvus meniu
    ui.js                   # modal/toast/skeleton/pagination/empty-state helperiai
    pages/
      index.js topics.js topic.js task.js auth-pages.js dashboard.js
      profile.js admin-topics.js admin-tasks.js admin-users.js review.js
  assets/
    icons.svg               # inline SVG sprite
    illustrations/*.svg     # hero + temų iliustracijos (vektorinės)
docs/
  wireframes/*.svg          # wireframe'ai desktop + mobile
  UI.md                     # UI dokumentacija (pastraipa README nuoroda)
Dockerfile                  # (nebūtina, bet rekomenduojama) App Service konteineriui
.dockerignore
```

---

## Eiliškumas (atlikti iš viršaus į apačią)

### F0. Dizaino sistema ir wireframe'ai
1. `docs/wireframes/` sukurti SVG wireframe'us bent šiems ekranams (desktop + mobile poromis): Landing, Topics, Topic detail, Task solve + result modal, Login/Register, Dashboard, Admin manage, Review.
2. `css/tokens.css` – dizaino tokenai:
   - Spalvos: primary `#4F46E5` / dark `#4338CA`, accent `#14B8A6`, success `#16A34A`, danger `#DC2626`, warning `#D97706`, neutral skalė `#0F172A…#F8FAFC`; kontrastas ≥ AA.
   - Šriftai: **Space Grotesk** (antraštės) + **Manrope** (tekstas) per Google Fonts, su `system-ui` fallback.
   - Spacing 4/8/12/16/24/32/48/64; radius 8/12/16; šešėliai.
3. `assets/icons.svg` – SVG simbolių sprite (meniu, uždaryti, ieškoti, vartotojas, tema, užduotis, bandymas, rodyklė, patvirtinti, ištrinti, žvaigždė, informacija).
4. `assets/illustrations/*.svg` – hero + temų iliustracijos (vektorinės, be autorių teisių problemų).

### F1. Backend paruošimas frontendui
5. `main.py` pridėti (prie `# Users`, po `read_user`):
   ```python
   @app.get("/users", response_model=List[UserOut], tags=["Users"],
            summary="Naudotojų sąrašas (admin)", responses={**R401, **R403})
   def list_users(skip: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=100),
                  _: User = Depends(admin_only), db: Session = Depends(get_db)):
       return db.scalars(select(User).order_by(User.id).offset(skip).limit(limit)).all()
   ```
   Pastaba: `GET /users/me` ir `/users/me/dashboard` jau aprašyti anksčiau – maršrutų tvarka nekonfliktuoja.
6. `main.py` pridėti (prie `# Tasks`, po `read_task`):
   ```python
   class TaskAnswerOut(BaseModel):
       correct_answer: str

   @app.get("/tasks/{task_id}/answer", response_model=TaskAnswerOut, tags=["Tasks"],
            summary="Teisingas atsakymas (teacher/admin)", responses={**R401, **R403, **R404})
   def read_task_answer(task_id: int, _: User = Depends(teacher_or_admin), db: Session = Depends(get_db)):
       return {"correct_answer": get_task(db, task_id).correct_answer}
   ```
7. `main.py` importuoti `StaticFiles` ir **failo gale, po visų maršrutų** prijungti frontendą:
   ```python
   from pathlib import Path
   from fastapi.staticfiles import StaticFiles
   app.mount("/", StaticFiles(directory=Path(__file__).parent / "frontend", html=True), name="frontend")
   ```
   Svarbu: mount'as turi būti po API maršrutų, kad `/topics`, `/docs`, `/openapi.json` liktų API.
8. `seed.py` papildyti nebūtina (jau 4 naudotojai / 3 rolės / 6 temos / 14 užduočių / 8 bandymai) – naudoti testavimui.

### F2. Bendras karkasas ir auth
9. `css/base.css`: reset, `box-sizing`, `:focus-visible`, `prefers-reduced-motion`, `img { max-width:100%; height:auto; display:block; }`, `.sr-only`, skip-link.
10. `css/layout.css`:
    - Container `max-width:1200px`, 12 stulpelių Grid, 24px gutter, 8px vertikalus ritmas.
    - **Header:** sticky, blur/permatomumas, logo kairėje, desktop nav horizontaliai (`.nav`), auth veiksmai dešinėje, `<button class="hamburger" aria-expanded aria-controls>`.
    - **Content:** šviesus fonas, kortelės, grid.
    - **Footer:** tamsus (slate), keli stulpeliai, kitoks nuorodų stilius nei header (inverted) – atitinka „analogiški elementai skirtingose srityse skirtinga išvaizda“.
    - Breakpointai: `768px` (mobile → tablet/desktop) ir `1024px` (talpa). Mobile-first.
11. `js/api.js`:
    - `login` siųsti `application/x-www-form-urlencoded` (backend `OAuth2PasswordRequestForm`).
    - `fetchApi(path, opts)` prideda `Authorization: Bearer <access>`; 401 → bandyti `POST /auth/refresh` su `{refresh_token}`; sėkmė → išsaugoti naują porą ir kartoti užklausą **vieną kartą**; nesėkmė → išvalyti ir nukreipti į `login.html`.
    - Klaidų mapinimas į lietuviškus toast pranešimus: 400/401/403/404/409/422/429; 422 – iš Pydantic `detail` ištraukti laukus.
12. `js/auth.js`: `saveTokens/clearTokens`, `getRole()` (decode JWT `role`/`sub`), `requireAuth(roles?)` guard, `logout()` (POST `/auth/logout` su refresh, tada išvalyti).
13. `js/layout.js`: į kiekvieną puslapį įterpia bendrą header/footer, pažymi aktyvų meniu pagal `location.pathname`, valdo hamburger (aria-expanded, Escape), rodo/slepia role-only nuorodas (`student` → Dashboard; `teacher` → Review; `admin` → Manage + Users).
14. `js/ui.js`: `openModal(title, bodyHtml, actions)` su focus trap + Escape + grąžinimu fokusą; `toast(msg, type)`; `skeleton(n)`; `pagination(container, {skip,limit,onChange})`; `emptyState`.

### F3. Puslapiai (po vieną, kiekvienas naudoja bendrą layout)
15. **index.html** – hero (iliustracija + CTA „Pradėti“/„Prisijungti“), `GET /topics?limit=6` kortelės, „Kaip veikia“ 3 žingsniai, footer.
16. **topics.html** – `GET /topics?skip&limit`; **search input** (client-side filtras pagal `title`), paieškos tuščias rezultatas, puslapiavimas (skip/limit).
17. **topic.html?id=** – `GET /topics/{id}` + `GET /topics/{id}/tasks?difficulty&min_difficulty&max_difficulty&skip&limit`; **range + select** filtrai sudėtingumui; užduočių kortelės su nuoroda į `task.html?id=`.
18. **task.html?topic=&task=** – `GET /tasks/{id}`; forma su **text input** atsakymui; `POST /topics/{tid}/tasks/{kid}/attempts`; po atsakymo – **result modal** (teisinga/neteisinga, kito žingsnio CTA); `GET /tasks/{id}/attempts` – savo bandymų sąrašas; **PATCH** pastabai (textarea modale); **DELETE** su patvirtinimo modalu. Teacher/admin: mygtukas „Rodyti atsakymą“ → `GET /tasks/{id}/answer`.
19. **login.html / register.html** – **text**, **password**, **password confirm**, **checkbox** („prisiminti“), inline validacija; register → `POST /auth/register`, tada login; klaidos 401/409/422 → toast/inline.
20. **dashboard.html** – `GET /users/me/dashboard` + `GET /users/me`; statistika (attempts_total, correct_total, accuracy), progresas pagal temas (progress bar), CTA; skeleton kol kraunasi. Tai „kelių esybių“ panaudojimo atvejis UI.
21. **profile.html** – `GET /users/me`; admin (arba savininkas) `GET /users/{id}`; admin – rolės keitimas (`select` + `PUT /users/{id}/role`) ir trynimas (`DELETE /users/{id}`) su patvirtinimo modalu.
22. **admin-topics.html** – `GET /topics`; **POST/PUT** forma: `text` (title), `textarea` (description); **DELETE** su modalu; 409 → toast.
23. **admin-tasks.html** – pasirinkti temą (`select` iš `/topics`), `GET /topics/{id}/tasks`; **POST/PUT** forma: `textarea` (question), `text` (correct_answer), `number`/`select` (difficulty 1–3); redaguojant – `GET /tasks/{id}/answer` prefilled; **DELETE** modalas.
24. **admin-users.html** – `GET /users` (naujas); `select` rolei; `PUT /users/{id}/role`; `DELETE /users/{id}` (ne savęs – backend 400).
25. **review.html** – teacher/admin: pasirinkti temą → užduotį → `GET /topics/{tid}/tasks/{kid}/attempts` (teacher/admin mato visus); **review modal**: `checkbox`/`radio` (is_correct), `textarea` (comment) → `PUT /attempts/{id}`.
26. Hamburger meniu: mobile – off-canvas dashboard su `transform` perėjimu; desktop (≥768px) – horizontalūs punktai.

### F4. Animacijos, a11y, vientisumas
27. Transitions/animacijos: mygtukų/hover `transition`, kortelių lift, modal `fade + scale`, hamburger `transform`, skeleton `shimmer`, turinio `fade-in`; visur atsižvelgti į `prefers-reduced-motion`.
28. Accessibility: semantiniai `header/main/nav/footer`, `aria-expanded`/`aria-controls`, focus trap modale, Escape, matomas `:focus-visible`, label + `aria-describedby` formose, `alt` iliustracijoms, spalvų kontrastas AA, skip-link.
29. Nuoseklumas: viena ikonų kalba, vienodi tarpai pagal 8px ritmą, vienodi mygtukų stiliai (header/CTA/footer skiriasi sąmoningai), formų klaidų vieta pastovi.

### F5. Testavimas
30. Paleisti: `docker compose up -d` → `python seed.py` → `uvicorn main:app --reload`; atidaryti `http://localhost:8000/`.
31. Scenarijai 3 rolėms: jonas/ona (student), mokytojas (teacher), admin.
    - Login → dashboard → tema → užduotis → atsakymas → result modal → pastabos PATCH → DELETE.
    - Teacher: review bandymų, PUT vertinimas.
    - Admin: temų/užduočių CRUD, naudotojų rolės, trynimas.
    - Token expiry: palaukti/force 401 → auto-refresh; logout.
    - Klaidos: 401 (be tokeno), 403 (svetimas bandymas), 404, 409, 422, 429 (6 blogi login).
32. Responsive: 375px, 768px, 1280px; patikrinti, kad nėra horizontalaus scroll; hamburger veikia; `img` neišlipa.
33. Įrankinė patikra: HTML validator, Lighthouse (Accessibility/Performance/SEO), console be klaidų.
34. Rubriko checklist (žr. žemiau) – visi punktai turi būti padengti.

### F6. Dokumentacija ir Git
35. `docs/UI.md`: ekranų aprašai, wireframe'ai, dizaino tokenai, API→UI mapinimas, paleidimas.
36. `README.md`: pridėti skyrių „3 laboras – UI“, nuorodą į wireframe'us, viešą URL, naudotojų kredencialus.
37. Užtikrinti `.gitignore` (`__pycache__`, `.env`, `node_modules` nereikia) ir commit'us su prasmingomis žinutėmis (tik paprašius/atliekant).

### F7. Diegimas Azure (vykdoma su naudotojo Azure paskyra)
38. Azure Database for MySQL Flexible Server: sukurti serverį + DB `mathdb`, nustatyti admin slaptažodį, ugniasienės taisyklę App Service išėjimui (arba „Allow Azure services“), TLS.
39. App Service (Linux, Python 3.12 arba Docker): nustatyti Application Settings:
    - `DATABASE_URL` (Azure MySQL, su TLS parametrais; PyMySQL – `?ssl_ca=/etc/ssl/certs/ca-certificates.crt` arba `ssl_verify_cert=true`)
    - `JWT_SECRET` (ilgas atsitiktinis, ne `.env.example`)
    - `WEBSITES_PORT=8000` (Docker) arba Startup Command `uvicorn main:app --host 0.0.0.0 --port 8000` (Python runtime)
40. Įdiegti: GitHub Actions zip/container deploy arba `az webapp up`; patikrinti `https://<app>.azurewebsites.net/docs` ir `/`.
41. Užpildyti prod DB: paleisti `seed.py` su prod `DATABASE_URL` (lokaliai arba App Service SSH).
42. Patvirtinti, kad viešas HTTPS URL veikia, klaidų 500 nėra; įrašyti URL į README.
43. Pastaba: laikyti 1 worker (`--workers 1`), nes login bandymų skaitiklis yra atmintyje (`main.py:241`) – keli worker'iai jo nedalins.

---

## API → UI mapinimas

| Ekranas | Endpointai |
|---|---|
| index | `GET /topics?limit=6` |
| topics | `GET /topics?skip&limit` |
| topic | `GET /topics/{id}`, `GET /topics/{id}/tasks?...` |
| task | `GET /tasks/{id}`, `POST /topics/{tid}/tasks/{kid}/attempts`, `GET /tasks/{id}/attempts`, `PATCH /attempts/{id}`, `DELETE /attempts/{id}`, `GET /tasks/{id}/answer`* |
| login/register | `POST /auth/login`, `POST /auth/register` |
| dashboard | `GET /users/me/dashboard`, `GET /users/me` |
| profile | `GET /users/me`, `GET /users/{id}`, `PUT /users/{id}/role`*, `DELETE /users/{id}`* |
| admin-topics | `GET/POST /topics`, `PUT/DELETE /topics/{id}` |
| admin-tasks | `GET /topics/{id}/tasks`, `POST /topics/{id}/tasks`, `GET /tasks/{id}/answer`*, `PUT/DELETE /tasks/{id}` |
| admin-users | `GET /users`*, `PUT /users/{id}/role`*, `DELETE /users/{id}`* |
| review | `GET /topics/{tid}/tasks/{kid}/attempts`, `PUT /attempts/{id}`* |

`*` = teacher/admin rolė arba naujas endpointas.

## Input tipų padengimas
text (username, answer, search, question), password (+confirm), select (difficulty, role, topic), number (difficulty), range (difficulty filtras), textarea (description, question, comment, student_note), checkbox (is_correct, prisiminti), radio (is_correct review). Tai daugiau nei „keli skirtingi tipai“.

## Kūrybiniai/spalvų sprendimai
- Šviesi tema, indigo primary + teal accent, šiltas neutralus fonas; tamsus footer.
- Header – permatomas/sticky; Content – kortelės; Footer – tamsus, kitoks nuorodų stilius.
- Iliustracijos – SVG (vektorinės), pritaikytos `max-width`.

## Rizikos ir sprendimai
- **Azure MySQL TLS su PyMySQL** – reikia `ca-certificates` ir `ssl_ca`/`ssl_verify_cert`; jei stringa neveikia, laikinai `require_secure_transport=OFF` (ne rekomenduojama) arba pridėti CA į konteinerį.
- **Static mount tvarka** – `app.mount("/", ...)` tik failo gale, kitaip užgoš API.
- **localStorage XSS** – priimtas kompromisas; paminėti gynime; galima vėliau pereiti prie HttpOnly cookie.
- **Nėra globalaus bandymų sąrašo** – studento istorija rodoma per užduotį; jei reikia „visi mano bandymai“ puslapio, reikėtų 3-io endpointo `GET /users/me/attempts` (neįtraukta į patvirtintą apimtį).
- **App Service Python build** gali lėtai įdiegti `cryptography`/`bcrypt`; Docker variantas patikimesnis.
- **Keli worker'iai** – login attempt counter nedalinamas; naudoti 1 worker.

## Validacijos planas (rubrikos checklist)
- [ ] Wireframe'ai (visi ekranai, desktop + mobile) `docs/wireframes/`.
- [ ] UI realizuotas visiems 3 rolėms.
- [ ] Responsive ≥1 breakpoint (768px), mobile hamburger / desktop horizontalus meniu.
- [ ] `img { max-width:100%; height:auto; }` + SVG iliustracijos.
- [ ] Header/Content/Footer – skirtingi stiliai, keli elementai, analogiški elementai skiriasi.
- [ ] Formos su kelių tipų input'ais (text/password/select/number/range/textarea/checkbox/radio).
- [ ] Transitions/animacijos + `prefers-reduced-motion`.
- [ ] Vektorinės ikonos (SVG sprite).
- [ ] Google Fonts (Space Grotesk + Manrope).
- [ ] Modalinis langas su aktualia informacija (result/confirm/review).
- [ ] Suderintos spalvos, AA kontrastas.
- [ ] Grid lygiavimas (12-col, 8px ritmas, jokio išsimėtymo).
- [ ] Matomumas/pasiekiamumas (focus, aria, skip-link, kontrastas).
- [ ] Formos aiškios ir nuoseklios (label, klaidų vieta, inline validacija).
- [ ] Vientisas dizainas, atitinkantis matematikos mokymosi temą.
- [ ] Viešas HTTPS diegimas Azure + patikrinti visi srautai.
- [ ] Kodas Git + README/wiki dokumentacija su UI aprašu ir URL.

## „Done“ kriterijus
Visi F0–F7 žingsniai atlikti; rubrikos checklist visi pažymėti; viešas Azure URL veikia su užpildyta DB ir 3 rolėmis; `python -m py_compile main.py` praeina; jokių 500 demonstravimo metu.
