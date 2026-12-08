import os, re, uuid
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Dict, List, Literal, Optional

import bcrypt, jwt
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import (Boolean, DateTime, ForeignKey, Integer, String, Text,
                        create_engine, inspect, select, text)
from sqlalchemy.exc import IntegrityError
from sqlalchemy.sql.functions import count
from sqlalchemy.orm import (DeclarativeBase, Mapped, Session, mapped_column,
                            relationship, sessionmaker)

# config
load_dotenv()
DATABASE_URL = os.getenv("DATABASE_URL")
if not DATABASE_URL or not DATABASE_URL.startswith("mysql"):
    raise RuntimeError("Nenurodytas DATABASE_URL (MySQL). Pvz.: mysql+pymysql://root:root@localhost:3306/mathdb")
JWT_SECRET = os.getenv("JWT_SECRET")
if not JWT_SECRET:
    raise RuntimeError("Nenurodytas JWT_SECRET (žr. .env.example)")
JWT_ALG = "HS256"
ACCESS_MIN = 15
REFRESH_DAYS = 7
# Jei statinius failus atiduoda atskiras Nginx web serveris, API konteineris
# gali neturėti StaticFiles mount'o. Numatytai True – patogu lokaliai paleisti
# be Nginx (uvicorn main:app).
SERVE_FRONTEND = os.getenv("SERVE_FRONTEND", "true").strip().lower() not in {"0", "false", "no", "off"}

engine = create_engine(DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False)


def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


# models
class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(50), unique=True)
    password_hash: Mapped[str] = mapped_column(String(100))
    role: Mapped[str] = mapped_column(String(10), default="student")  # student | teacher | admin
    token_version: Mapped[int] = mapped_column(Integer, default=0)  # atsijungus padidinama - anuliuoja visus access žetonus
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    attempts = relationship("Attempt", cascade="all, delete-orphan", back_populates="user")
    tokens = relationship("RefreshToken", cascade="all, delete-orphan")

    @property
    def links(self) -> Dict[str, Dict[str, str]]:
        return {
            "self": {"href": f"/users/{self.id}"},
            "dashboard": {"href": "/users/me/dashboard"},
        }


class RefreshToken(Base):
    __tablename__ = "refresh_tokens"
    jti: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    revoked: Mapped[bool] = mapped_column(Boolean, default=False)


class Topic(Base):
    __tablename__ = "topics"
    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(100), unique=True)
    description: Mapped[str] = mapped_column(Text, default="")
    tasks = relationship("Task", cascade="all, delete-orphan", back_populates="topic")

    @property
    def links(self) -> Dict[str, Dict[str, str]]:
        return {
            "self": {"href": f"/topics/{self.id}"},
            "tasks": {"href": f"/topics/{self.id}/tasks"},
        }


class Task(Base):
    __tablename__ = "tasks"
    id: Mapped[int] = mapped_column(primary_key=True)
    topic_id: Mapped[int] = mapped_column(ForeignKey("topics.id", ondelete="CASCADE"))
    question: Mapped[str] = mapped_column(Text)
    correct_answer: Mapped[str] = mapped_column(String(100))
    difficulty: Mapped[int] = mapped_column(Integer, default=1)
    topic = relationship("Topic", back_populates="tasks")
    attempts = relationship("Attempt", cascade="all, delete-orphan", back_populates="task")

    @property
    def links(self) -> Dict[str, Dict[str, str]]:
        return {
            "self": {"href": f"/tasks/{self.id}"},
            "topic": {"href": f"/topics/{self.topic_id}"},
            "attempts": {"href": f"/topics/{self.topic_id}/tasks/{self.id}/attempts"},
        }


class Attempt(Base):
    __tablename__ = "attempts"
    id: Mapped[int] = mapped_column(primary_key=True)
    task_id: Mapped[int] = mapped_column(ForeignKey("tasks.id", ondelete="CASCADE"))
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    answer: Mapped[str] = mapped_column(String(100))
    is_correct: Mapped[bool] = mapped_column(Boolean)
    comment: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    student_note: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)  # mokinio asmeninė pastaba
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    task = relationship("Task", back_populates="attempts")
    user = relationship("User", back_populates="attempts")

    @property
    def links(self) -> Dict[str, Dict[str, str]]:
        return {
            "self": {"href": f"/attempts/{self.id}"},
            "task": {"href": f"/tasks/{self.task_id}"},
        }


