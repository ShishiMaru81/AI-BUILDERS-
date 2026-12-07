"""Plot irrigation outlook and measured daily FAO-56 calculations."""
from datetime import date, timedelta
from math import exp
from typing import Annotated, Literal

import httpx
from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator

from .services import OpenMeteoProvider, iso_now

ACRE_M2 = 4046.8564224
# FAO-56 Tables 12 and 22. For tomato, 0.80 is the midpoint of the 0.70–0.90 end range.
CROPS = {'tomato': (0.60, 1.15, 0.80, 0.40), 'potato': (0.50, 1.15, 0.75, 0.35)}
OUTLOOK_DAYS = 7
RAIN_CREDIT = 0.70  # Planning assumption only. No field infiltration or soil storage measurements.
Depth = Annotated[float, Field(ge=0, le=1000)]
Moisture = Annotated[float, Field(ge=0, le=75)]
Temperature = Annotated[float, Field(ge=-30, le=60)]
Percent = Annotated[float, Field(ge=0, le=100)]


class Input(BaseModel):
    model_config = ConfigDict(extra='forbid', allow_inf_nan=False)


class Weather(Input):
    source: Literal['open_meteo']


class Manual(Input):
    source: Literal['manual']
    et0_mm: Annotated[float, Field(ge=0, le=30)]


class Station(Input):
    source: Literal['station']
    t_min_c: Temperature
    t_max_c: Temperature
    rh_min_pct: Percent
    rh_max_pct: Percent
    wind_2m_m_s: Annotated[float, Field(ge=0, le=50)]
    pressure_kpa: Annotated[float, Field(ge=65, le=110)]
    net_radiation: Annotated[float, Field(ge=-15, le=45)]

    @model_validator(mode='after')
    def check_ranges(self):
        if self.t_min_c > self.t_max_c or self.rh_min_pct > self.rh_max_pct:
            raise ValueError('Minimum temperature and humidity cannot exceed their maximum values.')
        return self


class Replacement(Input):
    method: Literal['replacement']
    effective_rain_mm: Depth
    net_irrigation_mm: Depth


class Soil(Input):
    method: Literal['soil']
    root_depth_cm: Annotated[float, Field(gt=0, le=200)]
    field_capacity_pct: Moisture
    wilting_point_pct: Moisture
    current_moisture_pct: Moisture

    @model_validator(mode='after')
    def check_soil(self):
        if self.field_capacity_pct <= self.wilting_point_pct:
            raise ValueError('Field capacity must exceed the wilting point.')
        if self.current_moisture_pct < self.wilting_point_pct:
            raise ValueError('Moisture is below the entered wilting point. Check the readings before planning irrigation.')
        return self


class IrrigationInput(Input):
    stage: Literal['initial', 'development', 'mid', 'late']
    stage_progress_pct: Percent | None = None
    reference: Annotated[Weather | Manual | Station, Field(discriminator='source')]
    balance: Annotated[Replacement | Soil, Field(discriminator='method')]
    efficiency_pct: Annotated[float, Field(ge=10, le=100)]
    flow_l_min: Annotated[float, Field(gt=0, le=100000)] | None = None

    @model_validator(mode='after')
    def check_progress(self):
        if self.stage in ('development', 'late') and self.stage_progress_pct is None:
            raise ValueError('Enter the percentage of the growth stage already completed.')
        return self


def saturation_vapour_pressure(temp: float) -> float:
    return 0.6108 * exp(17.27 * temp / (temp + 237.3))


def penman_monteith(station: Station) -> float:
    """FAO-56 Eq. 6 for daily observations. Daily soil heat flux is set to zero."""
    mean = (station.t_min_c + station.t_max_c) / 2
    e_min = saturation_vapour_pressure(station.t_min_c)
    e_max = saturation_vapour_pressure(station.t_max_c)
    e_s = (e_min + e_max) / 2
    e_a = (e_min * station.rh_max_pct + e_max * station.rh_min_pct) / 200
    slope = 4098 * saturation_vapour_pressure(mean) / (mean + 237.3) ** 2
    gamma = 0.000665 * station.pressure_kpa
    wind = station.wind_2m_m_s
    radiation = 0.408 * slope * station.net_radiation
    wind_term = gamma * (900 / (mean + 273)) * wind * (e_s - e_a)
    return max(0, (radiation + wind_term) / (slope + gamma * (1 + 0.34 * wind)))


