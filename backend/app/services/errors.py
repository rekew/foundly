"""Business rule errors raised by services.

`app.main` turns each one into a JSON response with the class's `status_code`.
The status names come from `fastapi.status`; see the "HTTP status codes"
section of the README for what each one means in this API.
"""

# FastAPI Modules
from fastapi import status


class DomainError(Exception):
    """Base class for business rule violations raised by services.

    400 Bad Request: the request is well-formed but breaks a business rule.
    """

    status_code = status.HTTP_400_BAD_REQUEST

    def __init__(self, detail: str) -> None:
        super().__init__(detail)
        self.detail = detail


class NotFoundError(DomainError):
    """404 Not Found: the resource doesn't exist, or the user may not see it."""

    status_code = status.HTTP_404_NOT_FOUND


class PermissionDeniedError(DomainError):
    """403 Forbidden: the user is signed in but may not do this."""

    status_code = status.HTTP_403_FORBIDDEN


class ConflictError(DomainError):
    """409 Conflict: the request clashes with the current state (e.g. a duplicate)."""

    status_code = status.HTTP_409_CONFLICT