# schemas
Links = Dict[str, Dict[str, str]]


class Model(BaseModel):
    # populate_by_name leidžia links lauka užpildyti pagal varda
    model_config = {"from_attributes": True, "populate_by_name": True}

    links: Links = Field(default_factory=dict, alias="_links")


class RegisterIn(BaseModel):
    username: str = Field(min_length=3, max_length=50, examples=["jonas"])
    password: str = Field(min_length=6, max_length=72, examples=["slaptazodis"])


class UserOut(Model):
    id: int
    username: str
    role: str
    created_at: datetime


class RoleIn(BaseModel):  # administratoriaus atliekamas rolės keitimas
    role: Literal["student", "teacher", "admin"]


class TokenOut(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class RefreshIn(BaseModel):
    refresh_token: str


class TopicIn(BaseModel):
    title: str = Field(min_length=1, max_length=100, examples=["Trupmenos"])
    description: str = Field(default="", max_length=2000)


class TopicOut(Model, TopicIn):
    id: int


class TaskIn(BaseModel):
    question: str = Field(min_length=1, examples=["Apskaičiuokite 1/2 + 1/3 (dešimtaine, 2 sk.)"])
    correct_answer: str = Field(min_length=1, max_length=100, examples=["0.83"])
    difficulty: int = Field(default=1, ge=1, le=3)


class TaskOut(Model):  # be teisingo atsakymo  (svečiams ir mokiniams)
    id: int
    topic_id: int
    question: str
    difficulty: int


class TaskAdminOut(TaskOut):
    correct_answer: str


class TaskAnswerOut(BaseModel):  # atskiras endpoint'as teisingam atsakymui (teacher/admin)
    correct_answer: str


class AttemptIn(BaseModel):
    answer: str = Field(min_length=1, max_length=100, examples=["0.83"])


class AttemptOut(Model):
    id: int
    task_id: int
    user_id: int
    answer: str
    is_correct: bool
    comment: Optional[str] = None
    student_note: Optional[str] = None
    created_at: datetime


class AttemptReviewIn(BaseModel):  # administratoriaus/mokytojo rankinis įvertinimo pataisymas
    is_correct: bool
    comment: Optional[str] = Field(default=None, max_length=500)


class AttemptOwnerEditIn(BaseModel):  # mokytojo pastabos prie mokinio bandymo redagavimas
    student_note: Optional[str] = Field(default=None, max_length=500)


class TopicSummary(BaseModel):  # dashboard'ui: Tema + agreguoti Task/Attempt duomenys
    topic: TopicOut
    tasks_count: int
    attempts_count: int
    correct_count: int


class DashboardOut(BaseModel):  # profilio dashboard, sukonstruota iš User + Task + Topic + Attempt
    user: UserOut
    attempts_total: int
    correct_total: int
    accuracy: float
    topics: List[TopicSummary]


# security
def hash_pw(p: str) -> str:
    return bcrypt.hashpw(p.encode(), bcrypt.gensalt()).decode()


def check_pw(p: str, h: str) -> bool:
    return bcrypt.checkpw(p.encode(), h.encode())


# nuo brute force- bandymų skaičius ribojamas lange
MAX_LOGIN_ATTEMPTS = 5
LOGIN_WINDOW_MIN = 15
_failed_logins: Dict[str, list] = {}  # username -> [nesėkmių skaičius, pirmos nesėkmės laikas]


def too_many_attempts(username: str) -> bool:
    entry = _failed_logins.get(username)
    if not entry:
        return False
    if now() - entry[1] > timedelta(minutes=LOGIN_WINDOW_MIN):
        _failed_logins.pop(username, None)
        return False
    return entry[0] >= MAX_LOGIN_ATTEMPTS


def record_failure(username: str) -> None:
    entry = _failed_logins.get(username)
    if not entry or now() - entry[1] > timedelta(minutes=LOGIN_WINDOW_MIN):
        _failed_logins[username] = [1, now()]
    else:
        entry[0] += 1


def clear_failures(username: str) -> None:
    _failed_logins.pop(username, None)


def make_token(user: User, kind: str, db: Session) -> str:
    if kind == "access":
        exp = now() + timedelta(minutes=ACCESS_MIN)
        # `tv` (token_version) leidžia atsijungimo metu nedelsiant anuliuoti visus senus access žetonus
        payload = {"sub": str(user.id), "role": user.role, "type": "access",
                   "tv": user.token_version, "exp": exp}
    else:
        exp = now() + timedelta(days=REFRESH_DAYS)
        jti = str(uuid.uuid4())
        db.add(RefreshToken(jti=jti, user_id=user.id, expires_at=exp))
        payload = {"sub": str(user.id), "type": "refresh", "jti": jti, "exp": exp}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)