def outlook(plot: dict, farm: dict, today: date) -> dict:
    crop, stage = plot.get('crop'), plot.get('stage')
    if crop not in CROPS:
        raise HTTPException(422, 'The irrigation planner currently supports potato and tomato plots.')
    initial, mid, end, _ = CROPS[crop]
    coefficients = {
        'Seedling': initial, 'Vegetative': (initial + mid) / 2,
        'Flowering': mid, 'Fruiting': mid, 'Harvest': end,
    }
    if stage not in coefficients:
        raise HTTPException(422, 'Save the current crop stage to estimate water use.')
    lat, lon = farm.get('latitude'), farm.get('longitude')
    if not farm.get('location_consent') or lat is None or lon is None:
        raise HTTPException(409, 'Save the farm location to get an irrigation outlook.')
    try:
        forecast, recent_rain = OpenMeteoProvider().irrigation_weather(lat, lon, today, OUTLOOK_DAYS)
    except (httpx.HTTPError, KeyError, ValueError, TypeError, IndexError, AttributeError) as exc:
        raise HTTPException(503, 'The weather forecast is currently unavailable.') from exc

    kc = coefficients[stage]
    area_acres = float(plot['area_acres'])
    area_m2 = area_acres * ACRE_M2
    days = []
    for day, et0, rain in forecast:
        etc = et0 * kc
        # The recent model interval can overlap today's daily total, so count only the larger value.
        rain_for_balance = max(rain, recent_rain) if day == today and recent_rain is not None else rain
        rain_used = min(etc, rain_for_balance * RAIN_CREDIT)
        net = etc - rain_used
        days.append({
            'date': day, 'et0_mm': et0, 'etc_mm': round(etc, 3),
            'rain_mm': rain, 'rain_used_mm': round(rain_used, 3),
            'rain_credit_liters': round(rain_used * area_m2, 2),
            'net_mm': round(net, 3), 'net_liters': round(net * area_m2, 2),
        })
    return {
        'area_acres': area_acres, 'stage': stage, 'kc': round(kc, 4),
        'location': farm.get('location_name') or farm.get('district') or farm.get('name'),
        'source': 'open_meteo', 'rain_credit_pct': int(RAIN_CREDIT * 100),
        'recent_rain_mm': recent_rain, 'checked_at': iso_now(),
        'total_net_liters': round(sum(day['net_liters'] for day in days), 2),
        'days': days,
    }


def calculate(plot: dict, farm: dict, body: IrrigationInput, today: date) -> dict:
    crop = plot.get('crop')
    if crop not in CROPS:
        raise HTTPException(422, 'The irrigation planner currently supports potato and tomato plots.')
    start, mid, end, base_p = CROPS[crop]
    progress = (body.stage_progress_pct or 0) / 100
    kc = {
        'initial': start, 'development': start + (mid - start) * progress,
        'mid': mid, 'late': mid + (end - mid) * progress,
    }[body.stage]
    area = float(plot['area_acres'])
    reference_date = today if isinstance(body.balance, Soil) else today - timedelta(days=1)
    source = body.reference
    modeled_rain_mm = None
    if isinstance(source, Weather):
        lat, lon = farm.get('latitude'), farm.get('longitude')
        if not farm.get('location_consent') or lat is None or lon is None:
            raise HTTPException(422, 'Save the farm location for weather estimates, or enter ET₀ manually.')
        try:
            et0, modeled_rain_mm = OpenMeteoProvider().daily_et0(lat, lon, reference_date)
        except (httpx.HTTPError, KeyError, ValueError, TypeError, IndexError) as exc:
            raise HTTPException(503, 'Weather ET₀ for this date is unavailable. Retry or enter a known daily ET₀.') from exc
    elif isinstance(source, Station):
        et0 = penman_monteith(source)
    else:
        et0 = source.et0_mm

    etc = kc * et0
    inputs = body.balance
    if isinstance(inputs, Replacement):
        net = max(0, etc - inputs.effective_rain_mm - inputs.net_irrigation_mm)
        balance = {'method': 'replacement', 'effective_rain_mm': inputs.effective_rain_mm,
                   'net_irrigation_mm': inputs.net_irrigation_mm}
        decision = 'replacement' if net > 0 else 'covered'
    else:
        # Ten mm per cm of soil times the volumetric water fraction.
        root_factor = inputs.root_depth_cm / 10
        taw = (inputs.field_capacity_pct - inputs.wilting_point_pct) * root_factor
        depletion = max(0, (inputs.field_capacity_pct - inputs.current_moisture_pct) * root_factor)
        p = min(0.8, max(0.1, base_p + 0.04 * (5 - etc)))
        raw = p * taw
        net = depletion if depletion >= raw else 0
        balance = {'method': 'soil', 'taw_mm': round(taw, 3), 'raw_mm': round(raw, 3),
                   'depletion_mm': round(depletion, 3), 'adjusted_fraction': round(p, 4)}
        decision = 'refill' if net > 0 else 'recheck'

    gross = net / (body.efficiency_pct / 100)
    liters = gross * area * ACRE_M2
    return {
        'crop': crop, 'area_acres': area, 'stage': body.stage,
        'reference_date': reference_date, 'source': source.source, 'modeled_rain_mm': modeled_rain_mm,
        'kc': round(kc, 4), 'et0_mm': round(et0, 3), 'etc_mm': round(etc, 3),
        'balance': balance, 'decision': decision,
        'net_mm': round(net, 3), 'gross_mm': round(gross, 3),
        'efficiency_pct': body.efficiency_pct, 'volume_l': round(liters, 2),
        'pump_minutes': round(liters / body.flow_l_min, 1) if body.flow_l_min else None,
    }
