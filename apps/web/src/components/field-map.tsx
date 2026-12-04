'use client';

import {useEffect, useRef, useState} from 'react';
import * as maplibre from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {farmMapStyle} from './farm-map';

export type Position = [number, number];
type Overlay = {url: string; corners: [Position, Position, Position, Position]};
type Props = {
  center: Position; vertices: Position[]; overlay?: Overlay; onPoint?: (point: Position) => void;
  label: string; unavailable: string;
};

export default function FieldMap({center, vertices, overlay, onPoint, label, unavailable}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const initial = useRef({center, vertices, onPoint});
  const callback = useRef(onPoint);
  const [map, setMap] = useState<maplibre.Map>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {callback.current = onPoint}, [onPoint]);
  useEffect(() => {
    if (!container.current) return;
    let instance: maplibre.Map;
    const initialView = initial.current;
    try {
      maplibre.setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).toString());
      instance = new maplibre.Map({
        container: container.current, style: farmMapStyle(), center: initialView.center, zoom: 15.5,
        maxZoom: 21, dragRotate: false, pitchWithRotate: false, doubleClickZoom: false,
      });
    } catch {
      queueMicrotask(() => setFailed(true));
      return;
    }
    instance.addControl(new maplibre.NavigationControl({showCompass: false}));
    instance.on('load', () => {
      instance.addSource('field', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
      instance.addLayer({id: 'field-fill', type: 'fill', source: 'field', filter: ['==', '$type', 'Polygon'],
        paint: {'fill-color': '#4dad79', 'fill-opacity': .16}});
      instance.addLayer({id: 'field-edge', type: 'line', source: 'field',
        paint: {'line-color': '#10a060', 'line-width': 3}});
      instance.addLayer({id: 'field-corners', type: 'circle', source: 'field', filter: ['==', '$type', 'Point'],
        paint: {'circle-radius': 5, 'circle-color': '#ffffff', 'circle-stroke-color': '#08733e', 'circle-stroke-width': 2}});
      if (initialView.vertices.length >= 3) {
        const limits = new maplibre.LngLatBounds();
        for (const vertex of initialView.vertices) limits.extend(vertex);
        instance.fitBounds(limits, {padding: 55, maxZoom: 19, duration: 0});
      }
      setMap(instance);
    });
    instance.on('click', ({lngLat}) => callback.current?.([+lngLat.lng.toFixed(7), +lngLat.lat.toFixed(7)]));
    return () => {instance.remove()};
  }, []);

  useEffect(() => {
    if (!map) return;
    map.getCanvas().style.cursor = onPoint ? 'crosshair' : '';
    const features: GeoJSON.Feature[] = vertices.map(coordinates => ({
      type: 'Feature', properties: {}, geometry: {type: 'Point', coordinates},
    }));
    if (vertices.length >= 3) {
      features.push({type: 'Feature', properties: {}, geometry: {type: 'Polygon', coordinates: [[...vertices, vertices[0]]]}});
    } else if (vertices.length === 2) {
      features.push({type: 'Feature', properties: {}, geometry: {type: 'LineString', coordinates: vertices}});
    }
    map.getSource<maplibre.GeoJSONSource>('field')?.setData({type: 'FeatureCollection', features});
  }, [map, onPoint, vertices]);

  useEffect(() => {
    if (!map || !overlay) return;
    map.addSource('satellite', {type: 'image', url: overlay.url, coordinates: overlay.corners});
    map.addLayer({id: 'satellite', type: 'raster', source: 'satellite', paint: {
      'raster-fade-duration': 0, 'raster-resampling': 'nearest',
    }}, 'field-fill');
    const limits = new maplibre.LngLatBounds();
    for (const corner of overlay.corners) limits.extend(corner);
    map.fitBounds(limits, {padding: 48, maxZoom: 19, duration: 0});
    return () => {
      if (map.getLayer('satellite')) map.removeLayer('satellite');
      if (map.getSource('satellite')) map.removeSource('satellite');
    };
  }, [map, overlay]);

  return failed ? <p className="field-watch-map-fallback" role="status">{unavailable}</p>
    : <div className="field-watch-map" ref={container} aria-label={label} role="region"/>;
}