def issue_pair(user: User, db: Session) -> TokenOut:
    pair = TokenOut(access_token=make_token(user, "access", db),
                    refresh_token=make_token(user, "refresh", db))
    db.commit()
    return pair


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


oauth2 = OAuth2PasswordBearer(tokenUrl="/auth/login", auto_error=False)


def current_user(token: Optional[str] = Depends(oauth2), db: Session = Depends(get_db)) -> User:
    if not token:
        raise HTTPException(401, "Reikalingas prisijungimas", headers={"WWW-Authenticate": "Bearer"})
    try:
        p = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALG])
    except jwt.PyJWTError:
        raise HTTPException(401, "Netinkamas arba pasibaigęs žetonas", headers={"WWW-Authenticate": "Bearer"})
    if p.get("type") != "access":
        raise HTTPException(401, "Netinkamas žetono tipas")
    try:
        user_id = int(p["sub"])
    except (KeyError, TypeError, ValueError):
        raise HTTPException(401, "Netinkamas žetono turinys")
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(401, "Naudotojas nebeegzistuoja")
    if p.get("tv", 0) != user.token_version:
        raise HTTPException(401, "Žetonas negalioja (atsijungta)")
    return user


def admin_only(user: User = Depends(current_user)) -> User:
    if user.role != "admin":
        raise HTTPException(403, "Reikalinga administratoriaus rolė")
    return user


def teacher_or_admin(user: User = Depends(current_user)) -> User:
    if user.role not in ("teacher", "admin"):
        raise HTTPException(403, "Reikalinga mokytojo arba administratoriaus rolė")
    return user


# helpers
def norm_equal(a: str, b: str) -> bool:
    a, b = a.strip().lower().replace(",", "."), b.strip().lower().replace(",", ".")
    try:
        return abs(float(a) - float(b)) < 1e-9
    except ValueError:
        return re.sub(r"\s+", "", a) == re.sub(r"\s+", "", b)


def get_topic(db: Session, topic_id: int) -> Topic:
    t = db.get(Topic, topic_id)
    if not t:
        raise HTTPException(404, "Tema nerasta")
    return t


def get_task(db: Session, task_id: int) -> Task:
    t = db.get(Task, task_id)
    if not t:
        raise HTTPException(404, "Užduotis nerasta")
    return t


def get_attempt(db: Session, attempt_id: int) -> Attempt:
    a = db.get(Attempt, attempt_id)
    if not a:
        raise HTTPException(404, "Bandymas nerastas")
    return a


def camel_id(route) -> str:  # read_attempt -> readAttempt
    head, *rest = route.name.split("_")
    return head + "".join(w.capitalize() for w in rest)


R401 = {401: {"description": "Nėra arba negalioja žetonas"}}
R403 = {403: {"description": "Nepakanka teisių"}}
R404 = {404: {"description": "Resursas nerastas"}}
R409 = {409: {"description": "Konfliktas (pasikartojanti reikšmė)"}}


