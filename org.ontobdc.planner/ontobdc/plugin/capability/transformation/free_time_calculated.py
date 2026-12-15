import math
import re
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any, ClassVar, Dict, List, Tuple

from ontobdc.cli.domain.port.context import CliContextPort
from ontobdc.container.adapter.entity_listing import ContainerEntities
from ontobdc.shared.adapter.capability import TransformationCapability
from ontobdc.shared.adapter.parameter import RequiredParameter
from ontobdc.shared.domain.model.capability import CapabilityMetadata

Interval = Tuple[int, int]


class FreeTimeCalculatedCapability(TransformationCapability):
    """
    Calculates the time a person can be booked in the next days: the occurrences of the contexts that are on site or
    remote, less the stretches of the blocked contexts and the appointments. The time that
    has already passed today is not free.

    The days it looks at are the input ``days``: the capability has no number of days of its own.
    """

    METADATA = CapabilityMetadata(
        id=(
            "org.ontobdc.planner.plugin.capability.transformation.target."
            "free_time_calculated"
        ),
        version="1.0.0",
        name="Free Time Calculated",
        description="Calculate, day by day, the time free for appointments from the contexts and the appointments of the container.",
        author=["http://kb.elias.eng.br/nid/elias.ttl#Elias"],
        tags=["planner", "availability", "schedule"],
        supported_languages=["en", "pt-br"],
        input_schema={"properties": {"days": {"type": "integer", "required": True}}},
        output_schema={"properties": {"days": {"type": "array"}}},
        log_message={
            "info": {"en": "The free time was calculated."},
            "debug_entry": {"en": "Calculating the free time."},
        },
    )

    CONTAINER_KEY: ClassVar[str] = "container_path"
    DAYS_KEY: ClassVar[str] = "days"
    TYPE_BASE: ClassVar[str] = "http://datacenter.app.br/ontology/domain/planner/taxonomy/type.ttl#"
    APPOINTMENT: ClassVar[str] = TYPE_BASE + "Appointment"
    CONTEXT: ClassVar[str] = TYPE_BASE + "Context"
    RECURRENCES: ClassVar[Tuple[str, ...]] = ("none", "daily", "weekly", "monthly")
    AVAILABILITIES: ClassVar[Tuple[str, ...]] = ("on_site", "remote", "blocked")
    BLOCKED: ClassVar[str] = "blocked"
    MINUTES_PER_DAY: ClassVar[int] = 24 * 60
    TIME_OF_DAY: ClassVar[re.Pattern[str]] = re.compile(r"(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?")

    def label(self, lang: str = "en") -> str:
        return "Free time calculated" if lang == "en" else "Horário livre calculado"

    def description(self, lang: str = "en") -> str:
        return self.METADATA.description

    def execute(self, context: CliContextPort) -> Dict[str, Any]:
        container_path: Path = Path(RequiredParameter.of(context, self.CONTAINER_KEY)).expanduser().resolve()
        days: int = int(context.get_parameter_value(self.DAYS_KEY))
        if days < 1:
            raise ValueError(f"The input days must be at least 1, got {days}.")

        contexts: List[Dict[str, Any]] = self._entities(container_path, self.CONTEXT)
        appointments: List[Dict[str, Any]] = self._entities(container_path, self.APPOINTMENT)
        return {"days": self.free_time(contexts, appointments, datetime.now(), days)}

    @staticmethod
    def _entities(container_path: Path, entity_type: str) -> List[Dict[str, Any]]:
        """The entities of the type the container keeps, in every dataset that holds it."""
        found: List[Dict[str, Any]] = []
        dataset: Dict[str, Any]
        for dataset in ContainerEntities.of(container_path):
            if entity_type in dataset["entity_types"]:
                found.extend(dataset["entities"])

        return found

    @staticmethod
    def _values(entity: Dict[str, Any], name: str) -> List[str]:
        """The values of a field of the entity, or none when it has no such field."""
        field: Dict[str, Any]
        for field in entity["fields"]:
            if field["name"] == name:
                return [str(value) for value in field["values"]]

        return []

    @classmethod
    def _title(cls, entity: Dict[str, Any]) -> str:
        return str(entity["name"] or entity["global_id"])

    @classmethod
    def _required(cls, entity: Dict[str, Any], name: str) -> str:
        values: List[str] = cls._values(entity, name)
        value: str = values[0].strip() if values else ""
        if not value:
            raise ValueError(f"{cls._title(entity)} has no {name}.")

        return value

    @classmethod
    def _minutes(cls, entity: Dict[str, Any], name: str) -> int:
        """A time of day, ``HH:MM`` or ``HH:MM:SS``, in minutes from midnight."""
        text: str = cls._required(entity, name)
        match: re.Match[str] | None = cls.TIME_OF_DAY.fullmatch(text)
        if match is None:
            raise ValueError(f"{cls._title(entity)} has a {name} that is not a time of day: {text}.")

        minutes: int = int(match.group(1)) * 60 + int(match.group(2))
        if minutes > cls.MINUTES_PER_DAY:
            raise ValueError(f"{cls._title(entity)} has a {name} after the end of the day: {text}.")

        return minutes

    @classmethod
    def _date(cls, entity: Dict[str, Any], name: str) -> date:
        text: str = cls._required(entity, name)
        try:
            return date.fromisoformat(text[:10])
        except ValueError:
            raise ValueError(f"{cls._title(entity)} has a {name} that is not a date: {text}.")

    @staticmethod
    def _shifted(first: datetime, recurrence: str, count: int) -> datetime | None:
        """
        The start of the occurrence ``count`` periods after the first, or none when the period has no such moment (a monthly
        context that starts on the 31st has none in a month of 30 days).
        """
        if recurrence == "daily":
            return first + timedelta(days=count)
        if recurrence == "weekly":
            return first + timedelta(weeks=count)
        months: int = first.year * 12 + first.month - 1 + count
        try:
            return first.replace(year=months // 12, month=months % 12 + 1)
        except ValueError:
            return None

    @classmethod
    def _occurrences(cls, item: Dict[str, Any], begin: datetime, end: datetime) -> List[Tuple[datetime, datetime]]:
        """The occurrences of the context that overlap the stretch from ``begin`` to ``end``, each from its start to its end."""
        first: datetime = item["first_start"]
        length: timedelta = item["length"]
        recurrence: str = item["recurrence"]
        if recurrence == "none":
            return [(first, first + length)] if first < end and first + length > begin else []

        found: List[Tuple[datetime, datetime]] = []
        count: int = 0
        if recurrence != "monthly" and begin > first + length:
            # The periods before the stretch cannot overlap it: they are not walked through.
            period: int = 1 if recurrence == "daily" else 7
            count = max(0, ((begin - first - length).days // period))
        while True:
            start: datetime | None = cls._shifted(first, recurrence, count)
            count += 1
            if start is None:
                continue
            if start >= end:
                return found
            if start + length > begin:
                found.append((start, start + length))

    @classmethod
    def _moment(cls, appointment: Dict[str, Any], name: str) -> datetime:
        text: str = cls._required(appointment, name)
        try:
            moment: datetime = datetime.fromisoformat(text)
        except ValueError:
            raise ValueError(f"{cls._title(appointment)} has a {name} that is not a date and time: {text}.")

        return moment.astimezone().replace(tzinfo=None) if moment.tzinfo is not None else moment

    @staticmethod
    def _without(free: Interval, busy: List[Interval]) -> List[Interval]:
        """What is left of ``free`` when ``busy`` is taken out of it."""
        left: List[Interval] = [free]
        taken: Interval
        for taken in busy:
            remaining: List[Interval] = []
            part: Interval
            for part in left:
                if taken[1] <= part[0] or taken[0] >= part[1]:
                    remaining.append(part)
                    continue
                if taken[0] > part[0]:
                    remaining.append((part[0], taken[0]))
                if taken[1] < part[1]:
                    remaining.append((taken[1], part[1]))
            left = remaining

        return left

    @classmethod
    def free_time(
        cls,
        contexts: List[Dict[str, Any]],
        appointments: List[Dict[str, Any]],
        now: datetime,
        days: int,
    ) -> List[Dict[str, Any]]:
        """
        The free time of each of the ``days`` days from ``now``, the days with none left out. A slot is a stretch of the
        day in minutes from midnight, with the context the person is in during it.

        Raises:
            ValueError: a context says an availability or a recurrence that is not one of those there are, or an entity lacks
                what the calculation needs.
        """
        planned: List[Dict[str, Any]] = []
        context: Dict[str, Any]
        for context in contexts:
            availability: str = cls._required(context, "availability")
            if availability not in cls.AVAILABILITIES:
                raise ValueError(f"{cls._title(context)} has an availability that is not on_site, remote or blocked: {availability}.")
            recurrence: str = cls._required(context, "recurrence")
            if recurrence not in cls.RECURRENCES:
                raise ValueError(f"{cls._title(context)} has a recurrence that is not none, daily, weekly or monthly: {recurrence}.")
            start: int = cls._minutes(context, "start_time")
            end: int = cls._minutes(context, "end_time")
            first_start: datetime = datetime.combine(cls._date(context, "start_date"), datetime.min.time()) + timedelta(minutes=start)
            first_end: datetime = datetime.combine(cls._date(context, "end_date"), datetime.min.time()) + timedelta(minutes=end)
            if first_end <= first_start:
                raise ValueError(f"{cls._title(context)} ends before it starts.")
            planned.append({
                "context_id": str(context["global_id"]),
                "context": cls._title(context),
                "availability": availability,
                "blocked": availability == cls.BLOCKED,
                "first_start": first_start,
                "length": first_end - first_start,
                "recurrence": recurrence,
            })

        booked: List[Tuple[datetime, datetime]] = [
            (cls._moment(appointment, "starts_at"), cls._moment(appointment, "ends_at")) for appointment in appointments
        ]

        result: List[Dict[str, Any]] = []
        offset: int
        for offset in range(days):
            day: date = now.date() + timedelta(days=offset)
            day_start: datetime = datetime(day.year, day.month, day.day)
            passed: int = -(-int((now - day_start).total_seconds()) // 60) if offset == 0 else 0
            day_end: datetime = day_start + timedelta(days=1)
            # What each context takes of this day, in minutes from midnight: its occurrences cut at the edges of the day.
            here: List[Dict[str, Any]] = []
            item: Dict[str, Any]
            for item in planned:
                for taken in cls._occurrences(item, day_start, day_end):
                    here.append({
                        **item,
                        "start": math.floor((max(taken[0], day_start) - day_start).total_seconds() / 60),
                        "end": math.ceil((min(taken[1], day_end) - day_start).total_seconds() / 60),
                    })
            busy: List[Interval] = [(item["start"], item["end"]) for item in here if item["blocked"]]
            moment: Tuple[datetime, datetime]
            for moment in booked:
                begin: int = math.floor((moment[0] - day_start).total_seconds() / 60)
                finish: int = math.ceil((moment[1] - day_start).total_seconds() / 60)
                if finish > 0 and begin < cls.MINUTES_PER_DAY:
                    busy.append((begin, finish))
            slots: List[Dict[str, Any]] = []
            for item in here:
                if item["blocked"]:
                    continue
                part: Interval
                for part in cls._without((max(item["start"], passed), item["end"]), busy):
                    if part[1] > part[0]:
                        slots.append({"start": part[0], "end": part[1], "context_id": item["context_id"], "context": item["context"], "availability": item["availability"]})
            if slots:
                result.append({"date": day.isoformat(), "slots": sorted(slots, key=lambda slot: slot["start"])})

        return result
