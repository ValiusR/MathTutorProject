"""Papildo FastAPI sugeneruotą OpenAPI specifikaciją pavyzdžiais ir įrašo api-spec.yaml.

Naudojimas:
    python scripts/build_api_spec.py
"""

import copy
import json
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "openapi.json"
TARGET = ROOT / "api-spec.yaml"

USER = {
    "id": 2,
    "username": "jonas",
    "role": "student",
    "created_at": "2026-12-06T12:00:00",
    "_links": {
        "self": {"href": "/users/2"},
        "dashboard": {"href": "/users/me/dashboard"},
    },
}

TOKENS = {
    "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "refresh_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "token_type": "bearer",
}

TOPIC = {
    "id": 1,
    "title": "Trupmenos",
    "description": "Veiksmai su paprastosiomis ir dešimtainėmis trupmenomis",
    "_links": {
        "self": {"href": "/topics/1"},
        "tasks": {"href": "/topics/1/tasks"},
    },
}

TASK = {
    "id": 3,
    "topic_id": 1,
    "question": "Apskaičiuokite 2/3 : 4/9",
    "difficulty": 2,
    "_links": {
        "self": {"href": "/tasks/3"},
        "topic": {"href": "/topics/1"},
        "attempts": {"href": "/topics/1/tasks/3/attempts"},
    },
}

TASK_ADMIN = dict(TASK)
TASK_ADMIN["correct_answer"] = "1.5"
TASK_ADMIN["_links"] = copy.deepcopy(TASK["_links"])

ATTEMPT = {
    "id": 10,
    "task_id": 3,
    "user_id": 2,
    "answer": "1.5",
    "is_correct": True,
    "comment": None,
    "student_note": None,
    "created_at": "2026-12-06T19:00:00",
    "_links": {
        "self": {"href": "/attempts/10"},
        "task": {"href": "/tasks/3"},
    },
}

ATTEMPT_REVIEWED = copy.deepcopy(ATTEMPT)
ATTEMPT_REVIEWED["comment"] = "Teisingai, atsakymas suapvalintas."
ATTEMPT_REVIEWED["student_note"] = "Prisimink bendrą vardiklį."

DASHBOARD = {
    "user": copy.deepcopy(USER),
    "attempts_total": 4,
    "correct_total": 3,
    "accuracy": 0.75,
    "topics": [
        {
            "topic": copy.deepcopy(TOPIC),
            "tasks_count": 3,
            "attempts_count": 2,
            "correct_count": 2,
        },
        {
            "topic": {
                "id": 2,
                "title": "Tiesinės lygtys",
                "description": "Lygčių su vienu nežinomuoju sprendimas",
                "_links": {
                    "self": {"href": "/topics/2"},
                    "tasks": {"href": "/topics/2/tasks"},
                },
            },
            "tasks_count": 3,
            "attempts_count": 1,
            "correct_count": 1,
        },
    ],
}

TOPIC_LIST = [
    copy.deepcopy(TOPIC),
    {
        "id": 2,
        "title": "Tiesinės lygtys",
        "description": "Lygčių su vienu nežinomuoju sprendimas",
        "_links": {
            "self": {"href": "/topics/2"},
            "tasks": {"href": "/topics/2/tasks"},
        },
    },
]

TASK_LIST = [
    copy.deepcopy(TASK),
    {
        "id": 4,
        "topic_id": 1,
        "question": "Apskaičiuokite 1/2 + 1/3",
        "difficulty": 1,
        "_links": {
            "self": {"href": "/tasks/4"},
            "topic": {"href": "/topics/1"},
            "attempts": {"href": "/topics/1/tasks/4/attempts"},
        },
    },
]

ATTEMPT_LIST = [copy.deepcopy(ATTEMPT)]

USER_LIST = [
    copy.deepcopy(USER),
    {
        "id": 1,
        "username": "admin",
        "role": "admin",
        "created_at": "2026-12-06T11:00:00",
        "_links": {
            "self": {"href": "/users/1"},
            "dashboard": {"href": "/users/me/dashboard"},
        },
    },
]