# app
app = FastAPI(
    title="Matematikos uždavinių sistemos API",
    version="1.0.0",
    generate_unique_id_function=camel_id,
    description="Mokiniai sprendžia matematikos uždavinius pagal temas ir gauna automatinį įvertinimą. "
                "Hierarchija: Tema → Užduotis → Bandymas. Rolės: svečias, mokinys (student), "
                "mokytojas (teacher), administratorius (admin).",
)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


@app.middleware("http")
async def frontend_cache_headers(request: Request, call_next):
    """Leidžia naršyklei visada patikrinti, ar frontend failai nepakitę."""
    response = await call_next(request)
    path = request.url.path
    if path == "/" or path.endswith((".html", ".css", ".js", ".svg", ".png", ".jpg", ".jpeg", ".webp")):
        response.headers["Cache-Control"] = "no-cache, must-revalidate"
    return response


def ensure_columns():
    """Papildo jau egzistuojančią DB naujomis stulpeliais (be migracijų įrankio).
    create_all nekeičia esamų lentelių, todėl pridėtus stulpelius įtraukiame atskirai."""
    insp = inspect(engine)
    additions = {"attempts": {"student_note": "VARCHAR(500) NULL"},
                 "users": {"token_version": "INT NOT NULL DEFAULT 0"}}
    for table, columns in additions.items():
        if not insp.has_table(table):
            continue
        existing = {c["name"] for c in insp.get_columns(table)}
        for name, ddl in columns.items():
            if name not in existing:
                with engine.begin() as conn:
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {ddl}"))


@app.on_event("startup")
def startup():
    Base.metadata.create_all(engine)
    ensure_columns()


@app.exception_handler(IntegrityError)
async def integrity_error_handler(request: Request, exc: IntegrityError):
    """DB vientisumo klaida (pvz., pasikartojanti unikali reikšmė) - grąžiname 409, o ne 500."""
    return JSONResponse(status_code=409, content={"detail": "Konfliktas: duomenų vientisumo pažeidimas"})


# Auth
@app.post("/auth/register", response_model=UserOut, status_code=201, tags=["Auth"],
          summary="Registruotis", responses=R409)
def register(body: RegisterIn, db: Session = Depends(get_db)):
    if db.scalar(select(User).where(User.username == body.username)):
        raise HTTPException(409, "Toks naudotojo vardas jau užimtas")
    u = User(username=body.username, password_hash=hash_pw(body.password), role="student")
    db.add(u); db.commit(); db.refresh(u)
    return u


@app.post("/auth/login", response_model=TokenOut, tags=["Auth"],
          summary="Prisijungti", responses={**R401, 429: {"description": "Per daug nesėkmingų bandymų"}})
