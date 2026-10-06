import os, re, uuid
from datetime import datetime, timedelta, timezone
from typing import List, Optional

import bcrypt, jwt
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Query, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from pydantic import BaseModel, Field
from sqlalchemy import (Boolean, DateTime, ForeignKey, Integer, String, Text,
                        create_engine, select)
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
    role: Mapped[str] = mapped_column(String(10), default="student")  # student | admin
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    attempts = relationship("Attempt", cascade="all, delete-orphan", back_populates="user")
    tokens = relationship("RefreshToken", cascade="all, delete-orphan")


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


class Task(Base):
    __tablename__ = "tasks"
    id: Mapped[int] = mapped_column(primary_key=True)
    topic_id: Mapped[int] = mapped_column(ForeignKey("topics.id", ondelete="CASCADE"))
    question: Mapped[str] = mapped_column(Text)
    correct_answer: Mapped[str] = mapped_column(String(100))
    difficulty: Mapped[int] = mapped_column(Integer, default=1)
    topic = relationship("Topic", back_populates="tasks")
    attempts = relationship("Attempt", cascade="all, delete-orphan", back_populates="task")


class Attempt(Base):
    __tablename__ = "attempts"
    id: Mapped[int] = mapped_column(primary_key=True)
    task_id: Mapped[int] = mapped_column(ForeignKey("tasks.id", ondelete="CASCADE"))
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    answer: Mapped[str] = mapped_column(String(100))
    is_correct: Mapped[bool] = mapped_column(Boolean)
    comment: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    task = relationship("Task", back_populates="attempts")
    user = relationship("User", back_populates="attempts")


# schemas
class Model(BaseModel):
    model_config = {"from_attributes": True}


class RegisterIn(BaseModel):
    username: str = Field(min_length=3, max_length=50, examples=["jonas"])
    password: str = Field(min_length=6, max_length=72, examples=["slaptazodis"])


class UserOut(Model):
    id: int
    username: str
    role: str
    created_at: datetime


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


class TaskOut(Model):  # be teisingo atsakymo - skirta svečiams ir mokiniams
    id: int
    topic_id: int
    question: str
    difficulty: int


class TaskAdminOut(TaskOut):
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
    created_at: datetime


class AttemptReviewIn(BaseModel):  # administratoriaus rankinis įvertinimo pataisymas
    is_correct: bool
    comment: Optional[str] = Field(default=None, max_length=500)


# security
def hash_pw(p: str) -> str:
    return bcrypt.hashpw(p.encode(), bcrypt.gensalt()).decode()


def check_pw(p: str, h: str) -> bool:
    return bcrypt.checkpw(p.encode(), h.encode())


def make_token(user: User, kind: str, db: Session) -> str:
    if kind == "access":
        exp = now() + timedelta(minutes=ACCESS_MIN)
        payload = {"sub": str(user.id), "role": user.role, "type": "access", "exp": exp}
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
    user = db.get(User, int(p["sub"]))
    if not user:
        raise HTTPException(401, "Naudotojas nebeegzistuoja")
    return user


def optional_user(token: Optional[str] = Depends(oauth2), db: Session = Depends(get_db)) -> Optional[User]:
    return current_user(token, db) if token else None


def admin_only(user: User = Depends(current_user)) -> User:
    if user.role != "admin":
        raise HTTPException(403, "Reikalinga administratoriaus rolė")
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
                "Hierarchija: Tema → Užduotis → Bandymas. Rolės: svečias, mokinys (student), administratorius (admin).",
)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


@app.on_event("startup")
def startup():
    Base.metadata.create_all(engine)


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
          summary="Prisijungti (gauti access ir refresh žetonus)", responses=R401)
def login(form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    u = db.scalar(select(User).where(User.username == form.username))
    if not u or not check_pw(form.password, u.password_hash):
        raise HTTPException(401, "Neteisingas vardas arba slaptažodis")
    return issue_pair(u, db)


@app.post("/auth/refresh", response_model=TokenOut, tags=["Auth"],
          summary="Atnaujinti žetonus (refresh rotacija)", responses=R401)
def refresh(body: RefreshIn, db: Session = Depends(get_db)):
    try:
        p = jwt.decode(body.refresh_token, JWT_SECRET, algorithms=[JWT_ALG])
    except jwt.PyJWTError:
        raise HTTPException(401, "Netinkamas arba pasibaigęs refresh žetonas")
    rt = db.get(RefreshToken, p.get("jti")) if p.get("type") == "refresh" else None
    if not rt or rt.revoked or rt.expires_at < now():
        raise HTTPException(401, "Refresh žetonas negalioja")
    rt.revoked = True  # kiekvienas refresh žetonas naudojamas tik vieną kartą
    return issue_pair(db.get(User, rt.user_id), db)


@app.post("/auth/logout", status_code=204, tags=["Auth"], summary="Atsijungti (anuliuoti refresh žetoną)")
def logout(body: RefreshIn, db: Session = Depends(get_db)):
    try:
        p = jwt.decode(body.refresh_token, JWT_SECRET, algorithms=[JWT_ALG])
        rt = db.get(RefreshToken, p.get("jti"))
        if rt:
            rt.revoked = True; db.commit()
    except jwt.PyJWTError:
        pass
    return Response(status_code=204)


# Users
@app.get("/users/me", response_model=UserOut, tags=["Users"], summary="Mano profilis", responses=R401)
def me(user: User = Depends(current_user)):
    return user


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
         summary="Visos temos užduotys (hierarchinis, viešas)", responses=R404)
