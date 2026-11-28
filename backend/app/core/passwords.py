"""Password rules, shared by validation and the API docs.

The frontend checks the same rules for instant feedback, but this is the
check that counts: the API rejects any password that breaks them.
"""

# Python Modules
import re

MIN_LENGTH = 8
MAX_LENGTH = 128

# (rule, message) pairs, checked in order.
RULES: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\d"), "Password must contain at least one number"),
    (
        re.compile(r"[^A-Za-z0-9\s]"),
        "Password must contain at least one special character",
    ),
]


def password_problems(password: str) -> list[str]:
    """Every rule `password` breaks (empty when it's acceptable)."""
    problems = []
    if len(password) < MIN_LENGTH:
        problems.append(f"Password must be at least {MIN_LENGTH} characters")
    if len(password) > MAX_LENGTH:
        problems.append(f"Password must be at most {MAX_LENGTH} characters")
    problems.extend(message for rule, message in RULES if not rule.search(password))
    return problems
