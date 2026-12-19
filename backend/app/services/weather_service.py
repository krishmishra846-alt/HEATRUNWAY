from datetime import datetime, timezone
from typing import Optional
import httpx

from app.core.config import settings


async def fetch_weather(lat: float, lon: float) -> dict:
    """
    Open-Meteo weather adapter. Never blocks the core workflow if unavailable.
    Returns provider name, forecast_time, retrieved_at, units, stale flag, and temperature_c.
    """
    now = datetime.now(timezone.utc)
    params = {
        "latitude": lat,
        "longitude": lon,
        "current": "temperature_2m,wind_speed_10m",
        "timezone": "UTC",
    }
    try:
        async with httpx.AsyncClient(timeout=4.0) as client:
            resp = await client.get(settings.open_meteo_base_url, params=params)
            resp.raise_for_status()
            data = resp.json()
            current = data.get("current", {})
            temp_c: Optional[float] = current.get("temperature_2m")
            wind_kmh: Optional[float] = current.get("wind_speed_10m")
            forecast_time: Optional[str] = current.get("time")
            if temp_c is None:
                raise ValueError("Missing temperature_2m in Open-Meteo response")
            return {
                "available": True,
                "provider": "Open-Meteo",
                "outdoor_temp_c": float(temp_c),
                "wind_speed_kmh": float(wind_kmh) if wind_kmh is not None else None,
                "units": "°C",
                "forecast_time": forecast_time or now.isoformat(),
                "retrieved_at": now.isoformat(),
                "stale": False,
                "message": "Live forecast baseline retrieved.",
            }
    except Exception:
        return {
            "available": False,
            "provider": "Synthetic Demo Fallback (Weather Unavailable)",
            "outdoor_temp_c": -12.0,
            "wind_speed_kmh": 18.0,
            "units": "°C",
            "forecast_time": None,
            "retrieved_at": now.isoformat(),
            "stale": True,
            "message": "Weather unavailable — using -12.0 °C synthetic fallback or manual input.",
        }
