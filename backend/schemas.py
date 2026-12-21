import re
from datetime import datetime
from typing import Literal, Self

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_validator, model_validator

Role = Literal["attendee", "organizer"]
Category = Literal["Workshops", "Culture", "Sports", "Career", "Community"]


class Credentials(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        value = value.strip().lower()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
            raise ValueError("Enter a valid email address.")
        return value


class Signup(Credentials):
    name: str = Field(min_length=2, max_length=80)
    role: Role

    @field_validator("name", mode="before")
    @classmethod
    def strip_name(cls, value):
        return value.strip() if isinstance(value, str) else value


class UserView(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    role: Role


class EventInput(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    title: str = Field(min_length=4, max_length=100)
    description: str = Field(min_length=12, max_length=4000)
    category: Category
    venue: str = Field(min_length=2, max_length=120)
    starts_at: AwareDatetime
    ends_at: AwareDatetime
    capacity: int = Field(ge=1, le=1000)

    @model_validator(mode="after")
    def validate_schedule(self) -> Self:
        if self.ends_at <= self.starts_at:
            raise ValueError("End time must be after the start time.")
        return self


class EventView(EventInput):
    id: int
    status: Literal["draft", "published", "canceled"]
    organizer_name: str
    confirmed_count: int
    waitlist_count: int
    seats_left: int


class RegistrationView(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    status: Literal["confirmed", "waitlisted", "canceled", "checked_in"]
    joined_at: datetime
    checked_in_at: datetime | None
    queue_position: int | None = None


class MyRegistration(RegistrationView):
    event: EventView


class RosterEntry(RegistrationView):
    attendee_name: str
    attendee_email: str
