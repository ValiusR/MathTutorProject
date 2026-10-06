# Matematikos uždavinių sistema – REST API (L1)

## Paleidimas
```bash
docker compose up -d                 # MySQL
cp .env.example .env                 # pakeisk JWT_SECRET
pip install -r requirements.txt
python seed.py                       # demo duomenys
uvicorn main:app --reload
```
Swagger UI: http://localhost:8000/docs · OpenAPI: `/openapi.json` (kopija – `openapi.json`).
Patikra: `python smoke_test.py` (**išvalo DB lenteles!**, tikrina 15 metodų, kaskadinį trynimą, klaidų kodus).

Demo paskyros: `admin/admin123`, `jonas/jonas123`, `ona/ona12345`.

## Hierarchija: Tema → Užduotis → Bandymas

| # | Metodas | Kelias | Kas gali | Sėkmė |
|---|---|---|---|---|
| 1 | GET | /topics | visi | 200 |
| 2 | GET | /topics/{id} | visi | 200 |
| 3 | POST | /topics | admin | 201 |
| 4 | PUT | /topics/{id} | admin | 200 |
| 5 | DELETE | /topics/{id} | admin | 204 |
| 6 | GET | /topics/{id}/tasks (hierarchinis) | visi | 200 |
| 7 | GET | /tasks/{id} | visi | 200 |
| 8 | POST | /topics/{id}/tasks | admin | 201 |
| 9 | PUT | /tasks/{id} | admin | 200 |
| 10 | DELETE | /tasks/{id} | admin | 204 |
| 11 | GET | /tasks/{id}/attempts (hierarchinis) | mokinys (savo) / admin (visi) | 200 |
| 12 | GET | /attempts/{id} | savininkas / admin | 200 |
| 13 | POST | /tasks/{id}/attempts | prisijungęs | 201 |
| 14 | PUT | /attempts/{id} (rankinis įvertinimo pataisymas) | admin | 200 |
| 15 | DELETE | /attempts/{id} | savininkas / admin | 204 |

Sprendimo bandymas yra nekeičiamas įrašas - mokinys sprendžia iš naujo kurdamas naują bandymą.

Papildomi: `POST /auth/register` (201), `/auth/login`, `/auth/refresh`, `/auth/logout` (204),
`GET /users/me`, `DELETE /users/{id}` (admin, 204).