def list_tasks(topic_id: int, skip: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=100),
               db: Session = Depends(get_db)):
    get_topic(db, topic_id)
    return db.scalars(select(Task).where(Task.topic_id == topic_id).order_by(Task.id).offset(skip).limit(limit)).all()


@app.post("/topics/{topic_id}/tasks", response_model=TaskAdminOut, status_code=201, tags=["Tasks"],
          summary="Sukurti užduotį temoje (admin)", responses={**R401, **R403, **R404})
def create_task(topic_id: int, body: TaskIn, response: Response, _: User = Depends(admin_only),
                db: Session = Depends(get_db)):
    get_topic(db, topic_id)
    t = Task(topic_id=topic_id, **body.model_dump()); db.add(t); db.commit(); db.refresh(t)
    response.headers["Location"] = f"/tasks/{t.id}"
    return t


@app.get("/tasks/{task_id}", response_model=TaskOut, tags=["Tasks"], summary="Viena užduotis (viešas)",
         responses=R404)
def read_task(task_id: int, db: Session = Depends(get_db)):
    return get_task(db, task_id)


@app.put("/tasks/{task_id}", response_model=TaskAdminOut, tags=["Tasks"], summary="Redaguoti užduotį (admin)",
         responses={**R401, **R403, **R404})
def update_task(task_id: int, body: TaskIn, _: User = Depends(admin_only), db: Session = Depends(get_db)):
    t = get_task(db, task_id)
    for k, v in body.model_dump().items():
        setattr(t, k, v)
    db.commit(); db.refresh(t)
    return t


@app.delete("/tasks/{task_id}", status_code=204, tags=["Tasks"], summary="Pašalinti užduotį (admin)",
            responses={**R401, **R403, **R404})
def delete_task(task_id: int, _: User = Depends(admin_only), db: Session = Depends(get_db)):
    db.delete(get_task(db, task_id)); db.commit()
    return Response(status_code=204)


# Attempts (11-15): bandymas - nekeičiamas įrašas; PUT tik adminui (rankinis įvertinimo pataisymas)
@app.get("/tasks/{task_id}/attempts", response_model=List[AttemptOut], tags=["Attempts"],
         summary="Užduoties bandymai (hierarchinis; mokinys - savo, admin - visų)",
         responses={**R401, **R404})
def list_attempts(task_id: int, skip: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=100),
                  user: User = Depends(current_user), db: Session = Depends(get_db)):
    get_task(db, task_id)
    q = select(Attempt).where(Attempt.task_id == task_id)
    if user.role != "admin":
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


@app.get("/attempts/{attempt_id}", response_model=AttemptOut, tags=["Attempts"], summary="Vienas bandymas",
         responses={**R401, **R403, **R404})
def read_attempt(attempt_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    a = get_attempt(db, attempt_id)
    if user.role != "admin" and a.user_id != user.id:
        raise HTTPException(403, "Tai ne jūsų bandymas")
    return a


@app.put("/attempts/{attempt_id}", response_model=AttemptOut, tags=["Attempts"],
         summary="Pataisyti bandymo įvertinimą (admin)", responses={**R401, **R403, **R404})
def update_attempt(attempt_id: int, body: AttemptReviewIn, _: User = Depends(admin_only),
                   db: Session = Depends(get_db)):
    a = get_attempt(db, attempt_id)
    a.is_correct, a.comment = body.is_correct, body.comment
    db.commit(); db.refresh(a)
    return a


@app.delete("/attempts/{attempt_id}", status_code=204, tags=["Attempts"],
            summary="Pašalinti bandymą (savininkas arba admin)", responses={**R401, **R403, **R404})
def delete_attempt(attempt_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    a = get_attempt(db, attempt_id)
    if user.role != "admin" and a.user_id != user.id:
        raise HTTPException(403, "Šalinti galima tik savo bandymą")
    db.delete(a); db.commit()
    return Response(status_code=204)
