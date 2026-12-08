import json
import re
import unicodedata
from collections import Counter
from datetime import date
from functools import lru_cache
from pathlib import Path

from app.analytics.schemas import validate_month
from app.analytics.service import previous_month


MONTHS = (
    r"jan(?:uary|uar|vier|eiro)?|січ(?:ень|ня|ні)|январ\w*|enero|gennaio|stycze\w*",
    r"feb(?:ruary|ruar|braio|rero|reiro)?|février|лют(?:ий|ого|ому)|феврал\w*|lut(?:y|ego)",
    r"mar(?:ch|zo|ço)?|märz|mars|берез(?:ень|ня|ні)|март\w*|marzec|marca",
    r"apr(?:il|ile)?|avril|abril|квіт(?:ень|ня|ні)|апрел\w*|kwiecie\w*|kwietnia",
    r"may|mai|mayo|maggio|maio|трав(?:ень|ня|ні)|ма[йяе]|maj(?:a)?",
    r"jun(?:e|i|io|ho)?|juin|giugno|черв(?:ень|ня|ні)|июн\w*|czerwiec|czerwca",
    r"jul(?:y|i|io|ho)?|juillet|luglio|лип(?:ень|ня|ні)|июл\w*|lipiec|lipca",
    r"aug(?:ust|ustus)?|août|agosto|серп(?:ень|ня|ні)|август\w*|sierpie\w*|sierpnia",
    r"sep(?:t(?:ember|embre|iembre)?)?|setembro|верес(?:ень|ня|ні)|сентябр\w*|wrzesie\w*|września",
    r"oct(?:ober|obre|ubre)?|oktober|ottobre|outubro|жовт(?:ень|ня|ні)|октябр\w*|październik\w*",
    r"nov(?:ember|embre|iembre|embro)?|листопад\w*|ноябр\w*",
    r"dec(?:ember)?|décembre|dezember|diciembre|dicembre|dezembro|груд(?:ень|ня|ні)|декабр\w*|grudzie\w*|grudnia",
)
MONTH_NAMES = json.loads(
    Path(__file__).with_name("month_names.json").read_text(encoding="utf-8")
)
COMMON_NAMES = [set() for _ in range(12)]
for localized in MONTH_NAMES.values():
    for names, aliases in zip(COMMON_NAMES, localized, strict=True):
        names.update(aliases)
NAME_COUNTS = Counter(
    name for names in COMMON_NAMES for name in {item.casefold() for item in names}
)


@lru_cache(maxsize=64)
def month_patterns(language):
    language = (language or "").lower().replace("_", "-").split("-")[0]
    localized = MONTH_NAMES.get(language)
    patterns = []
    for index, pattern in enumerate(MONTHS):
        names = localized[index] if localized else [
            name for name in COMMON_NAMES[index] if NAME_COUNTS[name.casefold()] == 1
        ]
        aliases = "|".join(re.escape(name) for name in sorted(names, key=len, reverse=True))
        patterns.append(pattern + "|" + aliases)
    return tuple(patterns)


def resolve_periods(question, selected, today: date, model_month, model_base, intent, language=None):
    question = unicodedata.normalize("NFC", question)
    references = []
    modal_may = False
    for match in re.finditer(r"(?<!\d)(\d{4})-(\d{2})(?!\d)", question):
        references.append((match.start(), validate_month(match.group())))
    for match in re.finditer(r"(\d{4})\s*[年년]\s*(\d{1,2})\s*[月월]", question):
        references.append(
            (match.start(), validate_month(f"{match[1]}-{int(match[2]):02d}"))
        )
    for number, names in enumerate(month_patterns(language), 1):
        for match in re.finditer(rf"(?<!\w)(?:{names})(?!\w)", question, re.IGNORECASE):
            if match.group().casefold() == "may" and re.match(
                r"\s+(?:i|we|you|he|she|they|it|this|that|there)\b",
                question[match.end():], re.IGNORECASE,
            ):
                modal_may = True
                continue
            if match.end() < len(question) and unicodedata.category(question[match.end()]).startswith("M"):
                continue
            after = re.match(
                r"\s*[.,]?\s*(?:(?:of|in|im Jahr|de|del|roku)\s+|\d{1,2}(?:st|nd|rd|th)?\s*,\s*)?(\d{4})(?!\d)",
                question[match.end():], re.IGNORECASE,
            )
            before = re.search(r"(?<!\d)(\d{4})\s*$", question[:match.start()])
            if not after and not before and re.match(
                r"\s+(?:of|in|during|im|de|del|roku)\b[^.!?;]*\b\d{4}\b",
                question[match.end():], re.IGNORECASE,
            ):
                raise ValueError("Unverified year")
            year = int((after or before)[1]) if after or before else today.year
            references.append(
                (match.start(), validate_month(f"{year:04d}-{number:02d}"))
            )
    current = f"{today.year:04d}-{today.month:02d}" if selected == "all" else selected
    relative = (
        (r"this month|цей місяць|цього місяця|dies(?:en|em) monat|ce mois|este mes|questo mese|este mês|w tym miesiącu|этот месяц|этом месяце", current),
        (r"\b(?:last|previous|preceding|prior)(?: calendar)? month\b|(?:минул\w*|попередн\w*) місяц\w*|(?:letzten|vorigen|vorherigen) monat|mois (?:dernier|précédent)|mes (?:pasado|anterior)|mese (?:scorso|precedente)|mês (?:passado|anterior)|w (?:zeszłym|poprzednim) miesiącu|(?:прошл\w*|предыдущ\w*) месяц\w*", previous_month(current)),
        (r"all[- ]time|весь час|увесь час|gesamte\w* (?:zeitraum|saldo)|toute la période|todo el per[ií]odo|cały okres|вс[её] время|tutto il periodo", "all"),
    )
    for pattern, value in relative:
        for match in re.finditer(pattern, question, re.IGNORECASE):
            if value is not None:
                references.append((match.start(), value))
    periods = list(dict.fromkeys(value for _, value in sorted(references)))
    if len(periods) > (2 if intent == "comparison" else 1):
        raise ValueError("Ambiguous periods")
    if intent == "comparison" and "all" in periods:
        raise ValueError("Comparison requires calendar months")
    if not periods:
        if model_month not in (None, selected) and not (
            modal_may and model_month.endswith("-05")
        ):
            raise ValueError("Unverified period")
        base = previous_month(selected) if selected != "all" else None
        if intent == "comparison" and model_base not in (None, base):
            raise ValueError("Unverified comparison period")
        return selected, base
    if intent == "comparison" and len(periods) == 2:
        positions = [min(position for position, value in references if value == period) for period in periods]
        first, second = positions
        if re.search(
            r"compared (?:with|to)|relative to|\bfrom\s*$|порівняно (?:з|із)|відносно|по сравнению с|относительно|im vergleich (?:mit|zu)|gegenüber|par rapport à|en comparación con|respecto a|rispetto a|em comparação com|w porównaniu z",
            question[:first], re.IGNORECASE,
        ):
            periods.reverse()
        elif not re.search(
            r"\b(?:with|to|vs|versus|against|than|проти|ніж|відносно|з|із|с|чем|mit|zu|gegen|avec|con|com)\b",
            question[first:second], re.IGNORECASE,
        ):
            raise ValueError("Specify the target and comparison month")
        return periods[0], periods[1]
    target = periods[0]
    base = previous_month(target) if target != "all" else None
    if intent == "comparison" and model_base not in (None, base):
        raise ValueError("Unverified comparison period")
    return target, base
