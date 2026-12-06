"""Užpildo DB prasmingais duomenimis: python seed.py

Sukuria: 4 naudotojus (trys rolės), 6 temas, 14 užduočių ir 8 bandymus.
Kiekviena hierarchijos lentelė (topics, tasks, attempts) turi daugiau nei 5 prasmingus įrašus.
"""
from sqlalchemy import select
from main import *

Base.metadata.create_all(engine)
ensure_columns()

with SessionLocal() as db:
    # --- Naudotojai (trys rolės) ---
    for name, pw, role in [("admin", "admin123", "admin"),
                           ("mokytojas", "mokytojas123", "teacher"),
                           ("jonas", "jonas123", "student"),
                           ("ona", "ona12345", "student")]:
        if not db.scalar(select(User).where(User.username == name)):
            db.add(User(username=name, password_hash=hash_pw(pw), role=role))
    db.commit()

    # --- Temos ir užduotys (6 temos) ---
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
        "Kvadratinės lygtys": ("Kvadratinių lygčių sprendimas", [
            ("Išspręskite: x^2 - 5x + 6 = 0. Įrašykite didesnę šaknį", "3", 2),
            ("Išspręskite: x^2 = 49. Įrašykite teigiamą šaknį", "7", 1)]),
        "Logaritmai": ("Logaritmų apibrėžimas ir savybės", [
            ("Apskaičiuokite log2(32)", "5", 2),
            ("Apskaičiuokite log10(1000)", "3", 1)]),
    }
    if not db.scalar(select(Topic)):
        for title, (desc, tasks) in data.items():
            t = Topic(title=title, description=desc)
            t.tasks = [Task(question=q, correct_answer=a, difficulty=d) for q, a, d in tasks]
            db.add(t)
        db.commit()
        print("Sukurtos 6 temos ir 14 užduočių")
    else:
        print("Temos jau yra – praleidžiama")

    # --- Bandymai (8 prasmingi įrašai, keli naudotojai) ---
    if not db.scalar(select(Attempt)):
        users = {u.username: u for u in db.scalars(select(User)).all()}
        tasks = db.execute(select(Task, Topic).join(Topic)).all()
        by_key = {(topic.title, task.question): task for task, topic in tasks}
        demo = [
            ("jonas", "Trupmenos", "Apskaičiuokite 1/2 + 1/4 (dešimtaine trupmena)", "0.75", "Teisingai sudėta"),
            ("jonas", "Trupmenos", "Apskaičiuokite 3/5 · 10", "6", None),
            ("jonas", "Tiesinės lygtys", "Išspręskite: 5x - 7 = 3x + 9. x = ?", "8", "Puiku"),
            ("jonas", "Procentai", "Kiek yra 15% nuo 200?", "30", None),
            ("ona", "Trupmenos", "Apskaičiuokite 1/2 + 1/4 (dešimtaine trupmena)", "0.5", "Peržiūrėti trupmenų sudėtį"),
            ("ona", "Geometrija", "Stačiakampio kraštinės 5 ir 8. Koks plotas?", "13", "Tai perimetras, ne plotas"),
            ("ona", "Kvadratinės lygtys", "Išspręskite: x^2 - 5x + 6 = 0. Įrašykite didesnę šaknį", "3", "Gerai"),
            ("mokytojas", "Logaritmai", "Apskaičiuokite log2(32)", "5", "Teisingai"),
        ]
        for username, topic_title, question, answer, comment in demo:
            task = by_key[(topic_title, question)]
            db.add(Attempt(task_id=task.id, user_id=users[username].id, answer=answer,
                           is_correct=norm_equal(answer, task.correct_answer), comment=comment))
        db.commit()
        print("Sukurta 8 bandymai")
    else:
        print("Bandymai jau yra – praleidžiama")

    print("Baigta. admin/admin123, mokytojas/mokytojas123, jonas/jonas123, ona/ona12345")
