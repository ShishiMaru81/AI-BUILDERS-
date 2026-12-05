"""Account-owner access to editable profile details and private photos."""
import json
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field, SecretStr, field_validator
from sqlalchemy.orm import Session

from .db import SignupIdentity, User, get_db
from .identity import require_user
from .market_service import transaction
from .otp_auth import ProfilePhoto, identity_cipher, normalize_national_id, open_identity, passport_photo

router = APIRouter(prefix='/api/v1/me/profile', tags=['profile'])
CurrentUser = Annotated[User, Depends(require_user)]
Db = Annotated[Session, Depends(get_db)]


class ProfileEdit(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True, hide_input_in_errors=True)
    name: str = Field(min_length=1, max_length=120)
    age: int | None = Field(default=None, ge=1, le=120)
    gender: Literal['male', 'female', 'skip'] | None = None
    address: str | None = Field(default=None, max_length=500)
    national_id: SecretStr | None = None
    photo_base64: ProfilePhoto | None = None

    @field_validator('address')
    @classmethod
    def address_length(cls, value):
        if value and len(value) < 5:
            raise ValueError('Enter at least 5 characters for the address')
        return value

    @field_validator('national_id')
    @classmethod
    def format_nid(cls, value):
        return normalize_national_id(value) if value is not None else None


def _details(identity):
    return json.loads(open_identity(identity.encrypted_details)) if identity else {}


def _view(user, identity, details):
    return {
        'id': user.id, 'name': user.name, 'age': user.age, 'gender': identity.gender if identity else None,
        'address': details.get('address', details.get('permanent_address') or details.get('present_address') or ''),
        'has_national_id': bool(details.get('national_id')),
        'has_signup_photo': bool(identity and identity.encrypted_photo),
    }


@router.get('')
def account_profile(user: CurrentUser, db: Db, response: Response):
    identity = db.get(SignupIdentity, user.id)
    response.headers['Cache-Control'] = 'private, no-store'
    return _view(user, identity, _details(identity))


@router.patch('')
def edit_profile(body: ProfileEdit, user: CurrentUser, response: Response, auth_db: Db):
    fields = body.model_fields_set
    photo = passport_photo(body.photo_base64) if body.photo_base64 else b''
    user_id = user.id
    # Frontend session lookup uses a separate read session. Release it before the serialized write.
    auth_db.rollback()
    with transaction() as db:
        account = db.get(User, user_id)
        if account is None or not account.is_active:
            raise HTTPException(401, 'Session is no longer active')
        if account.role not in {'farmer', 'customer'}:
            raise HTTPException(403, 'This operation is not allowed for your role')
        account.name = body.name
        if 'age' in fields:
            account.age = body.age

        identity = db.get(SignupIdentity, account.id)
        details = _details(identity)
        if fields.intersection({'gender', 'address', 'national_id', 'photo_base64'}):
            cipher = identity_cipher()
            if identity is None:
                identity = SignupIdentity(user_id=account.id, gender='skip', contact_verified=False,
                                          encrypted_details=cipher.encrypt(b'{}'), encrypted_photo=b'')
                db.add(identity)
            if body.gender is not None:
                identity.gender = body.gender
            if 'address' in fields:
                details['address'] = body.address or ''
            if body.national_id is not None:
                details['national_id'] = body.national_id.get_secret_value()
            if fields.intersection({'address', 'national_id'}):
                identity.encrypted_details = cipher.encrypt(json.dumps(details).encode('utf-8'))
            if 'photo_base64' in fields:
                identity.encrypted_photo = cipher.encrypt(photo) if photo else b''
        state = _view(account, identity, details)
    response.headers['Cache-Control'] = 'private, no-store'
    return state
