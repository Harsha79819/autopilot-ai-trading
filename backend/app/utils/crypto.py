import base64
import hashlib
import hmac
import os
from cryptography.fernet import Fernet, InvalidToken
from backend.app.config import settings

_ENC_PREFIX = "enc::"
_PIN_PREFIX = "pbkdf2::"


def _get_fernet() -> Fernet:
    """Derive a deterministic 32-byte Fernet key from JWT_SECRET_KEY."""
    digest = hashlib.sha256(settings.JWT_SECRET_KEY.encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def encrypt_secret(plaintext: str) -> str:
    """Encrypt sensitive broker/token strings at rest using Fernet (AES-128-CBC + HMAC)."""
    cleaned = (plaintext or "").strip()
    if not cleaned:
        return ""
    if cleaned.startswith(_ENC_PREFIX):
        return cleaned
    token = _get_fernet().encrypt(cleaned.encode("utf-8")).decode("utf-8")
    return f"{_ENC_PREFIX}{token}"


def decrypt_secret(value: str) -> str:
    """Decrypt Fernet-encrypted secrets, with backwards compatibility for legacy plaintext."""
    raw = (value or "").strip()
    if not raw:
        return ""
    if not raw.startswith(_ENC_PREFIX):
        return raw
    try:
        token = raw[len(_ENC_PREFIX):].encode("utf-8")
        return _get_fernet().decrypt(token).decode("utf-8")
    except InvalidToken:
        return ""


def hash_pin(pin: str) -> str:
    """Hash a security PIN using salted PBKDF2-HMAC-SHA256."""
    cleaned = str(pin or "").strip()
    salt = os.urandom(16)
    dk = hashlib.pbkdf2_hmac("sha256", cleaned.encode("utf-8"), salt, 120_000)
    return f"{_PIN_PREFIX}{base64.b64encode(salt).decode()}${base64.b64encode(dk).decode()}"


def verify_pin(pin: str, stored: str) -> bool:
    """Verify a PIN against a PBKDF2 hash or legacy plaintext PIN in constant time."""
    cleaned = str(pin or "").strip()
    stored_val = str(stored or "").strip()
    if not cleaned or not stored_val:
        return False
    if stored_val.startswith(_PIN_PREFIX):
        try:
            body = stored_val[len(_PIN_PREFIX):]
            salt_b64, dk_b64 = body.split("$", 1)
            salt = base64.b64decode(salt_b64)
            expected_dk = base64.b64decode(dk_b64)
            actual_dk = hashlib.pbkdf2_hmac("sha256", cleaned.encode("utf-8"), salt, 120_000)
            return hmac.compare_digest(actual_dk, expected_dk)
        except Exception:
            return False
    return hmac.compare_digest(cleaned, stored_val)