TEACHER = copy.deepcopy(USER)
TEACHER["id"] = 3
TEACHER["username"] = "mokytojas"
TEACHER["role"] = "teacher"
TEACHER["_links"] = {"self": {"href": "/users/3"}, "dashboard": {"href": "/users/me/dashboard"}}

REQUESTS = {
    "register": {"username": "naujas", "password": "slaptazodis123"},
    "login": {"username": "jonas", "password": "jonas123"},
    "refresh": {"refresh_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."},
    "logout": {"refresh_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."},
    "changeRole": {"role": "teacher"},
    "createTopic": {
        "title": "Logaritmai",
        "description": "Logaritmų savybės ir uždaviniai",
    },
    "updateTopic": {
        "title": "Logaritmai",
        "description": "Atnaujintas temos aprašymas",
    },
    "createTask": {
        "question": "Apskaičiuokite log₂ 8",
        "correct_answer": "3",
        "difficulty": 2,
    },
    "updateTask": {
        "question": "Apskaičiuokite log₂ 16",
        "correct_answer": "4",
        "difficulty": 1,
    },
    "createNestedAttempt": {"answer": "1.5"},
    "createAttempt": {"answer": "1.5"},
    "updateAttempt": {
        "is_correct": True,
        "comment": "Teisingai, atsakymas suapvalintas.",
    },
    "editAttemptNote": {"student_note": "Prisimink bendrą vardiklį."},
}

SUCCESS = {
    "register": USER,
    "login": TOKENS,
    "refresh": TOKENS,
    "logout": None,
    "me": USER,
    "dashboard": DASHBOARD,
    "readUser": USER,
    "deleteUser": None,
    "listUsers": USER_LIST,
    "changeRole": TEACHER,
    "listTopics": TOPIC_LIST,
    "createTopic": TOPIC,
    "readTopic": TOPIC,
    "updateTopic": TOPIC,
    "deleteTopic": None,
    "listTasks": TASK_LIST,
    "createTask": TASK_ADMIN,
    "readTask": TASK,
    "updateTask": TASK_ADMIN,
    "deleteTask": None,
    "readTaskAnswer": {"correct_answer": "1.5"},
    "listNestedAttempts": ATTEMPT_LIST,
    "createNestedAttempt": ATTEMPT,
    "listAttempts": ATTEMPT_LIST,
    "createAttempt": ATTEMPT,
    "readAttempt": ATTEMPT,
    "updateAttempt": ATTEMPT_REVIEWED,
    "editAttemptNote": ATTEMPT_REVIEWED,
    "deleteAttempt": None,
}

LOCATION = {
    "createTopic": "/topics/7",
    "createTask": "/tasks/15",
    "createNestedAttempt": "/attempts/10",
    "createAttempt": "/attempts/10",
}

ERROR_DETAILS = {
    "login": {401: "Neteisingas vardas arba slaptažodis", 429: "Per daug nesėkmingų bandymų. Pabandykite po 15 min."},
    "refresh": {401: "Refresh žetonas negalioja"},
    "changeRole": {400: "Negalima keisti savo pačio rolės", 404: "Naudotojas nerastas"},
    "deleteUser": {400: "Negalima pašalinti savęs", 404: "Naudotojas nerastas"},
    "readUser": {404: "Naudotojas nerastas"},
    "readTopic": {404: "Tema nerasta"},
    "updateTopic": {404: "Tema nerasta", 409: "Tema tokiu pavadinimu jau egzistuoja"},
    "deleteTopic": {404: "Tema nerasta"},
    "createTopic": {409: "Tema tokiu pavadinimu jau egzistuoja"},
    "listTasks": {404: "Tema nerasta"},
    "createTask": {404: "Tema nerasta"},
    "readTask": {404: "Užduotis nerasta"},
    "updateTask": {404: "Užduotis nerasta"},
    "deleteTask": {404: "Užduotis nerasta"},
    "readTaskAnswer": {404: "Užduotis nerasta"},
    "listNestedAttempts": {404: "Užduotis nepriklauso nurodytai temai"},
    "createNestedAttempt": {404: "Užduotis nepriklauso nurodytai temai"},
    "listAttempts": {404: "Užduotis nerasta"},
    "createAttempt": {404: "Užduotis nerasta"},
    "readAttempt": {403: "Tai ne jūsų bandymas", 404: "Bandymas nerastas"},
    "updateAttempt": {404: "Bandymas nerastas"},
    "editAttemptNote": {404: "Bandymas nerastas"},
    "deleteAttempt": {404: "Bandymas nerastas"},
}

