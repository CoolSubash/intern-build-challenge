"""Request bodies. Every write is validated here before it reaches the database."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

Plan = Literal["flip", "rental"]


class OverridesIn(BaseModel):
    """Set a field to a number to override the listing, or to null to go back to the listing value.
    Fields left out are unchanged."""

    model_config = ConfigDict(extra="forbid")

    arv_estimate: float | None = Field(None, gt=0, le=50_000_000)
    repair_estimate: float | None = Field(None, ge=0, le=10_000_000)
    rent_estimate_monthly: float | None = Field(None, gt=0, le=200_000)
    sqft: float | None = Field(None, gt=0, le=100_000)
    beds: float | None = Field(None, ge=0, le=50)
    baths: float | None = Field(None, ge=0, le=50)


class ShortlistIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    property_id: str = Field(..., min_length=1, max_length=32)
    note: str = Field("", max_length=2000)
    strategy: Plan | None = Field(None, description="The plan Maya is saving it for: the view she saved it from")


class ShortlistUpdateIn(BaseModel):
    """Change the note, the plan, or both. Fields left out are unchanged."""

    model_config = ConfigDict(extra="forbid")

    note: str | None = Field(None, max_length=2000)
    strategy: Plan | None = None

    @model_validator(mode="after")
    def at_least_one(self) -> "ShortlistUpdateIn":
        if self.note is None and self.strategy is None:
            raise ValueError("Send a note, a strategy, or both.")
        return self
