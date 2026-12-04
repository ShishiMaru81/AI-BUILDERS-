"""Live, same-acquisition Sentinel-2 field observations via Earth Search."""
import base64
from datetime import timedelta
import io
import math
import os
from urllib.parse import urlsplit
import zlib

import httpx
import numpy as np
from PIL import Image
import rasterio as rio
from rasterio.features import geometry_mask
from rasterio.transform import from_origin
from rasterio.warp import Resampling, transform
from rasterio.vrt import WarpedVRT
from shapely.geometry import Polygon, mapping

from .services import parse_iso_utc

CATALOG = 'https://earth-search.aws.element84.com/v1/search'
COLLECTION = 'sentinel-2-c1-l2a'
ASSET_HOSTS = {'sentinel-cogs.s3.us-west-2.amazonaws.com', 'e84-earth-search-sentinel-data.s3.us-west-2.amazonaws.com'}
MIN_PIXELS = max(4, int(os.getenv('FIELD_WATCH_MIN_PIXELS', '9')))
MIN_COVERAGE = max(0.50, min(1.0, float(os.getenv('FIELD_WATCH_MIN_COVERAGE', '0.70'))))
ALERT_DROP = max(0.02, min(1.0, float(os.getenv('FIELD_WATCH_NDVI_DROP', '0.10'))))
PIXEL = 10
MISSING = -32768


class SourceError(Exception):
    """Satellite catalog or asset request could not be completed."""


def catalog(vertices, start, end):
    lons, lats = zip(*vertices)
    params = {
        'collections': COLLECTION, 'bbox': ','.join(map(str, (min(lons), min(lats), max(lons), max(lats)))),
        'datetime': f'{start.isoformat()}/{end.isoformat()}', 'limit': 30, 'sortby': '-properties.datetime',
    }
    last_error = None
    for _ in range(2):
        try:
            response = httpx.get(CATALOG, params=params, timeout=10)
            response.raise_for_status()
            scenes = response.json()['features']
            if not isinstance(scenes, list):
                raise ValueError('Invalid catalog response')
            entries = []
            for scene in scenes:
                stamp = parse_iso_utc(scene['properties']['datetime'])
                if stamp is not None and start <= stamp <= end:
                    entries.append((stamp, scene))
            return sorted(entries, key=lambda entry: entry[0], reverse=True)
        except (httpx.HTTPError, KeyError, ValueError, TypeError, AttributeError) as exc:
            last_error = exc
    raise SourceError('Satellite catalog unavailable') from last_error


def analysis_grid(vertices):
    lons, lats = zip(*vertices)
    zone = int((sum(lons) / len(lons) + 180) / 6) + 1
    crs = f'EPSG:{32600 + zone}'
    xs, ys = transform('EPSG:4326', crs, lons, lats)
    polygon = Polygon(zip(xs, ys)).buffer(-PIXEL / 2)
    left = math.floor(min(xs) / PIXEL) * PIXEL
    right = math.ceil(max(xs) / PIXEL) * PIXEL
    top = math.ceil(max(ys) / PIXEL) * PIXEL
    bottom = math.floor(min(ys) / PIXEL) * PIXEL
    width, height = (right - left) // PIXEL, (top - bottom) // PIXEL
    if width < 1 or height < 1 or width * height > 120_000:
        raise ValueError('Field extent exceeds the analysis grid')
    affine = from_origin(left, top, PIXEL, PIXEL)
    inside = np.zeros((height, width), dtype=bool)
    if not polygon.is_empty:
        inside = geometry_mask([mapping(polygon)], (height, width), affine, invert=True)
    lng, lat = transform(crs, 'EPSG:4326', [left, right, right, left], [top, top, bottom, bottom])
    return {'crs': crs, 'transform': affine, 'width': width, 'height': height}, inside, list(map(list, zip(lng, lat)))


def _read(asset, grid, indexes=1):
    href = asset['href']
    uri = urlsplit(href)
    if uri.scheme != 'https' or uri.netloc not in ASSET_HOSTS or not uri.path.endswith('.tif') or uri.query:
        raise SourceError('A public Cloud Optimized GeoTIFF is unavailable')
    with rio.open(href) as src, WarpedVRT(src, **grid, resampling=Resampling.nearest, nodata=0) as vrt:
        return vrt.read(indexes)


def _reflectance(asset, grid):
    band = asset['raster:bands'][0]
    if 'scale' not in band:
        raise SourceError('Reflectance scale is missing')
    raw = _read(asset, grid)
    return raw.astype('float32') * float(band['scale']) + float(band.get('offset', 0)), raw != 0


