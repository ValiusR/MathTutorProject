"""Užpildo DB prasmingais duomenimis: python seed.py"""
from sqlalchemy import select
from main import *

Base.metadata.create_all(engine)
with SessionLocal() as db:
    for name, pw, role in [("admin", "admin123", "admin"), ("jonas", "jonas123", "student"),
                           ("ona", "ona12345", "student")]:
        if not db.scalar(select(User).where(User.username == name)):
            db.add(User(username=name, password_hash=hash_pw(pw), role=role))
    db.commit()
    if db.scalar(select(Topic)):
        print("Naudotojai patikrinti, temos jau yra"); raise SystemExit
    data = {
        "Trupmenos": ("Veiksmai su paprastosiomis ir dešimtainėmis trupmenomis", [
            ("Apskaičiuokite 1/2 + 1/4 (dešimtaine trupmena)", "0.75", 1),
            ("Apskaičiuokite 3/5 · 10", "6", 1),
            ("Apskaičiuokite 2/3 : 4/9 (dešimtaine)", "1.5", 2)]),
        "Tiesinės lygtys": ("Lygčių su vienu nežinomuoju sprendimas", [
            ("Išspręskite: 2x + 6 = 14. x = ?", "4", 1),
            ("Išspręskite: 5x - 7 = 3x + 9. x = ?", "8", 2),
            ("Išspręskite: 3(x - 2) = 2x + 1. x = ?", "7", 2)]),
        "Procentai": ("Procentų skaičiavimo uždaviniai", [
            ("Kiek yra 15% nuo 200?", "30", 1),
            ("Kaina po 20% nuolaidos – 48 €. Kokia buvo pradinė kaina?", "60", 3)]),
        "Geometrija": ("Plotai ir perimetrai", [
            ("Stačiakampio kraštinės 5 ir 8. Koks plotas?", "40", 1),
            ("Apskritimo spindulys 3. Ilgis (π≈3.14)?", "18.84", 2)]),
    }
    for title, (desc, tasks) in data.items():
        t = Topic(title=title, description=desc)
        t.tasks = [Task(question=q, correct_answer=a, difficulty=d) for q, a, d in tasks]
        db.add(t)
    db.commit()
    print("Sukurta. admin/admin123, jonas/jonas123, ona/ona12345")
