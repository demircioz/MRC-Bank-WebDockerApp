"""Modèles Pydantic (validation des données entrantes)"""

from pydantic import BaseModel
from typing import Optional


class UserRegister(BaseModel):
    email: str
    password: str
    firstname: str
    name: str
    username: str
    civilite: Optional[str] = None


class UserLogin(BaseModel):
    email: str
    password: str


class AccountCreate(BaseModel):
    user_id: int
    account_type: str
    description: Optional[str] = None


class TransferCreate(BaseModel):
    account_source_id: int
    beneficiary_id: Optional[int] = None   # virement externe (bénéficiaire)
    to_account_id: Optional[int] = None    # virement interne (compte propre)
    amount: float
    raison: Optional[str] = None


class BeneficiaryCreate(BaseModel):
    user_id: int
    name: str
    iban: str
    bic: Optional[str] = None
    relation: Optional[str] = None
