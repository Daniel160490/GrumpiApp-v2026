import base64
import hashlib

from cryptography.fernet import Fernet, InvalidToken
from flask import current_app


def _fernet():
    key = base64.urlsafe_b64encode(
        hashlib.sha256(
            current_app.config['SECRET_KEY'].encode('utf-8')
        ).digest()
    )
    return Fernet(key)


def encrypt_pin(pin):
    return _fernet().encrypt(pin.encode('utf-8')).decode('ascii')


def decrypt_pin(encrypted_pin):
    if not encrypted_pin:
        return None
    try:
        return _fernet().decrypt(encrypted_pin.encode('ascii')).decode('utf-8')
    except (InvalidToken, UnicodeDecodeError, ValueError):
        return None