def calculate_ndvi(red, nir, scl, inside, available):
    # 4 vegetation, 5 bare ground, 6 water. Other scene classes are excluded.
    # Treat water as visible surface (e.g. inundation can coincide with lost vegetation).
    total = nir + red
    valid = inside & available & np.isin(scl, (4, 5, 6)) & (red >= 0) & (nir >= 0) & (total > 0)
    values = np.full(inside.shape, MISSING, dtype='<i2')
    raw = (nir[valid] - red[valid]) / total[valid]
    values[valid] = np.rint(np.clip(raw, -1, 1) * 10000).astype('<i2')
    return values, valid


def png(rgba):
    data = io.BytesIO()
    Image.fromarray(rgba).save(data, format='PNG', optimize=True)
    return base64.b64encode(data.getvalue()).decode('ascii')


def palette(values, valid, *, decline=False):
    fractions = np.clip((values.astype('float32') + 1000) / 9000, 0, 1)
    colors = np.empty((*valid.shape, 4), dtype=np.uint8)
    if decline:
        colors[:, :, :3] = (208, 75, 32)
    else:
        for channel, stops in enumerate(((172, 255, 26), (85, 233, 112), (64, 159, 68))):
            colors[:, :, channel] = np.interp(fractions, [0, .5, 1], stops).astype(np.uint8)
    colors[:, :, 3] = valid * 235
    return png(colors)


def observation(scene, grid, inside, corners):
    try:
        with rio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_TIMEOUT='25',
                     GDAL_HTTP_CONNECTTIMEOUT='5', GDAL_HTTP_MAX_RETRY='1',
                     CPL_VSIL_CURL_CHUNK_SIZE='2097152', CPL_VSIL_CURL_CACHE_SIZE='33554432',
                     CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif', GDAL_HTTP_FOLLOW_REDIRECTS='NO'):
            assets = scene['assets']
            scl = _read(assets['scl'], grid)
            visible = inside & np.isin(scl, (4, 5, 6))
            expected = int(inside.sum())
            count = int(visible.sum())
            if count < MIN_PIXELS or count / expected < MIN_COVERAGE:
                state = 'outside_scene' if not np.any(inside & (scl != 0)) else 'cloud_or_mask'
                return {'status': state, 'coverage': count / expected, 'pixels': count}
            red, red_valid = _reflectance(assets['red'], grid)
            nir, nir_valid = _reflectance(assets['nir'], grid)
            values, valid = calculate_ndvi(red, nir, scl, inside, red_valid & nir_valid)
            count = int(valid.sum())
            quality = {'coverage': count / expected, 'pixels': count}
            if count < MIN_PIXELS or count / expected < MIN_COVERAGE:
                return {'status': 'cloud_or_mask', **quality}
            visual = np.moveaxis(_read(assets['visual'], grid, (1, 2, 3)), 0, -1)
    except (rio.errors.RasterioError, KeyError, ValueError, TypeError, IndexError, AttributeError) as exc:
        raise SourceError('A satellite asset could not be read') from exc

    return {
        'status': 'ready', **quality,
        'median_ndvi': float(np.median(values[valid])) / 10000,
        'shape': list(values.shape), 'interior': expected, 'corners': corners,
        'grid': base64.b64encode(zlib.compress(values.tobytes())).decode('ascii'),
        'ndvi': palette(values, valid),
        'natural': png(np.dstack((visual, (inside & np.any(visual != 0, axis=2)).astype(np.uint8) * 255))),
    }


def compare(current, prior):
    current_time = parse_iso_utc(current['captured_at'])
    prior_time = parse_iso_utc(prior['captured_at'])
    gap = current_time - prior_time
    if not timedelta(days=2) <= gap <= timedelta(days=21) or current['shape'] != prior['shape']:
        return None
    first, last = (np.frombuffer(zlib.decompress(base64.b64decode(item['grid'])), dtype='<i2').reshape(item['shape'])
                   for item in (prior, current))
    common = (first != MISSING) & (last != MISSING)
    comparable = int(common.sum())
    if comparable < MIN_PIXELS or comparable / current['interior'] < MIN_COVERAGE:
        return None
    delta = last.astype(np.int32) - first
    median = float(np.median(delta[common])) / 10000
    declines = common & (delta <= -round(ALERT_DROP * 10000))
    return {
        'with_id': prior['id'], 'previous_at': prior['captured_at'], 'days_apart': round(gap.total_seconds() / 86400, 1),
        'delta': median, 'common_pixels': comparable, 'common_coverage': comparable / current['interior'],
        'decline': palette(last, declines, decline=True) if median <= -ALERT_DROP else None,
    }
