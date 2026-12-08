from datetime import datetime, timezone
from io import BytesIO
import httpx
from PIL import Image
import pytest
from fastapi import HTTPException
from app import soil_insights as s
from tests.test_platform import client, session

def test_soil_units_and_time(monkeypatch):
    now=datetime(2026,12,8,10,tzinfo=timezone.utc)
    def get(url,**kwargs):
        return httpx.Response(200,request=httpx.Request('GET',url),json={'hourly':{'time':['2026-12-08T09:00','2026-12-08T11:00'],
           s.MOISTURE[0]:[.24,.99],s.MOISTURE[1]:[.3,.3],s.TEMP:[22,40]},
           'hourly_units':{s.MOISTURE[0]:'m³/m³',s.MOISTURE[1]:'%',s.TEMP:'°C'}})
    monkeypatch.setattr(s.httpx,'get',get)
    result=s.modeled_conditions(23,90,now)
    assert result['values'][s.MOISTURE[0]]==24
    assert result['values'][s.MOISTURE[1]] is None
    assert result['values'][s.TEMP]==22

def test_wcs_scaling_and_nodata(monkeypatch):
    def get(url,**kwargs):
        assert kwargs['params']['COVERAGE']=='phh2o_0-5cm_mean'
        buffer=BytesIO()
        Image.new('I;16',(1,1),65).save(buffer,format='TIFF')
        return httpx.Response(200,request=httpx.Request('GET',url),content=buffer.getvalue())
    monkeypatch.setattr(s.httpx,'get',get)
    assert s.mapped_property(23,90,'phh2o')==6.5

def test_sources_fail_independently_and_consent(monkeypatch):
    monkeypatch.setattr(s,'modeled_conditions',lambda *_: (_ for _ in ()).throw(ValueError()))
    monkeypatch.setattr(s,'mapped_property',lambda lat,lon,name: 6.5 if name=='phh2o' else None)
    farm={'latitude':23,'longitude':90,'location_consent':True,'name':'Test'}
    result=s.outlook(farm)
    assert result['weather']['status']=='unavailable'
    assert result['soilgrids']['values']=={'phh2o':6.5,'soc':None,'nitrogen':None}
    with pytest.raises(HTTPException) as error:s.outlook({**farm,'location_consent':False})
    assert error.value.status_code==409

def test_soil_endpoint_enforces_plot_ownership(client,session,monkeypatch):
    monkeypatch.setattr(s,'outlook',lambda _: {'weather':{'status':'unavailable'}})
    path='/api/v1/farm-tools/plots/'+session['plot_id']+'/soil'
    assert client.get(path).status_code==200
    other=client.post('/api/v1/auth/demo',json={}).json()
    assert client.get(path,headers={'Authorization':'Bearer '+other['token']}).status_code==404