DEFAULT_ERRORS = {
    400: "Netinkama užklausa.",
    401: "Reikalingas prisijungimas.",
    403: "Nepakanka teisių šiam veiksmui.",
    404: "Resursas nerastas.",
    409: "Konfliktas: toks įrašas jau egzistuoja.",
    429: "Per daug bandymų. Bandykite vėliau.",
}

VALIDATION_EXAMPLE = {
    "detail": [
        {
            "type": "string_too_short",
            "loc": ["body", "title"],
            "msg": "String should have at least 1 character",
            "input": "",
        }
    ]
}


def add_examples(media_type, key, summary, value):
    media_type.setdefault("examples", {})[key] = {
        "summary": summary,
        "value": copy.deepcopy(value),
    }


def main():
    spec = json.loads(SOURCE.read_text(encoding="utf-8"))
    spec["servers"] = [
        {"url": "http://localhost:8000", "description": "Lokalus kūrimo serveris"},
    ]

    for path, operations in spec["paths"].items():
        for method, operation in operations.items():
            operation_id = operation.get("operationId")

            if operation_id in REQUESTS:
                content = operation["requestBody"]["content"]
                for media_type in content.values():
                    add_examples(media_type, "request", "Užklausos pavyzdys", REQUESTS[operation_id])

            for code, response in operation.get("responses", {}).items():
                if code.startswith("2"):
                    if operation_id in LOCATION:
                        response.setdefault("headers", {})["Location"] = {
                            "description": "Sukurto resurso URL",
                            "schema": {"type": "string"},
                            "example": LOCATION[operation_id],
                        }

                    if SUCCESS.get(operation_id) is not None and "content" in response:
                        for media_type in response["content"].values():
                            add_examples(media_type, "success", "Sėkmingas atsakymas", SUCCESS[operation_id])
                    elif code == "204":
                        response["description"] = "Sėkmingai atlikta, turinio nėra"
                    continue

                if code == "422":
                    value = VALIDATION_EXAMPLE
                    summary = "Validacijos klaida"
                else:
                    detail = ERROR_DETAILS.get(operation_id, {}).get(int(code), DEFAULT_ERRORS.get(int(code), "Klaida"))
                    value = {"detail": detail}
                    summary = "Klaida"

                if "content" not in response:
                    response["content"] = {
                        "application/json": {
                            "schema": {
                                "$ref": "#/components/schemas/HTTPValidationError"
                            } if code == "422" else {
                                "type": "object",
                                "additionalProperties": True,
                            }
                        }
                    }

                for media_type in response.get("content", {}).values():
                    add_examples(media_type, "error", summary, value)

                if code == "429":
                    response.setdefault("headers", {})["Retry-After"] = {
                        "description": "Sekundės iki kito bandymo",
                        "schema": {"type": "integer"},
                        "example": 900,
                    }

    TARGET.write_text(
        yaml.safe_dump(spec, allow_unicode=True, sort_keys=False),
        encoding="utf-8",
    )

    examples = 0
    for operations in spec["paths"].values():
        for operation in operations.values():
            for response in operation.get("responses", {}).values():
                examples += len(response.get("content", {}).get("application/json", {}).get("examples", {}))
            for media in operation.get("requestBody", {}).get("content", {}).values():
                examples += len(media.get("examples", {}))

    print(f"api-spec.yaml: {len(spec['paths'])} keliai, {examples} pavyzdžiai")


if __name__ == "__main__":
    main()
