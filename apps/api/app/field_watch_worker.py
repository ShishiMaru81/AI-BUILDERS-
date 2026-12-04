"""Run from apps/api: python -m app.field_watch_worker [--once] [--plot ID] [--days 21]."""
import argparse
from datetime import datetime, timedelta, timezone
import time

from sqlalchemy import select

from .db import Record, Session, User, uid
from .field_satellite import MIN_PIXELS, SourceError, analysis_grid, catalog, compare, observation
from .field_watch import BOUNDARY, OBSERVATION, REPORT, boundary, insert, record_key, rows
from .market_service import transaction
from .services import parse_iso_utc

WEEK = timedelta(days=7)


def clock():
    return datetime.now(timezone.utc)


def claim(plot_id, current, force=False):
    with transaction() as db:
        config = boundary(db, plot_id)
        plot = db.get(Record, plot_id)
        if config is None or plot is None or plot.kind != 'plot':
            return None
        user = db.get(User, plot.owner_id)
        settings = config.payload
        lease = parse_iso_utc(settings.get('lease_until'))
        if not user or not user.is_active or not settings['enabled'] or (lease and lease > current):
            return None
        latest = parse_iso_utc(settings.get('last_checked'))
        period = timedelta(hours=1) if settings.get('status') == 'provider_error' else timedelta(days=1)
        due = parse_iso_utc(settings.get('next_report_at'))
        publish_due = due is not None and due <= current
        if not force and latest and current - latest < period and not settings.get('requested_at') and not publish_due:
            return None
        settings = {**settings, 'claim': uid(), 'lease_until': (current + timedelta(minutes=20)).isoformat()}
        config.payload = settings
        known = {item.payload['scene_id']: item.payload['status'] for item in rows(db, plot, OBSERVATION, 120)
                 if item.payload['version'] == settings['version']}
        return settings, known


def discover(settings, known, current, days):
    grid, inside, corners = analysis_grid(settings['vertices'])
    if inside.sum() < MIN_PIXELS:
        return 'too_small', []
    since = current - timedelta(days=days)
    entries = catalog(settings['vertices'], since, current)
    pending = [(stamp, scene) for stamp, scene in entries if scene['id'] not in known]
    captures = []
    failed = False
    for stamp, scene in pending[:12]:
        try:
            result = observation(scene, grid, inside, corners)
        except SourceError:
            failed = True
            continue
        captures.append({**result, 'scene_id': scene['id'], 'captured_at': stamp.isoformat(),
                         'version': settings['version']})
    states = {**known, **{item['scene_id']: item['status'] for item in captures}}
    latest = next((states[scene['id']] for _, scene in entries
                   if states.get(scene['id']) in {'ready', 'cloud_or_mask'}), None)
    if failed:
        status = 'provider_error'
    elif latest == 'ready':
        status = 'ready'
    elif latest == 'cloud_or_mask':
        status = 'no_clear'
    else:
        status = 'no_capture'
    return status, captures


def publish_reports(db, plot, settings, status, observations, current):
    end = parse_iso_utc(settings.get('next_report_at'))
    for _ in range(12):
        if end is None or end > current:
            break
        start = end - WEEK
        eligible = [item for item in observations if parse_iso_utc(item['captured_at']) < end]
        latest = eligible[0] if eligible else None
        within = latest is not None and parse_iso_utc(latest['captured_at']) >= start
        state = 'ready' if within else (
            status if status in {'provider_error', 'too_small', 'no_capture'} else 'no_clear'
        )
        key = record_key(REPORT, plot.id, end.isoformat())
        if db.get(Record, key) is None:
            data = {
                'version': settings['version'], 'from': start.isoformat(), 'until': end.isoformat(),
                'status': state, 'observation_id': latest['id'] if within else None,
                'last_clear_at': latest['captured_at'] if latest else None,
            }
            insert(db, plot, REPORT, key, data, data['observation_id'])
            note_id = record_key('field-report-note', key)
            insert(db, plot, 'notification', note_id, {
                'title': 'Your weekly Field Watch report is ready', 'field_watch_plot': plot.id,
                'field_watch_report': key, 'read': False,
            }, key)
        end += WEEK
    return end.isoformat() if end else None


def finish(plot_id, claimed, status, captures, current):
    with transaction() as db:
        config = boundary(db, plot_id)
        plot = db.get(Record, plot_id)
        if config is None or plot is None or config.payload.get('claim') != claimed['claim']:
            return
        settings = config.payload
        version = settings['version']
        previous = sorted(
            [{'id': row.id, **row.payload} for row in rows(db, plot, OBSERVATION, 120)
             if row.payload['version'] == version and row.payload['status'] == 'ready'],
            key=lambda item: item['captured_at'], reverse=True,
        )
        enabled_at = parse_iso_utc(settings['enabled_at'])
        planting = plot.payload.get('sowing_date')
        stage = plot.payload.get('stage')
        for capture in sorted(captures, key=lambda item: item['captured_at']):
            stamp = parse_iso_utc(capture['captured_at'])
            key = record_key(OBSERVATION, plot_id, version, capture['scene_id'])
            if db.get(Record, key) is not None:
                continue
            if capture['status'] == 'ready':
                with_change = None
                for baseline in previous:
                    with_change = compare(capture, baseline)
                    if with_change is not None:
                        break
                capture['comparison'] = with_change
                current_capture = not previous or capture['captured_at'] > previous[0]['captured_at']
                cycle_matches = not planting or (with_change and with_change['previous_at'][:10] >= planting)
                if (with_change and with_change['decline'] and current_capture and stamp >= enabled_at
                        and stage not in {'Seedling', 'Harvest'} and cycle_matches):
                    insert(db, plot, 'notification', record_key('field-decline', key), {
                        'title': 'Vegetation decline detected. Check the highlighted area.',
                        'field_watch_plot': plot_id, 'field_watch_observation': key, 'read': False,
                    }, key)
                previous.append({'id': key, **capture})
                previous.sort(key=lambda item: item['captured_at'], reverse=True)
            insert(db, plot, OBSERVATION, key, capture)
        next_report_at = publish_reports(db, plot, settings, status, previous, current)
        config.payload = {
            **settings, 'status': status, 'last_checked': current.isoformat(), 'claim': None,
            'requested_at': None, 'lease_until': None, 'next_report_at': next_report_at,
        }


def tick(plot_id=None, days=21, force=False):
    with Session() as db:
        state = select(Record.plot_id).where(Record.kind == BOUNDARY)
        if plot_id:
            state = state.where(Record.plot_id == plot_id)
        plots = list(db.scalars(state))
    checked = 0
    for plot_id in plots:
        current = clock()
        work = claim(plot_id, current, force)
        if work is None:
            continue
        settings, known = work
        try:
            status, captures = discover(settings, known, current, days)
        except (SourceError, ValueError, KeyError, TypeError) as exc:
            print(f'Field Watch check incomplete ({type(exc).__name__})', flush=True)
            status, captures = 'provider_error', []
        finish(plot_id, settings, status, captures, clock())
        checked += 1
    return checked


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--once', action='store_true')
    parser.add_argument('--plot')
    parser.add_argument('--days', type=int, choices=range(1, 91), default=21, metavar='1-90')
    args = parser.parse_args()
    while True:
        try:
            total = tick(args.plot, args.days, force=bool(args.plot and args.once))
            if args.once:
                print(f'Checked {total} field(s).', flush=True)
                return
        except Exception as exc:
            if args.once:
                raise
            print(f'Field Watch worker will retry ({type(exc).__name__})', flush=True)
        time.sleep(30)


if __name__ == '__main__':
    main()
