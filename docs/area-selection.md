# Selecting a farm area

Open **Farms and plots** and expand **Set farm location** or **Edit farm location** on the relevant farm. The area picker supports:

1. Search a town, district or village. Results are global; adding a country, such as `Sylhet, Bangladesh`, helps disambiguate names.
2. Select a search result, click a point on the map, or drag the green pin.
3. Alternatively enter latitude/longitude and press **Use coordinates**. Zero coordinates are valid.
4. Tick consent and press **Save area & use live weather**. This updates the existing farm and applies the point to the dashboard weather for its plots.

When a plot is added, AgroSphere selects it and opens **Weather for your plot** on Home. With a saved location, the card shows temperature, humidity, wind, estimated rainfall over the past 24 hours and seven days, and the rain outlook. Open **Hourly rain and preparedness** for the forecast chart, flood bulletin link and waterlogging setting. Demo farms without a location show labeled sample weather. Other farms without a location prompt for setup.

The same selector is available when creating farms under **Farms & plots**. A district-only farm can still be created without precise coordinates by clearing the point and entering its district/area name.

Named-place lookup uses Open-Meteo Geocoding / GeoNames through the authenticated `/api/v1/locations/search` proxy. Lookup failures return an unavailable message; the coordinate controls remain usable. The map uses OpenStreetMap tiles and requires WebGL; search and coordinates remain available if the map cannot render.

Saving uses the owner-checked `/api/v1/farms/{id}/location` endpoint and requires explicit location consent. Old cached forecast records are removed for that farm's plots. The dashboard cache keys weather by plot and coordinates. A failed live request shows an unavailable state with a retry button. Open-Meteo estimates past precipitation from model output, and the totals require complete hourly coverage.

See https://open-meteo.com/en/docs/geocoding-api for the source API contract and https://www.geonames.org/ for the underlying place-name dataset attribution.
