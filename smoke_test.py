"""Visų 15 metodų ir klaidų kodų patikra prieš MySQL (naudoja .env DATABASE_URL).
ĮSPĖJIMAS: išvalo ir iš naujo sukuria lenteles! Paleisti: python smoke_test.py"""
from sqlalchemy import text
import main
main.Base.metadata.drop_all(main.engine)
main.Base.metadata.create_all(main.engine)
import seed  # užpildo DB demo duomenimis
from fastapi.testclient import TestClient

c = TestClient(main.app)

def count(table):
    with main.engine.connect() as conn:
        return conn.execute(text(f"SELECT COUNT(*) FROM {table}")).scalar()

def tok(u, p):
    r = c.post("/auth/login", data={"username": u, "password": p}); assert r.status_code == 200, r.text
    return {"Authorization": "Bearer " + r.json()["access_token"]}, r.json()["refresh_token"]

adm, _ = tok("admin", "admin123"); jon, rt = tok("jonas", "jonas123"); ona, _ = tok("ona", "ona12345")

def chk(r, code):
    assert r.status_code == code, (r.request.method, r.request.url, r.status_code, r.text)
    print(code, r.request.method, r.request.url.path)
    return r

print("--- 15 metodų")
chk(c.get("/topics"), 200)
chk(c.get("/topics/1"), 200)
tid = chk(c.post("/topics", json={"title": "Skaičiai"}, headers=adm), 201).json()["id"]
chk(c.put(f"/topics/{tid}", json={"title": "Skaičiai 2", "description": "x"}, headers=adm), 200)
chk(c.get(f"/topics/{tid}/tasks"), 200)
kid = chk(c.post(f"/topics/{tid}/tasks", json={"question": "1+1?", "correct_answer": "2"}, headers=adm), 201).json()["id"]
t = chk(c.get(f"/tasks/{kid}"), 200).json(); assert "correct_answer" not in t
chk(c.put(f"/tasks/{kid}", json={"question": "2+2?", "correct_answer": "4"}, headers=adm), 200)
a = chk(c.post(f"/tasks/{kid}/attempts", json={"answer": "5"}, headers=jon), 201).json(); aid = a["id"]; assert a["is_correct"] is False
chk(c.post(f"/tasks/{kid}/attempts", json={"answer": "4,0"}, headers=ona), 201)
assert len(chk(c.get(f"/tasks/{kid}/attempts", headers=jon), 200).json()) == 1   # mokinys mato tik savo
assert len(chk(c.get(f"/tasks/{kid}/attempts", headers=adm), 200).json()) == 2   # admin mato visus
chk(c.get(f"/attempts/{aid}", headers=jon), 200)
r = chk(c.put(f"/attempts/{aid}", json={"is_correct": True, "comment": "Dalinis kreditas"}, headers=adm), 200); assert r.json()["is_correct"] is True
chk(c.delete(f"/attempts/{aid}", headers=jon), 204)
print("--- kaskadinis trynimas MySQL lygyje")
before_t, before_a = count("tasks"), count("attempts")
chk(c.delete(f"/topics/{tid}", headers=adm), 204)   # turi pašalinti užduotį ir ona bandymą
assert count("tasks") == before_t - 1 and count("attempts") == before_a - 1, "kaskada neveikia"
print("kaskada OK")
print("--- klaidų atvejai")
chk(c.get("/topics/9999"), 404)
chk(c.get("/tasks/9999"), 404)
chk(c.get("/attempts/9999", headers=jon), 404)
chk(c.post("/topics", json={"title": ""}, headers=adm), 422)
chk(c.post("/topics", json={"title": "Y"}), 401)
chk(c.post("/topics", json={"title": "Y"}, headers=jon), 403)
chk(c.put("/attempts/1", json={"is_correct": True}, headers=jon), 403)   # mokinys negali PUT
chk(c.post("/topics", json={"title": "Trupmenos"}, headers=adm), 409)
chk(c.post("/tasks/1/attempts", json={"answer": "1"}), 401)
foreign = chk(c.post("/tasks/1/attempts", json={"answer": "0.75"}, headers=jon), 201).json()
assert foreign["is_correct"] is True
chk(c.get(f"/attempts/{foreign['id']}", headers=ona), 403)               # svetimas bandymas
chk(c.delete(f"/attempts/{foreign['id']}", headers=ona), 403)
chk(c.post("/auth/login", data={"username": "jonas", "password": "bloga"}), 401)
chk(c.post("/auth/refresh", json={"refresh_token": rt}), 200)
chk(c.post("/auth/refresh", json={"refresh_token": rt}), 401)            # pakartotinis naudojimas
tmp = chk(c.post("/auth/register", json={"username": "laikinas", "password": "slaptazodis"}), 201).json()
chk(c.delete(f"/users/{tmp['id']}", headers=adm), 204)   # trinamas tik savo laikinas naudotojas
print("VISKAS GERAI")
