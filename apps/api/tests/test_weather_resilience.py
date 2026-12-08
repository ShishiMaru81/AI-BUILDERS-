from datetime import datetime,timedelta,timezone
import httpx
import pytest
from app import services as s, weather_resilience as w

START=datetime(2026,12,8,15,tzinfo=timezone.utc)

@pytest.fixture(autouse=True)
def reset(monkeypatch):
    monkeypatch.setattr(w,'_cache',{})
    from collections import OrderedDict
    monkeypatch.setattr(w,'_cache',OrderedDict())
    monkeypatch.setattr(w,'_open_backoff',0)
    monkeypatch.setattr(w,'_met_backoff',0)
    monkeypatch.setattr(s,'current_utc',lambda:START)

def payload():
    return {'properties':{'meta':{'units':{'precipitation_amount':'mm','air_temperature':'celsius','relative_humidity':'%','wind_speed':'m/s'}},'timeseries':[
        {'time':(START+timedelta(hours=i)).isoformat(),'data':{'instant':{'details':{'air_temperature':24,'relative_humidity':70,'wind_speed':2}},'next_1_hours':{'details':{'precipitation_amount':1}} if i<48 else {},'next_6_hours':{'details':{'precipitation_amount':6}}}} for i in range(49)]}}

def test_met_correct_hour_and_units():
    r=w.parse_met(payload(),24,90,s.iso_now())
    assert len(r['hourly'])==48
    assert r['conditions']['wind_kmh']==7.2
    assert r['recent_rain']['last_24h_mm'] is None
    assert s.preparedness(r,48)['total_mm']==48

def test_rate_limit_fallback_cache_and_no_invented_72_hours(monkeypatch):
    calls=[]
    def fail(self,*args):
        calls.append('open')
        raise httpx.HTTPStatusError('429',request=httpx.Request('GET','https://api.open-meteo.com'),response=httpx.Response(429,headers={'Retry-After':'900'}))
    def get(url,**kwargs):
        calls.append('met')
        assert 'AgroSphereAI' in kwargs['headers']['User-Agent']
        return httpx.Response(200,json=payload(),request=httpx.Request('GET',url))
    monkeypatch.setattr(s.OpenMeteoProvider,'forecast',fail)
    monkeypatch.setattr(w.httpx,'get',get)
    assert w.forecast(24,90,48)['meta']['source_name']=='MET Norway'
    assert len(w.forecast(24,90,24)['hourly'])==48
    with pytest.raises(ValueError):w.forecast(24,90,72)
    assert calls==['open','met']