def login(form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    if too_many_attempts(form.username):
        raise HTTPException(429, f"Per daug nesėkmingų bandymų. Pabandykite po {LOGIN_WINDOW_MIN} min.",
                            headers={"Retry-After": str(LOGIN_WINDOW_MIN * 60)})
    u = db.scalar(select(User).where(User.username == form.username))
    if not u or not check_pw(form.password, u.password_hash):
        record_failure(form.username)
        raise HTTPException(401, "Neteisingas vardas arba slaptažodis")
    clear_failures(form.username)
    return issue_pair(u, db)


@app.post("/auth/refresh", response_model=TokenOut, tags=["Auth"],
          summary="Atnaujinti žetonus", responses=R401)
def refresh(body: RefreshIn, db: Session = Depends(get_db)):
    try:
        p = jwt.decode(body.refresh_token, JWT_SECRET, algorithms=[JWT_ALG])
    except jwt.PyJWTError:
        raise HTTPException(401, "Netinkamas arba pasibaigęs refresh žetonas")
    rt = db.get(RefreshToken, p.get("jti")) if p.get("type") == "refresh" else None
    if not rt or rt.revoked or rt.expires_at < now():
        raise HTTPException(401, "Refresh žetonas negalioja")
    user = db.get(User, rt.user_id)
    if not user:  # naudotojas galėjo būti pašalintas - venkime 500
        raise HTTPException(401, "Naudotojas nebeegzistuoja")
    rt.revoked = True  # kiekvienas refresh žetonas naudojamas tik vieną kartą
    return issue_pair(user, db)


@app.post("/auth/logout", status_code=204, tags=["Auth"],
          summary="Atsijungti (anuliuoja visus naudotojo žetonus)")
def logout(body: RefreshIn, db: Session = Depends(get_db)):
    try:
        p = jwt.decode(body.refresh_token, JWT_SECRET, algorithms=[JWT_ALG])
    except jwt.PyJWTError:
        return Response(status_code=204)
    if p.get("type") != "refresh":
        return Response(status_code=204)
    rt = db.get(RefreshToken, p.get("jti"))
    try:
        user_id = rt.user_id if rt else int(p["sub"])
    except (KeyError, TypeError, ValueError):
        user_id = None
    user = db.get(User, user_id) if user_id is not None else None
    if user:
        user.token_version += 1 # seni access
        for token in db.scalars(select(RefreshToken).where(
                RefreshToken.user_id == user.id,
                RefreshToken.revoked.is_(False))):
            token.revoked = True  # anuliuoja visus refresh
        db.commit()
    return Response(status_code=204)


# Users
@app.get("/users/me", response_model=UserOut, tags=["Users"], summary="Mano profilis", responses=R401)
def me(user: User = Depends(current_user)):
    return user


@app.get("/users/me/dashboard", response_model=DashboardOut, tags=["Users"],
         summary="Profilio dashboard (User + Topic + Task + Attempt)", responses=R401)
def dashboard(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Panaudojimo atvejis, kai resursas sukonstruojamas iš kelių esybių:
    naudotojas + jo bandymai + temos + užduotys (agregatai)."""
    rows = db.execute(
        select(Task.topic_id, Attempt.is_correct)
        .join(Attempt, Attempt.task_id == Task.id)
        .where(Attempt.user_id == user.id)
    ).all()
    attempts_total = len(rows)
    correct_total = sum(1 for _, ok in rows if ok)
    total_per_topic = Counter(tid for tid, _ in rows)
    correct_per_topic = Counter(tid for tid, ok in rows if ok)
    task_counts = dict(db.execute(
        select(Task.topic_id, count(Task.id)).group_by(Task.topic_id)
    ).all())
    topics = db.scalars(select(Topic).order_by(Topic.id)).all()
    return DashboardOut(
        user=UserOut.model_validate(user),
        attempts_total=attempts_total,
        correct_total=correct_total,
        accuracy=round(correct_total / attempts_total, 4) if attempts_total else 0.0,
        topics=[TopicSummary(topic=TopicOut.model_validate(t),
                             tasks_count=task_counts.get(t.id, 0),
                             attempts_count=total_per_topic.get(t.id, 0),
                             correct_count=correct_per_topic.get(t.id, 0)) for t in topics],
    )


@app.get("/users/{user_id}", response_model=UserOut, tags=["Users"],
         summary="Vienas naudotojas (savininkas arba admin)",
         responses={**R401, **R403, **R404})
def read_user(user_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if user.id != user_id and user.role != "admin":
        raise HTTPException(403, "Galima peržiūrėti tik savo profilį")
    u = db.get(User, user_id)
    if not u:
        raise HTTPException(404, "Naudotojas nerastas")
    return u


@app.get("/users", response_model=List[UserOut], tags=["Users"],
         summary="Naudotojų sąrašas (admin)", responses={**R401, **R403})
def list_users(skip: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=100),
               _: User = Depends(admin_only), db: Session = Depends(get_db)):
    return db.scalars(select(User).order_by(User.id).offset(skip).limit(limit)).all()


@app.put("/users/{user_id}/role", response_model=UserOut, tags=["Users"],
         summary="Pakeisti naudotojo rolę (admin)",
         responses={**R401, **R403, **R404, 400: {"description": "Negalima keisti savo rolės"}})
def change_role(user_id: int, body: RoleIn, admin: User = Depends(admin_only), db: Session = Depends(get_db)):
    u = db.get(User, user_id)
    if not u:
        raise HTTPException(404, "Naudotojas nerastas")
    if u.id == admin.id:
        raise HTTPException(400, "Negalima keisti savo pačio rolės")
    u.role = body.role
    db.commit(); db.refresh(u)
    return u


@app.delete("/users/{user_id}", status_code=204, tags=["Users"], summary="Pašalinti naudotoją (admin)",
            responses={**R401, **R403, **R404, 400: {"description": "Negalima pašalinti savęs"}})
def delete_user(user_id: int, admin: User = Depends(admin_only), db: Session = Depends(get_db)):
    u = db.get(User, user_id)
    if not u:
        raise HTTPException(404, "Naudotojas nerastas")
    if u.id == admin.id:
        raise HTTPException(400, "Negalima pašalinti savęs")
    db.delete(u); db.commit()
    return Response(status_code=204)


# Topics (1-5)
@app.get("/topics", response_model=List[TopicOut], tags=["Topics"], summary="Temų sąrašas (viešas)")
def list_topics(skip: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=100), db: Session = Depends(get_db)):
    return db.scalars(select(Topic).order_by(Topic.id).offset(skip).limit(limit)).all()


@app.get("/topics/{topic_id}", response_model=TopicOut, tags=["Topics"], summary="Viena tema (viešas)",
         responses=R404)
def read_topic(topic_id: int, db: Session = Depends(get_db)):
    return get_topic(db, topic_id)


@app.post("/topics", response_model=TopicOut, status_code=201, tags=["Topics"], summary="Sukurti temą (admin)",
          responses={**R401, **R403, **R409})
def create_topic(body: TopicIn, response: Response, _: User = Depends(admin_only), db: Session = Depends(get_db)):
    if db.scalar(select(Topic).where(Topic.title == body.title)):
        raise HTTPException(409, "Tema tokiu pavadinimu jau egzistuoja")
    t = Topic(**body.model_dump()); db.add(t); db.commit(); db.refresh(t)
    response.headers["Location"] = f"/topics/{t.id}"
    return t


@app.put("/topics/{topic_id}", response_model=TopicOut, tags=["Topics"], summary="Redaguoti temą (admin)",
         responses={**R401, **R403, **R404, **R409})
def update_topic(topic_id: int, body: TopicIn, _: User = Depends(admin_only), db: Session = Depends(get_db)):
    t = get_topic(db, topic_id)
    if db.scalar(select(Topic).where(Topic.title == body.title, Topic.id != topic_id)):
        raise HTTPException(409, "Tema tokiu pavadinimu jau egzistuoja")
    t.title, t.description = body.title, body.description
    db.commit(); db.refresh(t)
    return t


@app.delete("/topics/{topic_id}", status_code=204, tags=["Topics"], summary="Pašalinti temą (admin)",
            responses={**R401, **R403, **R404})
def delete_topic(topic_id: int, _: User = Depends(admin_only), db: Session = Depends(get_db)):
    db.delete(get_topic(db, topic_id)); db.commit()
    return Response(status_code=204)


# Tasks (6-10): sąrašas ir kūrimas po tema, likusieji pagal /tasks/{id}
@app.get("/topics/{topic_id}/tasks", response_model=List[TaskOut], tags=["Tasks"],
         summary="Visos temos užduotys (hierarchinis, viešas; filtras pagal sudėtingumą)", responses=R404)
def list_tasks(topic_id: int, skip: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=100),
               difficulty: Optional[int] = Query(None, ge=1, le=3, description="Tikslus sudėtingumas (1-3)"),
               min_difficulty: Optional[int] = Query(None, ge=1, le=3, description="Mažiausias sudėtingumas"),
               max_difficulty: Optional[int] = Query(None, ge=1, le=3, description="Didžiausias sudėtingumas"),
               db: Session = Depends(get_db)):
    get_topic(db, topic_id)
    q = select(Task).where(Task.topic_id == topic_id)
    if difficulty is not None:
        q = q.where(Task.difficulty == difficulty)
    if min_difficulty is not None:
        q = q.where(Task.difficulty >= min_difficulty)
    if max_difficulty is not None:
        q = q.where(Task.difficulty <= max_difficulty)
    return db.scalars(q.order_by(Task.id).offset(skip).limit(limit)).all()


@app.post("/topics/{topic_id}/tasks", response_model=TaskAdminOut, status_code=201, tags=["Tasks"],
          summary="Sukurti užduotį temoje (teacher/admin)", responses={**R401, **R403, **R404})
def create_task(topic_id: int, body: TaskIn, response: Response, _: User = Depends(teacher_or_admin),
                db: Session = Depends(get_db)):
    get_topic(db, topic_id)
    t = Task(topic_id=topic_id, **body.model_dump()); db.add(t); db.commit(); db.refresh(t)
    response.headers["Location"] = f"/tasks/{t.id}"
    return t


@app.get("/tasks/{task_id}", response_model=TaskOut, tags=["Tasks"], summary="Viena užduotis (viešas)",
         responses=R404)
def read_task(task_id: int, db: Session = Depends(get_db)):
    return get_task(db, task_id)


@app.get("/tasks/{task_id}/answer", response_model=TaskAnswerOut, tags=["Tasks"],
         summary="Teisingas atsakymas (teacher/admin)", responses={**R401, **R403, **R404})
def read_task_answer(task_id: int, _: User = Depends(teacher_or_admin), db: Session = Depends(get_db)):
    return {"correct_answer": get_task(db, task_id).correct_answer}


@app.put("/tasks/{task_id}", response_model=TaskAdminOut, tags=["Tasks"],
         summary="Redaguoti užduotį (teacher/admin)", responses={**R401, **R403, **R404})
def update_task(task_id: int, body: TaskIn, _: User = Depends(teacher_or_admin), db: Session = Depends(get_db)):
    t = get_task(db, task_id)
    for k, v in body.model_dump().items():
        setattr(t, k, v)
    db.commit(); db.refresh(t)
    return t


@app.delete("/tasks/{task_id}", status_code=204, tags=["Tasks"], summary="Pašalinti užduotį (teacher/admin)",
            responses={**R401, **R403, **R404})
def delete_task(task_id: int, _: User = Depends(teacher_or_admin), db: Session = Depends(get_db)):
    db.delete(get_task(db, task_id)); db.commit()
    return Response(status_code=204)


# Attempts (11-15): bandymas - nekeičiamas įrašas; įvertinimo pataisymas - teacher/admin
# Hierarchinis metodas per visus 3 taikomosios srities objektus: Tema → Užduotis → Bandymas
@app.get("/topics/{topic_id}/tasks/{task_id}/attempts", response_model=List[AttemptOut], tags=["Attempts"],
         summary="Hierarchinis metodas per visus 3 objektus (student - savo, teacher/admin - visų)",
         responses={**R401, **R404})
def list_nested_attempts(topic_id: int, task_id: int, skip: int = Query(0, ge=0),
                         limit: int = Query(50, ge=1, le=100),
                         is_correct: Optional[bool] = Query(None, description="Filtruoti pagal įvertinimą"),
                         user: User = Depends(current_user), db: Session = Depends(get_db)):
    get_topic(db, topic_id)
    task = get_task(db, task_id)
    if task.topic_id != topic_id:
        raise HTTPException(404, "Užduotis nepriklauso nurodytai temai")
    q = select(Attempt).where(Attempt.task_id == task_id)
    if user.role == "student":
        q = q.where(Attempt.user_id == user.id)
    if is_correct is not None:
        q = q.where(Attempt.is_correct.is_(is_correct))
    return db.scalars(q.order_by(Attempt.id).offset(skip).limit(limit)).all()


@app.post("/topics/{topic_id}/tasks/{task_id}/attempts", response_model=AttemptOut, status_code=201,
          tags=["Attempts"], summary="Pateikti atsakymą 3 lygių hierarchijoje",
          responses={**R401, **R404})
def create_nested_attempt(topic_id: int, task_id: int, body: AttemptIn, response: Response,
                          user: User = Depends(current_user), db: Session = Depends(get_db)):
    get_topic(db, topic_id)
    task = get_task(db, task_id)
    if task.topic_id != topic_id:
        raise HTTPException(404, "Užduotis nepriklauso nurodytai temai")
    a = Attempt(task_id=task_id, user_id=user.id, answer=body.answer,
                is_correct=norm_equal(body.answer, task.correct_answer))
    db.add(a); db.commit(); db.refresh(a)
    response.headers["Location"] = f"/attempts/{a.id}"
    return a


@app.get("/tasks/{task_id}/attempts", response_model=List[AttemptOut], tags=["Attempts"],
         summary="Užduoties bandymai (student - savo, teacher/admin - visų)",
         responses={**R401, **R404})
def list_attempts(task_id: int, skip: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=100),
                  user: User = Depends(current_user), db: Session = Depends(get_db)):
    get_task(db, task_id)
    q = select(Attempt).where(Attempt.task_id == task_id)
    if user.role == "student":
        q = q.where(Attempt.user_id == user.id)
    return db.scalars(q.order_by(Attempt.id).offset(skip).limit(limit)).all()


@app.post("/tasks/{task_id}/attempts", response_model=AttemptOut, status_code=201, tags=["Attempts"],
          summary="Pateikti atsakymą (automatinis įvertinimas)", responses={**R401, **R404})
def create_attempt(task_id: int, body: AttemptIn, response: Response,
                   user: User = Depends(current_user), db: Session = Depends(get_db)):
    t = get_task(db, task_id)
    a = Attempt(task_id=task_id, user_id=user.id, answer=body.answer,
                is_correct=norm_equal(body.answer, t.correct_answer))
    db.add(a); db.commit(); db.refresh(a)
    response.headers["Location"] = f"/attempts/{a.id}"
    return a


@app.get("/attempts/{attempt_id}", response_model=AttemptOut, tags=["Attempts"],
         summary="Vienas bandymas (savininkas, teacher arba admin)",
         responses={**R401, **R403, **R404})
def read_attempt(attempt_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    a = get_attempt(db, attempt_id)
    if user.role == "student" and a.user_id != user.id:
        raise HTTPException(403, "Tai ne jūsų bandymas")
    return a


@app.put("/attempts/{attempt_id}", response_model=AttemptOut, tags=["Attempts"],
         summary="Pataisyti bandymo įvertinimą (teacher/admin)", responses={**R401, **R403, **R404})
def update_attempt(attempt_id: int, body: AttemptReviewIn, _: User = Depends(teacher_or_admin),
                   db: Session = Depends(get_db)):
    a = get_attempt(db, attempt_id)
    a.is_correct, a.comment = body.is_correct, body.comment
    db.commit(); db.refresh(a)
    return a


@app.patch("/attempts/{attempt_id}", response_model=AttemptOut, tags=["Attempts"],
           summary="Redaguoti bandymo pastabą (teacher/admin)",
           responses={**R401, **R403, **R404})
def edit_attempt_note(attempt_id: int, body: AttemptOwnerEditIn,
                      _: User = Depends(teacher_or_admin), db: Session = Depends(get_db)):
    """Pastabas prie mokinio sprendimo rašo mokytojas arba administratorius."""
    a = get_attempt(db, attempt_id)
    a.student_note = body.student_note
    db.commit(); db.refresh(a)
    return a


@app.delete("/attempts/{attempt_id}", status_code=204, tags=["Attempts"],
            summary="Pašalinti bandymą (teacher/admin)", responses={**R401, **R403, **R404})
def delete_attempt(attempt_id: int, _: User = Depends(teacher_or_admin), db: Session = Depends(get_db)):
    a = get_attempt(db, attempt_id)
    db.delete(a); db.commit()
    return Response(status_code=204)


# Frontend (statiniai failai). SVARBU: mount'as turi būti paskutinė failo eilutė,
# kitaip jis užgoš API maršrutus (/topics, /docs, /openapi.json).
# Kai SERVE_FRONTEND=false, statinius failus atiduoda Nginx web serveris.
if SERVE_FRONTEND:
    app.mount("/", StaticFiles(directory=Path(__file__).resolve().parent / "frontend", html=True), name="frontend")
