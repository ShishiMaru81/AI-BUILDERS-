# Field Watch implementation plan

1. Add a Field Watch section to each crop plot. Reuse the farm map and accept a saved, private boundary only after the farmer enables monitoring. Validate coordinates and polygon geometry on the API. Keep history when the boundary changes, with a fresh comparison baseline.
2. Use Earth Search STAC and its public Sentinel-2 Level-2A imagery to get real red, near-infrared, classification and natural-color bands from one acquisition. Read only the field window from cloud-optimized GeoTIFFs. The worker uses shared storage and existing account ownership.
3. Align observations on a consistent 10 m grid. Mask clouds, shadows and invalid pixels. Require at least 70% coverage and nine usable interior pixels. Compare overlapping usable pixels within 21 days and treat a median NDVI drop of at least 0.10 as a provisional scouting signal. Suppress alerts during seedling establishment and harvest.
4. Run a separate worker for daily acquisition checks and seven-day reports. Use the existing notification center and link alerts directly to an observation. Keep dated imagery through cloudy weeks and distinguish provider failure from valid no-image results. Make repeated runs idempotent.
5. Verify the workflow with real Sentinel-2 imagery, automated checks for unreliable scenes and plot ownership, and a browser test for boundary editing and reports. Document worker setup and field validation limits.

Provider references [Earth Search](https://github.com/Element84/earth-search) and [Sentinel-2 Level-2A bands](https://documentation.dataspace.copernicus.eu/Data/SentinelMissions/Sentinel2.html).
